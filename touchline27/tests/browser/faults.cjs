// Checks what the phone test does when things go wrong. Usage: node tests/browser/faults.cjs [folder to serve]
const { open, check, finish } = require('./helpers.cjs');
const SIZE = { width: 832, height: 384 };
const screenOf = page => page.evaluate(() => document.querySelector('.ui')?.dataset.screen);

/** An asset is missing: a readable message with the reason, not a menu with dead buttons. */
async function missingAsset() {
  const { page, close, base } = await open({ ...SIZE, before: p => p.route('**/players.bin', r => r.fulfill({ status: 404, body: '' })) });
  await page.goto(base + '?test=1&fast=1');
  await page.waitForFunction(() => window.__tl27?.failed, null, { timeout: 30_000 });
  check('a missing file shows what went wrong', (await screenOf(page)) === 'problem' && /players\.bin/.test(await page.inputValue('textarea', { timeout: 3000 }).catch(() => '')));
  check('Back from there closes the app', (await page.evaluate(() => window.__tl27.back())) === false);
  await close();
}

/** Something breaks in the middle of drawing. */
async function brokenFrame() {
  const { page, go, close } = await open(SIZE);
  await go('?test=1&fast=1');
  await page.evaluate(() => { performance.now = () => { throw new Error('made up for this check'); }; });
  await page.waitForFunction(() => document.querySelector('.ui').dataset.screen === 'problem', null, { timeout: 10_000 }).catch(() => {});
  check('an error while drawing shows what went wrong', /made up for this check/.test(await page.inputValue('textarea', { timeout: 3000 }).catch(() => '')));
  await close();
}

/** Slow start: nothing to press until pressing works. */
async function slowStart() {
  const { page, close, base } = await open({ ...SIZE, before: p => p.route('**/players.bin', async r => { await new Promise(f => setTimeout(f, 2500)); await r.continue(); }) });
  await page.goto(base + '?test=1&fast=1&closed=crash');
  await page.waitForSelector('.ui');
  await page.waitForTimeout(1200);
  check('while loading there is nothing to press', (await page.locator('.ui button').count()) === 0 && /Loading/.test(await page.textContent('.ui')));
  await page.waitForFunction(() => window.__tl27.ready, null, { timeout: 60_000 });
  check('then the menu works', (await page.locator('.ui button').count()) >= 4);
  check('the menu says that Android closed the page', /closed/.test(await page.textContent('.ui')));
  await close();
}

/** The phone's driver refuses the players' shader. They vanish and everything gets faster, which must not pass. */
async function refusedShader() {
  const { page, go, close } = await open({ ...SIZE, before: p => p.addInitScript(() => {
    const gl = WebGL2RenderingContext.prototype, original = gl.shaderSource;
    gl.shaderSource = function (shader, text) { original.call(this, shader, /uPose/.test(text) ? text + '\nthis is refused' : text); };
  }) });
  await go('?test=1&fast=1');
  await page.waitForTimeout(500);
  check('the menu warns that part of the picture is missing', /could not draw/.test(await page.textContent('.ui')));
  await page.click('text=Run test');
  await page.waitForSelector('textarea', { timeout: 120_000 });
  const text = await page.inputValue('textarea');
  check('a refused shader passes nothing', !/PASS/.test(text) && (text.match(/NOT VALID/g) ?? []).length === 8 && (await page.locator('.verdict.pass').count()) === 0);
  check('the report holds the message of the driver', /shader/i.test(text) && /ERROR/.test(text));
  await close();
}

/** Real script memory over 10,000 frames, a fifth of a match, so a fifth of the 20 MB the design allows. */
async function memory() {
  const { page, go, close } = await open(SIZE);
  await go('?scene=clip');
  await page.evaluate(() => { window.__tl27.match('rain', 'behindCarrier'); window.__tl27.advance(600, 1 / 60); window.__tl27.picture(); });
  const cdp = await page.context().newCDPSession(page);
  const used = async () => { await cdp.send('HeapProfiler.collectGarbage'); return (await cdp.send('Runtime.getHeapUsage')).usedSize / 1048576; };
  const before = await used();
  for (let i = 0; i < 20; i++) await page.evaluate(() => { window.__tl27.advance(500, 1 / 60); window.__tl27.picture(); });
  const grown = (await used()) - before;
  check('memory grows by less than 4 MB in 10,000 frames', grown < 4, `${grown.toFixed(2)} MB on top of ${before.toFixed(0)}`);
  await close();
}

(async () => {
  await Promise.all([refusedShader(), memory(), (async () => { await missingAsset(); await brokenFrame(); await slowStart(); })()]);
  finish();
})().catch(error => { console.error(String(error).slice(0, 2500)); process.exit(1); });
