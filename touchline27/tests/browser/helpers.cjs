// Shared by the browser checks: serves dist/ and opens it in Chromium.
const { mkdirSync } = require('node:fs');
const { join, resolve } = require('node:path');
const { chromium } = require('playwright');

const root = join(__dirname, '../..');
const out = join(root, 'out');
/** What to serve: the last build, or a folder named on the command line. */
const folder = process.argv[2]?.includes('/') ? resolve(process.argv[2]) : join(root, 'dist');
let failures = 0;

function check(name, pass, detail = '') {
  if (!pass) failures++;
  console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}${detail === '' ? '' : `: ${detail}`}`);
}

/** `phone` gives a touch screen that many real pixels wide and high, with `width` and `height` still in the page's own. */
async function open({ width = 1280, height = 720, phone, before } = {}) {
  mkdirSync(out, { recursive: true });
  const { serve } = await import('../../scripts/serve.mjs');
  const server = await serve(folder, 0);
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width, height }, ...(phone ? { hasTouch: true, isMobile: true, deviceScaleFactor: phone / width } : {}) });
  const errors = [];
  // Taking a screenshot makes the software driver grumble about ReadPixels. That is this script's doing.
  page.on('console', m => { if (/error|warning/.test(m.type()) && !m.text().includes('GPU stall due to ReadPixels')) errors.push(m.text().slice(0, 600)); });
  page.on('pageerror', e => errors.push(String(e.stack ?? e).slice(0, 600)));
  if (before) await before(page);
  const base = `http://127.0.0.1:${server.address().port}/`;
  return {
    page, errors, base,
    /** Loads the page and waits until it says it is ready. */
    async go(query = '') {
      await page.goto(base + query);
      await page.waitForFunction(() => window.__tl27?.ready || window.__tl27?.failed, null, { timeout: 90_000 });
      const failed = await page.evaluate(() => window.__tl27.failed);
      if (failed) throw new Error(`page failed: ${failed}\n${errors.join('\n')}`);
    },
    async close() { await browser.close(); server.close(); },
  };
}

/** Prints the total and sets the exit code. */
function finish() {
  console.log(failures ? `${failures} failed` : 'all passed');
  process.exitCode = failures ? 1 : 0;
}

module.exports = { open, check, finish, out };
