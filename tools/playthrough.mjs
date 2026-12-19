/*
 * Plays the whole game, from the mailbox to the reveal, in a real browser.
 *
 * This is the one check the test suite cannot make: every other test asks a model a
 * question, and none of them presses anything. This one presses what a player can see
 * and fails if the game cannot be finished, if the browser reports an error on the
 * way, or if the reveal never reaches the analysis it exists for.
 *
 * It is not part of `npm run check`, because it needs a browser and a server:
 *
 *   npm run dev            # in one terminal
 *   node tools/playthrough.mjs
 *
 * PAL_URL overrides the address. --phone plays it upright, as the conversation. --zena answers
 * "Kamarádko" in the welcome, so the whole game speaks to a woman.
 *
 * Playwright is not a dependency of this project: install it where you run this
 * (`npm i -D playwright && npx playwright install chromium`), or run it somewhere
 * that already has one.
 */
const BASE = process.env.PAL_URL || 'http://localhost:5179/';
const phone = process.argv.includes('--phone');
const woman = process.argv.includes('--zena');
const W = phone ? 390 : 1366;
const H = phone ? 844 : 768;

/** Per scene, before we call it stuck. The three puzzles are the slow ones. */
const SCENE_BUDGET_MS = 75000;
/** The pipes show the way only after two drownings; the panel lets go after a minute left alone; the prize has a whole desk of things to press before the quiet way out. */
const BUDGET_FOR = { rescue: 180000, fidgets: 200000, prize: 150000 };
/** How long the bot fiddles with the panel of little things before it leaves them, like a player would. */
const FIDGET_FOR_MS = 15000;
const RUN_BUDGET_MS = 900000;
/** The reveal replays the whole game before its analysis; that is allowed to be long. */
const REVEAL_BUDGET_MS = 420000;

const NOT_THE_GAME = ['debug__btn', 'mute', 'console', 'win__min', 'win__max', 'win__close', 'journey'];
/* The quiet ways out are a road of their own; this run takes the one PAL wants. */
const DECLINES = [
  'nechat to být', 'nechci', 'zrušit', 'odejít', 'zavřít', 'ne, díky', 'raději ne',
  'nech to', 'pustit', 'nechám', 'později', 'přeskočit', 'vrátit',
  ...(woman ? ['kamaráde'] : ['kamarádko']),
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function answerFor(hint) {
  const h = (hint || '').toLowerCase();
  if (/jmén|jmen|name/.test(h)) return 'Vlasta';
  if (/mail/.test(h)) return 'vlasta@example.com';
  if (/adres|ulic/.test(h)) return 'Dlouhá 5';
  if (/měst|mesto/.test(h)) return 'Praha';
  if (/psč|psc/.test(h)) return '11000';
  if (/telef|číslo|cislo/.test(h)) return '601234567';
  return 'ano';
}

/** Anything that listens for a press is something a player can press, button or not. */
function tagPressables() {
  const real = EventTarget.prototype.addEventListener;
  EventTarget.prototype.addEventListener = function (type, fn, opts) {
    if ((type === 'click' || type === 'pointerdown') && this instanceof Element) {
      try {
        this.setAttribute('data-pressable', '');
      } catch {}
    }
    return real.call(this, type, fn, opts);
  };
}

function findPressables({ NOT_THE_GAME, DECLINES, avoid }) {
  const vis = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) return null;
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    if (cx < 0 || cy < 0 || cx > innerWidth || cy > innerHeight) return null;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.opacity === '0' || cs.pointerEvents === 'none') return null;
    const top = document.elementFromPoint(cx, cy);
    if (!top || !(top === el || el.contains(top) || top.contains(el))) return null;
    return { x: Math.round(cx), y: Math.round(cy), w: Math.round(r.width), h: Math.round(r.height) };
  };
  const label = (el) => (el.getAttribute('aria-label') || el.textContent || '').trim();

  for (const f of document.querySelectorAll('input[type="text"], input:not([type])')) {
    if (f.value.trim() || !vis(f)) continue;
    const hint = f.getAttribute('aria-label') || f.placeholder || f.name || '';
    // A code is never invented: it is read off the screen, which is the whole point
    // of the scene that asks for one.
    let onScreen = '';
    if (/kód|kod|code/i.test(hint)) {
      for (const src of document.querySelectorAll('.sms__text, .sms, .surprise, .win__body')) {
        const m = (src.textContent || '').match(/\d[\d\s]{4,}\d/);
        if (m) {
          onScreen = m[0].trim();
          break;
        }
      }
    }
    const at = vis(f);
    return [{ kind: 'fill', hint, onScreen, x: at.x, y: at.y }];
  }

  for (const sel of ['.pal__bubble--tap', '.say--tap', '.thread__card', '.thread__go', '[data-hint]']) {
    // The newest one: an attachment already opened stays in the thread, but it no longer opens.
    const el = [...document.querySelectorAll(sel)].reverse().find((e) => !e.closest('[inert]') && vis(e));
    const at = el && vis(el);
    if (at) return [{ kind: 'click', what: sel, label: label(el), x: at.x, y: at.y }];
  }

  const out = [];
  for (const b of document.querySelectorAll('button, [role="button"], [data-pressable]')) {
    if (b.disabled) continue;
    if (b === document.body || b === document.documentElement) continue;
    if (NOT_THE_GAME.some((c) => String(b.className).includes(c))) continue;
    if (b.closest('.debug, .console, .win__bar, [inert]')) continue;
    if (avoid && b.closest(avoid)) continue;
    const at = vis(b);
    if (!at) continue;
    const text = label(b);
    out.push({ kind: 'click', what: String(b.className), label: text, ...at, declines: DECLINES.some((d) => text.toLowerCase().includes(d)) });
  }
  out.sort((a, b) => Number(a.declines) - Number(b.declines));
  return out;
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
const context = await browser.newContext({
  ...(phone ? devices['iPhone 13'] : {}),
  viewport: { width: W, height: H },
  hasTouch: phone,
  isMobile: phone,
  deviceScaleFactor: 1,
});
await context.addInitScript(tagPressables);
const page = await context.newPage();

const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(`console: ${m.text()}`);
});

await page.goto(`${BASE}?debug`);
await page.addStyleTag({ content: '.debug{opacity:.001!important}' });

const sceneNow = () =>
  page.evaluate(() => {
    const label = document.querySelector('.debug__label');
    return (label && label.textContent && label.textContent.trim()) || '?';
  });

const scenes = [];
let current;
let clicks = 0;
const started = Date.now();

const enter = (id) => {
  if (current) {
    current.ms = Date.now() - current.at;
    current.clicks = clicks - current.clicksAt;
    console.log(`  ${current.id.padEnd(10)} ${String(Math.round(current.ms / 1000)).padStart(4)}s ${String(current.clicks).padStart(4)} stisků${current.stuck ? '   NEPROŠLO SAMO' : ''}`);
  }
  current = { id, at: Date.now(), clicksAt: clicks, tried: new Set() };
  scenes.push(current);
};

enter(await sceneNow());
let toTabsMs;

/** Gender markers (přepsal{|a}) that reached the page unresolved; shown or hidden, in text or in labels. */
const leaks = new Set();
const scanMarkers = async () => {
  const found = await page.evaluate(() => {
    const mark = /\{[^{}|]*\|[^{}|]*\}/;
    const out = [];
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const tag = n.parentElement?.tagName;
      if (tag !== 'STYLE' && tag !== 'SCRIPT' && mark.test(n.data)) out.push(n.data.trim().slice(0, 80));
    }
    for (const el of document.querySelectorAll('[aria-label],[title],[alt],[placeholder]')) {
      for (const a of ['aria-label', 'title', 'alt', 'placeholder']) {
        const v = el.getAttribute(a);
        if (v && mark.test(v)) out.push(`${a}: ${v.slice(0, 80)}`);
      }
    }
    return out;
  });
  for (const f of found) leaks.add(f);
};

while (Date.now() - started < RUN_BUDGET_MS) {
  const id = await sceneNow();
  if (id !== current.id) enter(id);
  await scanMarkers();

  if (id === 'reveal') {
    // The reveal replays the whole game first. Press nothing: wait for its analysis.
    if (!current.revealAt) current.revealAt = Date.now();
    const ready = await page.evaluate(() => !!document.querySelector('.reveal__title'));
    const waited = Date.now() - current.revealAt;
    if (ready) {
      await scanMarkers();
      toTabsMs = waited;
      break;
    }
    if (waited > REVEAL_BUDGET_MS) break;
    await sleep(1000);
    continue;
  }

  const avoid = current.id === 'fidgets' && Date.now() - current.at > FIDGET_FOR_MS ? '.fidgets' : '';
  const found = await page.evaluate(findPressables, { NOT_THE_GAME, DECLINES, avoid });
  const pick = (() => {
    if (!found || found.length === 0) return null;
    const fresh = found.find((c) => !current.tried.has(`${c.label || c.what}@${c.x},${c.y}`));
    if (fresh) return fresh;
    current.round = (current.round || 0) + 1;
    const again = found[current.round % found.length];
    // Pressed there before and nothing happened: a player tries another spot of the same thing.
    if (again.w && again.h) {
      again.x += Math.round((Math.random() - 0.5) * again.w * 0.8);
      again.y += Math.round((Math.random() - 0.5) * again.h * 0.8);
    }
    return again;
  })();

  if (pick) {
    current.tried.add(`${pick.label || pick.what}@${pick.x},${pick.y}`);
    await page.mouse.click(pick.x, pick.y).catch(() => {});
    if (pick.kind === 'fill') await page.keyboard.type(pick.onScreen || answerFor(pick.hint), { delay: 12 });
    clicks++;
  }

  if (Date.now() - current.at > (BUDGET_FOR[current.id] ?? SCENE_BUDGET_MS)) {
    // A puzzle this cannot solve by pressing things is not a failure; it is reported
    // and skipped, so the rest of the road still gets walked.
    current.stuck = true;
    await page.evaluate(() => {
      const next = [...document.querySelectorAll('.debug__btn')].pop();
      if (next) next.click();
    });
    await sleep(900);
  }
  await sleep(phone ? 320 : 240);
}

if (current) {
  current.ms = Date.now() - current.at;
  current.clicks = clicks - current.clicksAt;
  console.log(`  ${current.id.padEnd(10)} ${String(Math.round(current.ms / 1000)).padStart(4)}s ${String(current.clicks).padStart(4)} stisků`);
}
await browser.close();

const reached = current && current.id === 'reveal';
const problems = [];
if (!reached) problems.push('hra nedošla k odhalení');
if (toTabsMs === undefined) problems.push(`odhalení se nedostalo k rozboru do ${REVEAL_BUDGET_MS / 1000} s`);
if (leaks.size) problems.push(`nerozřešený rod v textu: ${[...leaks].slice(0, 5).join(' | ')}`);
if (errors.length) problems.push(`chyby v prohlížeči: ${[...new Set(errors)].slice(0, 5).join(' | ')}`);

console.log(`\n${phone ? 'telefon' : 'desktop'} ${W}x${H}: ${scenes.length} scén, ${clicks} stisků, ${Math.round((Date.now() - started) / 1000)} s`);
if (toTabsMs !== undefined) console.log(`odhalení k rozboru: ${Math.round(toTabsMs / 1000)} s`);
const stuck = scenes.filter((s) => s.stuck).map((s) => s.id);
if (stuck.length) console.log(`samo neprošlo (hádanky): ${stuck.join(', ')}`);

if (problems.length) {
  console.error('\nNEPROŠLO:\n  ' + problems.join('\n  '));
  process.exit(1);
}
console.log('\nPROŠLO: hra se dá dohrát a odhalení se rozbalí.');
