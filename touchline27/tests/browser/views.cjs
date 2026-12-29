// The two views of a match, and how to change them. Usage: node tests/browser/views.cjs
const { join } = require('node:path');
const { open, check, finish, looking, out } = require('./helpers.cjs');

const LIMIT = { calls: 120, triangles: 600_000 };
const mode = page => page.evaluate(() => { window.__tl27.advance(2); const { camera } = window.__tl27.play.picture; return { mode: camera.mode, up: Math.round(camera.eye.y), kept: JSON.parse(localStorage.tl27).view, pressed: document.querySelector('.eye').getAttribute('aria-pressed') }; });
const same = (got, want) => JSON.stringify({ ...got, up: undefined }) === JSON.stringify({ ...want, up: undefined });
const TV = { mode: 'play', kept: 'tv', pressed: 'false' }, DRONE = { mode: 'drone', kept: 'drone', pressed: 'true' };

async function change() {
  const { page, errors, go, close } = await open({ width: 891, height: 411, phone: 1782 }), cdp = await page.context().newCDPSession(page);
  await page.addInitScript(() => { localStorage.tl27 ??= JSON.stringify({ minutes: 2, quality: 'performance' }); }); await go('?still=1&auto=1&seed=7&pixels=20000'); await page.click('.ball');
  const open1 = () => page.evaluate(() => { const { play, advance } = window.__tl27, s = play.session.match.state; for (let i = 0; i < 20000 && !(s.phase === 'open' && s.ball.state === 'held' && s.time > 12); i++) advance(1); });
  await open1(); check('one starts with television', same(await mode(page), { ...TV, kept: undefined }), JSON.stringify(await mode(page)));
  const box = await page.locator('.eye').boundingBox(); check('the button is big enough for a thumb', box.width >= 44 && box.height >= 44, JSON.stringify(box));
  // Another finger steers meanwhile.
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 1, x: 150, y: 250 }] }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 1, x: 150, y: 250 }, { id: 2, x: box.x + 25, y: box.y + 25 }] }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [{ id: 2, x: box.x + 25, y: box.y + 25 }] }); await page.waitForTimeout(150);
  const flown = await mode(page); check('the button changes to the drone while the other thumb steers', same(flown, DRONE) && flown.up > 14, JSON.stringify(flown)); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  // With a mouse, and then on with the keys: Space is for the ball.
  await page.click('.eye'); await page.keyboard.press('Space'); const tapped = await mode(page); await page.click('.eye'); check('after a click on it Space still belongs to the ball', same(tapped, TV), JSON.stringify(tapped));
  await page.keyboard.press('KeyV'); check('V changes back', same(await mode(page), TV), JSON.stringify(await mode(page)));
  await page.click('.pause'); await page.locator('.choice', { hasText: 'View' }).getByText('Drone').click(); await page.keyboard.press('KeyV'); await page.click('.ball'); check('so does the pause menu, where V does nothing', same(await mode(page), DRONE), JSON.stringify(await mode(page)));
  await go('?still=1&auto=1&seed=7&pixels=20000'); await page.click('text=Settings'); check('it is kept, and in the settings too', (await page.locator('.choice', { hasText: 'View' }).locator('[aria-checked=true]').textContent()) === 'Drone'); await page.click('text=Done');
  await page.click('.ball'); await open1(); check('the next match starts with it', same(await mode(page), DRONE));
  // The graphics are lost, and everything is built again.
  await page.evaluate(() => { window.__tl27.play.ground.view.renderer?.forceContextLoss?.() ?? document.querySelector('canvas').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext(); }); await page.waitForFunction(() => window.__tl27.screen === 'message'); await page.click('.ui button'); await page.waitForFunction(() => window.__tl27.screen !== 'message');
  if (await page.evaluate(() => window.__tl27.screen) === 'paused') await page.click('.ball'); check('and it is still there after the graphics were reset', same(await mode(page), DRONE), JSON.stringify(await mode(page)));
  const lines = errors.filter(e => !/context lost|CONTEXT_LOST/i.test(e)); check('no errors in the page', lines.length === 0, lines.join('\n')); await close();
}

/** A whole match from above: what is drawn, and what lies on what. */
async function fly(format, size) {
  const { page, errors, go, close } = await open(size), name = `${format} at ${size.width} × ${size.height}`; await looking(page);
  await page.addInitScript(format => { localStorage.tl27 = JSON.stringify({ format, minutes: 2, minutesXV: 3, quality: 'high', view: 'drone', weather: 'rain' }); }, format);
  await go('?still=1&auto=1&seed=4&stats=1&pixels=40000'); await page.click('.ball');
  const looks = await page.evaluate(() => { const list = [], { play, advance, draw, stats } = window.__tl27, s = play.session.match.state; let n = 0; while (s.phase !== 'fullTime' && list.length < 4000) { advance(15); const { mode } = play.picture.camera; let cost = null; if (++n % 40 === 0) { stats.begin(); draw(); cost = stats.read(); } list.push({ ...window.look(), mode, cost, at: s.time }); } return list; });
  const all = (what, pass, from = looks) => { const bad = from.filter(l => !pass(l)); check(`${name}: ${what} (${from.length} looks)`, from.length > 0 && bad.length === 0, bad.length ? `${bad.length} wrong, first ${JSON.stringify(bad[0])}` : ''); };
  const above = looks.filter(l => l.mode === 'drone'), costs = above.filter(l => l.cost).map(l => l.cost), most = key => Math.max(...costs.map(c => c[key]));
  check(`${name}: draw calls`, most('calls') <= LIMIT.calls, `${most('calls')} of ${LIMIT.calls}`); check(`${name}: triangles`, most('triangles') <= LIMIT.triangles, `${most('triangles')} of ${LIMIT.triangles}`);
  all('nothing lies on anything else', l => l.overlaps.length === 0); all('nobody is drawn with bones that were not moved', l => !l.coarse);
  all('whoever has the ball has a ring', l => l.marks.includes(l.holder >= (format === 'fifteens' ? 15 : 7) ? 'carrier' : 'you'), above.filter(l => l.holder >= 0 && l.phase === 'open')); all('and so has a ball on its own', l => l.marks.includes('ball'), above.filter(l => l.holder < 0 && l.phase === 'open'));
  await page.screenshot({ path: join(out, `views-${format}.png`) }); check(`${name}: no errors in the page`, errors.length === 0, errors.join('\n')); await close();
}

(async () => { await Promise.all([change(), fly('sevens', { width: 740, height: 360, phone: 1480 }), fly('fifteens', { width: 915, height: 412, phone: 1830 })]); finish(); })().catch(e => { console.error(e); process.exit(1); });
