// Checks the phone test in a browser, with one-second cases. Usage: node tests/browser/bench.cjs [folder to serve]
const { open, check, finish, out } = require('./helpers.cjs');

const SIZE = { width: 832, height: 384 }; // an S24 Ultra on its side, in CSS pixels
const INSETS = { left: 44, right: 20, top: 6, bottom: 18 };

/** Lets a check pretend that the app is in the background. */
const canHide = page => page.addInitScript(() => {
  window.hiddenNow = false;
  Object.defineProperty(document, 'hidden', { get: () => window.hiddenNow });
  window.setHidden = v => { window.hiddenNow = v; document.dispatchEvent(new Event('visibilitychange')); };
});

async function wellPlaced(page, screen) {
  const bad = await page.evaluate(({ INSETS, SIZE }) => [...document.querySelectorAll('.ui button:not(.big), textarea')].filter(b => {
    const r = b.getBoundingClientRect();
    return r.height < 48 || r.width < 48 || r.left < INSETS.left || r.top < INSETS.top || r.right > SIZE.width - INSETS.right || r.bottom > SIZE.height - INSETS.bottom;
  }).map(b => { const r = b.getBoundingClientRect(); return `${b.textContent || b.tagName} ${[r.left, r.top, r.right, r.bottom].map(Math.round)}`; }), { INSETS, SIZE });
  check(`${screen}: controls are at least 48 px and clear of the camera hole`, bad.length === 0, bad.join('; '));
}
const back = page => page.evaluate(() => window.__tl27.back());
const screenOf = page => page.evaluate(() => document.querySelector('.ui').dataset.screen);

/** `heat` is what the app says, if there is one. */
async function start(heat) {
  const it = await open({ ...SIZE, before: canHide }), cdp = await it.page.context().newCDPSession(it.page);
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: INSETS });
  if (heat) await it.page.addInitScript(h => { window.heat = h; window.awake = []; window.tl27Phone = { heat: () => JSON.stringify(window.heat), awake: on => { window.awake.push(on); } }; }, heat);
  await it.go('?test=1&fast=1');
  return it;
}

async function testFlow() {
  const { page, errors, close } = await start();
  await page.waitForTimeout(600);
  await wellPlaced(page, 'menu');

  await page.click('text=Run test');
  await page.waitForFunction(() => window.__tl27.runner?.results.length === 1, null, { timeout: 30_000 });
  await wellPlaced(page, 'test');
  await page.waitForFunction(() => /^2 of 8: Medium, 14 players, night$/.test(document.querySelector('.status').textContent) && document.querySelector('.bar i').style.transform !== '', null, { timeout: 20_000 });
  check('the test says what it is doing', true);
  check('Back during a test returns to the menu', (await back(page)) === true && (await screenOf(page)) === 'menu');

  // Hide the page halfway through the second case.
  await page.click('text=Run test');
  await page.waitForFunction(() => { const r = window.__tl27.runner; return r.results.length === 1 && r.progress > 0.2; }, null, { timeout: 30_000 });
  const away = await page.evaluate(async () => {
    const r = window.__tl27.runner; window.setHidden(true);
    const at = r.progress; await new Promise(f => setTimeout(f, 1500));
    const later = r.progress; window.setHidden(false);
    return { at, later, results: r.results.length };
  });
  check('hiding the page sends the case back to its start and pauses it', away.results === 1 && Math.abs(away.at - 1 / 8) < 1e-6 && away.later === away.at, JSON.stringify(away));
  await page.waitForSelector('textarea', { timeout: 60_000 });
  const results = await page.evaluate(() => window.__tl27.runner.results);
  check('all eight results appear', results.length === 8 && (await page.locator('tbody tr').count()) === 8);
  check('only the hidden case was restarted', results.map(r => r.restarts).join() === '0,1,0,0,0,0,0,0', results.map(r => r.restarts).join());
  check('time in the background is not reported as slow frames', results[1].low1Fps > 1, results[1].low1Fps.toFixed(1));
  for (const [at, players] of [[5, 14], [6, 30]]) { const match = results[at]; check(`the match of ${players} says what its rules, players and falls cost`, match.label === 'Match' && match.players === players && match.animMs > 0 && match.physicsMs >= 0 && match.simMs >= 0 && match.worstMs >= match.animMs, JSON.stringify(match)); }
  await wellPlaced(page, 'results');
  await page.screenshot({ path: `${out}/results.png` });

  const text = await page.inputValue('textarea');
  await page.evaluate(() => { navigator.clipboard.writeText = async t => { window.copied = t; }; });
  await page.click('text=Copy results'); await page.waitForFunction(() => document.querySelector('.note').textContent === 'Copied');
  check('Copy results copies the whole report', (await page.evaluate(() => window.copied)) === text && text.includes('Max · 30 players · rain'));
  await page.evaluate(() => { navigator.clipboard.writeText = async () => { throw new DOMException('refused', 'NotAllowedError'); }; document.execCommand = () => false; });
  await page.click('text=Copy results');
  await page.waitForFunction(() => document.querySelector('.note').textContent !== 'Copied');
  check('when copying is refused, the text is selected and a hint shows', (await page.textContent('.note')) === 'Press and hold to copy.'
    && (await page.evaluate(() => { const t = document.querySelector('textarea'); return document.activeElement === t && t.selectionEnd - t.selectionStart; })) === text.length);
  check('Back from the results returns to the menu', (await back(page)) === true && (await screenOf(page)) === 'menu');
  await wellPlaced(page, 'menu with last results');
  await page.reload(); await page.waitForFunction(() => window.__tl27?.ready, null, { timeout: 60_000 });
  await page.click('text=Last results');
  check('the last results are still there after a restart', (await page.inputValue('textarea')) === text);
  check('no console errors', errors.length === 0, errors.slice(0, 3).join('\n'));

  await close();
}

async function lookFlow() {
  const { page, errors, close } = await start();
  await page.click('text=Look around');
  await wellPlaced(page, 'look around');
  for (const [press, wanted] of [['Rain', 'Rain'], ['Medium', 'Medium'], ['Close-up', 'Close-up'], ['Slow motion', 'Slow motion']]) {
    await page.click(`button:text-is("${press}")`);
    check(`${press} can be chosen`, (await page.getAttribute(`button:text-is("${wanted}")`, 'aria-pressed')) === 'true');
  }
  await page.waitForFunction(() => /\d fps/.test(document.querySelector('.status').textContent), null, { timeout: 20_000 });
  check('Back from look around returns to the menu', (await back(page)) === true && (await screenOf(page)) === 'menu');
  check('looking around logs no errors', errors.length === 0, errors.slice(0, 3).join('\n'));

  // Lose the graphics on purpose.
  await page.evaluate(() => document.querySelector('#view').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext());
  await page.waitForSelector('.ui[data-screen=message]');
  check('lost graphics show a message', (await page.textContent('.big')) === 'The graphics were reset. Tap to restart.');
  await Promise.all([page.waitForNavigation(), page.click('.big')]);
  await page.waitForFunction(() => window.__tl27?.ready, null, { timeout: 60_000 });
  check('a tap restarts the app', (await screenOf(page)) === 'menu');
  await close();
}

async function longFlow() {
  const { page, close } = await start({ status: 0, headroom: 0.4, battery: 30 });
  await page.click('text=Long test'); await page.waitForFunction(() => window.__tl27.runner?.results.length > 0, null, { timeout: 30_000 }); await page.evaluate(() => { window.heat = { status: 3, headroom: 0.97, battery: 42 }; });
  await page.waitForSelector('textarea', { timeout: 60_000 });
  check('the long test lists all 14 minutes', (await page.locator('tbody tr').count()) === 14 && (await page.inputValue('textarea')).includes('Minute 14 · Medium · 14 players · rain'));
  check('it says how warm the phone got', (await page.inputValue('textarea')).includes('Heat: battery 30.0 °C, then 42.0 °C · headroom 0.40, then 0.97 · status 0, then 3, at most 3'), (await page.inputValue('textarea')).split('\n').find(l => l.startsWith('Heat')));
  check('the screen stayed on for the test, and may sleep now', (await page.evaluate(() => window.awake.join())).endsWith('true,false'), await page.evaluate(() => window.awake.join()));
  const played = await page.evaluate(() => { const { show } = window.__tl27.stage, { state } = show.session.match; return { minutes: state.time / 60, tries: state.stats }; });
  // Each minute lasts about a second here. A match that began anew every minute would be no older than that, 0.02 minutes, and a busy computer plays fewer of them.
  check('all of it is one match', played.minutes > 0.05, JSON.stringify(played));
  // The short test above may be over before anybody falls, and nobody does during a kick at goal or a review. A minute has always room for it.
  const costs = await page.evaluate(() => {
    const { show } = window.__tl27.stage, all = { simMs: 0, physicsMs: 0, animMs: 0 }, cost = {};
    for (let i = 0; i < 720 || i < 3600 && !all.physicsMs; i++) { show.update(1 / 60, cost); for (const k in all) all[k] += cost[k]; }
    return all;
  });
  check('rules, players and falls each take time that is counted', costs.simMs > 0 && costs.physicsMs > 0 && costs.animMs > 0, JSON.stringify(costs));
  await wellPlaced(page, 'long results');
  await close();
}

const OLD = "This phone's web component is too old. Update Android System WebView in the Play Store, then try again.";

async function noWebgl() {
  const { page, go, close } = await open({ ...SIZE, before: p => p.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null; }) });
  await go('?test=1&fast=1');
  check('without WebGL 2 the WebView message shows', (await page.textContent('.big')) === OLD && (await back(page)) === false);
  await close();
}

async function oldEngine() {
  const { page, close, base } = await open({ ...SIZE, before: p => p.route('**/main.js', r => r.fulfill({ contentType: 'text/javascript', body: 'this is not something it can read' })) });
  await page.goto(base);
  await page.waitForSelector('.big');
  check('an engine that cannot read the code shows the WebView message', (await page.textContent('.big')) === OLD);
  await close();
}

(async () => { await Promise.all([testFlow(), lookFlow(), longFlow(), noWebgl(), oldEngine()]); finish(); })()
  .catch(error => { console.error(String(error).slice(0, 2500)); process.exit(1); });
