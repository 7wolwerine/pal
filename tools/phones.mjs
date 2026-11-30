/*
 * The game on every shape of phone, measured rather than eyeballed.
 *
 * One device proves nothing: phones run from 16:9 (360x640) to 19.5:9 (430x932), and the
 * browser's own bars take a slice off the bottom that the page only learns about from
 * visualViewport. This walks the scenes across that spread, with the bar and without, and
 * reports anything a player would hit: a picture that runs off the screen, something to press
 * that is under the bar or too small for a thumb, or writing too small to read.
 *
 *   npm run dev            # in one terminal
 *   node tools/phones.mjs
 *
 * PAL_URL overrides the address. Playwright is not a dependency of this project: install it
 * where you run this, or run it somewhere that has one.
 */
const BASE = process.env.PAL_URL || 'http://localhost:5179/';

/** The shapes people actually hold, from the smallest still in use to the largest. */
const PHONES = [
  { name: 'SE 1. gen', w: 320, h: 568 },
  { name: 'Android malý', w: 360, h: 640 },
  { name: 'SE 2/3', w: 375, h: 667 },
  { name: 'iPhone 13', w: 390, h: 844 },
  { name: '14 Pro', w: 393, h: 852 },
  { name: 'Pixel 7', w: 412, h: 915 },
  { name: 'Pro Max', w: 430, h: 932 },
];

/** How much of the height the browser's bars take. 0 is a page saved to the home screen. */
const BARS = [0, 0.13];

const SCENES = ['mailbox', 'desk', 'welcome', 'fidgets', 'chest', 'plea', 'prize'];

/** A thumb needs this much to hit reliably; writing this small is not read. */
const TAP_MIN = 40;
const TEXT_MIN = 11;

function look({ TAP_MIN, TEXT_MIN }) {
  const view = { w: innerWidth, h: parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--view-h')) || innerHeight };
  const faults = [];
  const name = (el) => `${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0] || '?'}`;

  for (const el of document.querySelectorAll('body *')) {
    if (el.closest('.debug')) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none' || cs.opacity === '0') continue;

    // A picture or a panel that runs off the side of the screen.
    if (el.matches('canvas, .scene, .win, .pc, .thread') && (r.left < -1 || r.right > view.w + 1)) {
      faults.push(`${name(el)} přetéká do strany [${Math.round(r.left)}..${Math.round(r.right)}]`);
    }

    // Something to press, below the bar or too small for a thumb.
    const press = el.matches('button, [role="button"], input, a[href]') && !el.closest('.debug');
    if (press && cs.pointerEvents !== 'none') {
      if (r.top > view.h - 4) faults.push(`${name(el)} je pod lištou (y ${Math.round(r.top)} > ${Math.round(view.h)})`);
      else if (r.bottom > view.h + 1) faults.push(`${name(el)} zasahuje pod lištu (spodek ${Math.round(r.bottom)})`);
      // What a thumb actually hits, which can reach past the button's own edges.
      if (Math.min(r.width, r.height) < TAP_MIN) {
        const cx = r.left + r.width / 2;
        const cy = r.top + r.height / 2;
        const reach = TAP_MIN / 2 - 1;
        const hits = (dx, dy) => {
          const at = document.elementFromPoint(cx + dx, cy + dy);
          return !!at && (at === el || el.contains(at) || at.contains(el));
        };
        if (!(hits(-reach, 0) && hits(reach, 0) && hits(0, -reach) && hits(0, reach))) {
          faults.push(`${name(el)} je malé na prst (${Math.round(r.width)}x${Math.round(r.height)})`);
        }
      }
    }

    // Writing nobody can read.
    const text = el.children.length === 0 && (el.textContent || '').trim().length > 2;
    if (text && parseFloat(cs.fontSize) < TEXT_MIN) faults.push(`${name(el)} má písmo ${cs.fontSize}`);
  }

  const scene = document.querySelector('.scene');
  const r = scene?.getBoundingClientRect();
  return {
    faults: [...new Set(faults)],
    // How much of the screen the picture leaves empty at the sides.
    sideBleed: r ? Math.round(((view.w - r.width) / view.w) * 100) : null,
    sceneBox: r ? [Math.round(r.width), Math.round(r.height)] : null,
  };
}


/** Playwright is not a dependency of this project; find it wherever this machine keeps it. */
async function playwright() {
  for (const where of ['playwright', '/opt/node-tools/node_modules/playwright/index.js']) {
    try {
      const mod = await import(where);
      // Imported by path it is the CommonJS build, whose exports sit on `default`.
      return mod.chromium ? mod : mod.default;
    } catch {
      /* try the next place */
    }
  }
  throw new Error('Playwright not found. Install it here (npm i -D playwright) or run this where one is.');
}

const { chromium, devices } = await playwright();
const browser = await chromium.launch();
let bad = 0;
const rows = [];

for (const phone of PHONES) {
  for (const bar of BARS) {
    const visible = Math.round(phone.h * (1 - bar));
    const context = await browser.newContext({
      ...devices['iPhone 13'],
      viewport: { width: phone.w, height: phone.h },
      hasTouch: true,
      isMobile: true,
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();
    for (const scene of SCENES) {
      await page.goto(`${BASE}?debug&scene=${scene}`).catch(() => {});
      await page.addStyleTag({ content: '.debug{display:none!important}' }).catch(() => {});
      await page.waitForTimeout(2200);
      // What the browser's bars leave: the page learns this from visualViewport on a real phone.
      if (bar > 0) await page.evaluate((h) => document.documentElement.style.setProperty('--view-h', `${h}px`), visible);
      await page.waitForTimeout(500);
      const seen = await page.evaluate(look, { TAP_MIN, TEXT_MIN }).catch(() => ({ faults: ['nešlo změřit'], sideBleed: null }));
      if (seen.faults.length) bad++;
      rows.push({ phone: phone.name, size: `${phone.w}x${phone.h}`, bar: bar > 0 ? 'lišta' : '—', scene, ...seen });
    }
    await context.close();
  }
}
await browser.close();

const worst = new Map();
for (const row of rows) {
  for (const fault of row.faults) worst.set(fault, (worst.get(fault) ?? 0) + 1);
  if (row.faults.length) {
    console.log(`${row.phone.padEnd(13)} ${row.size.padEnd(9)} ${row.bar.padEnd(6)} ${row.scene.padEnd(9)} ${row.faults.join(' · ')}`);
  }
}
const bleed = rows.filter((r) => r.sideBleed !== null);
console.log(`\n${rows.length} měření, ${bad} s nálezem.`);
if (bleed.length) {
  const most = bleed.reduce((a, b) => (b.sideBleed > a.sideBleed ? b : a));
  console.log(`nejvíc prázdna po stranách: ${most.sideBleed}% (${most.phone}, ${most.scene}, ${most.bar})`);
}
if (worst.size) {
  console.log('\nnejčastější:');
  for (const [fault, n] of [...worst].sort((a, b) => b[1] - a[1]).slice(0, 8)) console.log(`  ${String(n).padStart(3)}x  ${fault}`);
}
process.exit(bad > 0 ? 1 : 0);
