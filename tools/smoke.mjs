/*
 * A quick look at the built game in a real browser: the one check in front of every deploy.
 *
 *   npm run build && node tools/smoke.mjs [dist]
 *
 * It opens every scene of the site and of the offline pal.html, on a computer and on a phone, and
 * fails on any error the browser reports. Then it breaks scenes on purpose and checks that the
 * player is offered a way out. It does not play the scenes; tools/playthrough.mjs does.
 *
 * Playwright is not a dependency of this project; see tools/browser.mjs.
 */
import { createReadStream, existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { launch } from './browser.mjs';

const dist = resolve(process.argv[2] ?? 'dist');
if (!existsSync(join(dist, 'pal.html'))) throw new Error(`${dist} has no pal.html: run npm run build first`);

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.aac': 'audio/aac' };
const server = createServer((request, response) => {
  const path = join(dist, new URL(request.url, 'http://x').pathname.replace(/\/$/, '/index.html'));
  if (!path.startsWith(dist) || !existsSync(path)) return response.writeHead(404).end();
  response.writeHead(200, { 'Content-Type': TYPES[extname(path)] ?? 'application/octet-stream' });
  createReadStream(path).pipe(response);
});
await new Promise((ready) => server.listen(0, '127.0.0.1', ready));
const site = `http://127.0.0.1:${server.address().port}/`;
const offline = pathToFileURL(join(dist, 'pal.html')).href;

/** The scenes, in the game's order (src/scenes/order.ts). */
const ORDER = ['mailbox', 'desk', 'welcome', 'fidgets', 'rescue', 'shelter', 'paint', 'flower', 'dontclick', 'chest', 'plea', 'download', 'prize', 'glass', 'crash', 'reveal'];

const SCREENS = {
  počítač: { viewport: { width: 1366, height: 768 } },
  telefon: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true },
};
const browser = await launch();
const failures = [];

async function open(address, screen, name) {
  const context = await browser.newContext(SCREENS[screen]);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
  await page.goto(address);
  return { page, errors, name: `${name}, ${screen}`, close: () => context.close() };
}
const label = (page) => page.locator('.debug__label').textContent();

/** Steps through the whole game and back into the middle of it, never waiting for a scene to finish. */
async function everyScene(address, screen, name) {
  const run = await open(`${address}?debug&scene=mailbox`, screen, name);
  const seen = [];
  for (;;) {
    await run.page.waitForTimeout(450);
    const id = await label(run.page);
    if (id === seen.at(-1)) break;
    seen.push(id);
    // Gender markers ({ý|á}) are resolved wherever text reaches the page (core/player.ts).
    const raw = await run.page.evaluate(() => document.body.innerText.match(/\{[^{}|]*\|[^{}|]*\}/)?.[0]);
    if (raw) failures.push(`${run.name}: scéna ${id} ukazuje značku rodu ${raw}`);
    if (await run.page.locator('.stuck').count()) failures.push(`${run.name}: scéna ${id} se zasekla`);
    await run.page.locator('.debug__btn').nth(1).click();
  }
  if (String(seen) !== String(ORDER)) failures.push(`${run.name}: scény neprošly v pořadí (${seen.join(', ')})`);
  failures.push(...run.errors.map((error) => `${run.name}: ${error}`));
  await run.close();
}

/** Makes the scene `id` throw as it is built, or a moment later, and takes the ways out it is offered. */
async function brokenScene(id, how, screen) {
  const run = await open(`${site}?debug&scene=${id === ORDER[0] ? id : ORDER[ORDER.indexOf(id) - 1]}`, screen, `rozbitá scéna ${id} (${how})`);
  const { page } = run;
  const bar = page.locator('.stuck');
  const expect = async (what, ok) => {
    if (!(await ok())) failures.push(`${run.name}: ${what}`);
  };
  // Every scene puts itself on the page with replaceChildren; while `breaking`, this one cannot.
  await page.evaluate(
    ([id, how]) => {
      const real = Element.prototype.replaceChildren;
      window.breaking = true;
      Element.prototype.replaceChildren = function (...nodes) {
        const building = nodes.length > 0 && (this.matches('.stage, .scenery') || nodes[0].matches?.('.reveal'));
        if (window.breaking && building && document.querySelector('.debug__label').textContent === id) {
          if (how === 'hned') throw new TypeError('rozbito schválně');
          void Promise.reject(new TypeError('rozbito schválně'));
        }
        return real.apply(this, nodes);
      };
    },
    [id, how],
  );
  await page.locator('.debug__btn').nth(1).click();
  await page.waitForTimeout(500);
  await expect('nic se nenabídlo', () => bar.count());
  if (await bar.count()) {
    const last = id === ORDER.at(-1);
    const [again, onward] = [bar.getByText('Zkusit scénu znovu'), bar.getByText(last ? 'Začít hru od začátku' : 'Přeskočit scénu')];
    await expect('cesta dál se nabídla hned napoprvé', async () => !(await onward.count()));
    await again.click();
    await page.waitForTimeout(500);
    await expect('po druhé chybě chybí cesta dál', () => onward.count());
    await page.evaluate(() => (window.breaking = false));
    if (last) await again.click({ timeout: 2000 });
    else await onward.click({ timeout: 2000 }).catch(() => undefined);
    await page.waitForTimeout(500);
    await expect('lišta zůstala viset', async () => !(await bar.count()));
    await expect('hra nepokračovala', async () => (await label(page)) === (last ? id : ORDER[ORDER.indexOf(id) + 1]));
  }
  await run.close();
}

const started = Date.now();
await Promise.all([
  everyScene(site, 'počítač', 'web'),
  everyScene(site, 'telefon', 'web'),
  everyScene(offline, 'počítač', 'pal.html'),
  brokenScene('chest', 'hned', 'počítač'),
  brokenScene('download', 'za chvíli', 'telefon'),
  brokenScene('reveal', 'hned', 'počítač'),
]);
await browser.close();
server.close();

console.log(failures.length ? `NEPROŠLO:\n- ${[...new Set(failures)].join('\n- ')}` : `PROŠLO: 16 scén na webu i v pal.html, rozbité scény mají cestu ven (${Math.round((Date.now() - started) / 1000)} s).`);
process.exit(failures.length ? 1 : 0);
