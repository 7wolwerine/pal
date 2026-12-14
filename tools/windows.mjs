/*
 * No window may ever scroll; every window scene is the same box, and every pixel scene fills the
 * computer's frame (rám A: one pixel size for all of them, the picture drawn out to the frame).
 *
 * The window has one height for the whole game, so whether a scene fits is a property of the
 * scene's content, not of the frame. That is easy to break by writing one sentence too many,
 * and nothing in the type checker or the unit tests can see it. This walks every window scene
 * on the screens people actually have and reports, per scene, how far its content runs past
 * the window — and how far the pixel scenes are from the window's own box.
 *
 *   npm run dev             # in one terminal
 *   node tools/windows.mjs
 *
 * PAL_URL overrides the address. Playwright is not a dependency of this project: install it
 * where you run this, or run it somewhere that has one.
 */
const BASE = process.env.PAL_URL || 'http://localhost:5173/';

/** The screens to answer for: the small laptop still in offices, the common one, and a big one. */
const SCREENS = [
  { name: 'laptop', w: 1366, h: 768 },
  { name: 'běžný', w: 1440, h: 900 },
  { name: 'velký', w: 1920, h: 1080 },
];

/** Scenes that happen inside PAL's window. */
const WINDOW_SCENES = ['welcome', 'fidgets', 'dontclick', 'chest', 'plea', 'download', 'prize', 'crash'];
/** Scenes that are a pixel picture on the page. */
const PIXEL_SCENES = ['mailbox', 'desk', 'paint', 'rescue', 'shelter', 'flower', 'glass'];

/** How far two scenes of one kind may differ in width before it reads as a jump. */
const SAME_BOX = 24;

function measure() {
  const body = document.querySelector('.win__body');
  const win = document.querySelector('.win');
  const scene = document.querySelector('.scene');
  const pc = document.querySelector('.pc');
  const box = (el) => (el ? [Math.round(el.getBoundingClientRect().width), Math.round(el.getBoundingClientRect().height)] : null);
  return {
    // What runs past the window, in the window's own pixels: the zoom the frame applies is
    // already in both numbers, so their difference is what a scrollbar would be for.
    over: body ? Math.round(body.scrollHeight - body.clientHeight) : null,
    // A scrollbar that is really there, whatever the overflow arithmetic says.
    bar: body ? Math.round(body.offsetWidth - body.clientWidth) : null,
    win: box(win),
    scene: box(scene),
    pc: box(pc),
  };
}

async function playwright() {
  for (const where of ['playwright', '/opt/node-tools/node_modules/playwright/index.js']) {
    try {
      const mod = await import(where);
      return mod.chromium ? mod : mod.default;
    } catch {
      /* try the next place */
    }
  }
  throw new Error('Playwright not found. Install it here (npm i -D playwright) or run this where one is.');
}

const { chromium } = await playwright();
const browser = await chromium.launch();
let bad = 0;
const widths = new Map();

for (const screen of SCREENS) {
  const context = await browser.newContext({ viewport: { width: screen.w, height: screen.h }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const label = `${screen.name} ${screen.w}x${screen.h}`;

  for (const scene of [...WINDOW_SCENES, ...PIXEL_SCENES]) {
    await page.goto(`${BASE}?debug&scene=${scene}`).catch(() => {});
    await page.addStyleTag({ content: '.debug{display:none!important}' }).catch(() => {});
    await page.waitForTimeout(2300);
    const seen = await page.evaluate(measure).catch(() => null);
    if (!seen) {
      console.log(`${label.padEnd(20)} ${scene.padEnd(10)} nešlo změřit`);
      bad++;
      continue;
    }
    const faults = [];
    if (seen.over > 0) faults.push(`obsah přetéká o ${seen.over} px`);
    if (seen.bar > 0) faults.push(`scrollbar ${seen.bar} px`);
    // A scenery scene still has the window in the page, hidden and zero-sized; take whichever
    // of the two is actually on screen.
    const shown = [seen.win, seen.scene].find((b) => b && b[0] > 0);
    const pixel = PIXEL_SCENES.includes(scene);
    if (shown) {
      const key = `${screen.name} ${pixel ? 'obrázek' : 'okno'}`;
      const was = widths.get(key);
      if (was === undefined) widths.set(key, shown[0]);
      else if (Math.abs(was - shown[0]) > SAME_BOX) faults.push(`jiná šířka než ostatní scény: ${shown[0]} proti ${was}`);
      // The picture fills the computer's frame, not a box in the middle of it.
      if (pixel && seen.pc && seen.pc[0] - shown[0] > SAME_BOX) faults.push(`obrázek ${shown[0]} px v rámu ${seen.pc[0]} px`);
    }
    if (faults.length) {
      bad++;
      console.log(`${label.padEnd(20)} ${scene.padEnd(10)} ${faults.join(' · ')}`);
    }
  }
  await context.close();
}
await browser.close();

const total = SCREENS.length * (WINDOW_SCENES.length + PIXEL_SCENES.length);
console.log(`\n${total} měření, ${bad} s nálezem.`);
for (const [name, w] of widths) console.log(`  ${name}: ${w} px široké`);
process.exit(bad > 0 ? 1 : 0);
