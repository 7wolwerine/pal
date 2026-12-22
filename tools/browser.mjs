/**
 * The browser the tools drive. Playwright is not a dependency of this project (it is only needed
 * where a tool is run): install it there with
 *   npm i --no-save playwright && npx playwright install chromium
 * or run the tools somewhere that already has it. PAL_BROWSER names an installed one to use
 * instead of Playwright's own, such as "chrome".
 */
export async function playwright() {
  for (const where of ['playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright/index.js']) {
    try {
      const mod = await import(where);
      // Imported by path it is the CommonJS build, whose exports sit on `default`.
      return mod.chromium ? mod : mod.default;
    } catch {
      /* try the next place */
    }
  }
  throw new Error('Playwright not found. Install it here (npm i --no-save playwright) or run this where one is.');
}

export async function launch() {
  const { chromium } = await playwright();
  return chromium.launch({ channel: process.env.PAL_BROWSER });
}
