// Two thumbs in the real game, a call in the middle of a kick, and a screen that is faster than the game. Usage: node tests/browser/thumbs.cjs
const { open, check, finish } = require('./helpers.cjs');

const SIZE = { width: 891, height: 411, phone: 1782 }, saved = settings => ({ ...SIZE, before: p => p.addInitScript(s => { localStorage.tl27 ??= JSON.stringify(s); }, { minutes: 2, quality: 'performance', ...settings }) });
/** What is on the glass now, by finger. Each call says what every finger does, as a real screen would. */
async function glass(page) {
  const cdp = await page.context().newCDPSession(page), fingers = new Map(), rest = () => page.waitForTimeout(150), points = () => [...fingers].map(([id, [x, y]]) => ({ id, x, y }));
  const send = async type => { await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points() }); await rest(); };
  const put = (id, x, y) => { fingers.set(id, [x, y]); return send('touchStart'); }, slide = (id, x, y) => { fingers.set(id, [x, y]); return send('touchMove'); };
  const lift = async id => { const [x, y] = fingers.get(id); fingers.delete(id); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: fingers.size ? [{ id, x, y }] : [] }); await rest(); };
  const at = async selector => { const b = await page.locator(selector).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
  return { put, slide, lift, async tap(id, selector) { await put(id, ...await at(selector)); await lift(id); }, at, async cancel() { fingers.clear(); await send('touchCancel'); } };
}
const screenOf = page => page.evaluate(() => window.__tl27.screen), kept = page => page.evaluate(() => localStorage.tl27);

async function twoThumbs() {
  const { page, errors, go, close } = await open(saved({})); await go('?seed=7&pixels=20000'); const { put, slide, lift, tap } = await glass(page);
  await tap(1, '.ball'); check('one finger on Play plays', (await screenOf(page)) === 'match'); const was = await kept(page);
  await tap(1, '.pause'); check('one finger pauses', (await screenOf(page)) === 'paused'); check('and presses nothing behind the icon', (await kept(page)) === was);
  await tap(1, '.ball'); check('and resumes', (await screenOf(page)) === 'match');
  await put(1, 150, 250); await slide(1, 150, 200); await tap(2, '.pause'); check('the pause icon works while the left thumb steers', (await screenOf(page)) === 'paused', await screenOf(page)); check('and presses nothing behind it', (await kept(page)) === was);
  if ((await screenOf(page)) !== 'paused') { await lift(1); await tap(1, '.pause'); await put(1, 150, 250); }
  await tap(2, '.ball'); check('and Resume while it still rests there', (await screenOf(page)) === 'match', await screenOf(page)); await lift(1);
  check('no errors in the page', errors.length === 0, errors.join('\n')); await close();
}

async function callWhileKicking() {
  const { page, errors, go, close } = await open(saved({ userKicks: false })); await go('?still=1&seed=2&pixels=20000'); const { put, tap, at, cancel } = await glass(page); await tap(1, '.ball');
  const ready = await page.evaluate(() => { const { play, advance } = window.__tl27, m = play.session.match; for (let n = 0; n < 7200; n++) { if (m.state.phase === 'open' && m.state.ball.holder >= 0 && m.buttons().main?.id === 'kick' && m.buttons().main.enabled) return true; advance(1); } return false; });
  const now = () => page.evaluate(() => { const s = window.__tl27.play.session.match.state; return { power: s.power, kick: s.kick?.kind ?? null, holder: s.ball.holder, time: s.time }; }), ahead = n => page.evaluate(n => window.__tl27.advance(n), n);
  await put(1, ...await at('.buttons .main')); await ahead(24); const held = await now(); check('a kick is being held', ready && held.power > 0.1 && held.kick === null, JSON.stringify(held));
  await page.evaluate(() => dispatchEvent(new Event('blur'))); await cancel(); check('a call pauses the match', (await screenOf(page)) === 'paused'); await tap(1, '.ball'); await ahead(3);
  const then = await now(); check('after Resume nobody kicks by themselves', (await screenOf(page)) === 'match' && then.time > held.time && then.power === 0 && then.kick === null && then.holder === held.holder, JSON.stringify(then));
  check('no errors in the page', errors.length === 0, errors.join('\n')); await close();
}

async function fastScreen() {
  const { page, errors, go, close } = await open(saved({}));
  // A screen of 120 pictures a second, however fast this computer is.
  await page.addInitScript(() => { let now = 0; window.shown = 0; window.requestAnimationFrame = f => setTimeout(() => { window.shown++; f(now += 1000 / 120); }, 0); });
  await go('?seed=7&pixels=20000'); await page.click('.ball');
  const { drawn, shown, passed } = await page.evaluate(async () => { const { play } = window.__tl27, { draw } = play, s = play.session.match.state; let drawn = 0; play.draw = () => { drawn++; draw(); }; const from = window.shown, time = s.time; while (window.shown < from + 120) await new Promise(r => setTimeout(r, 5)); return { drawn, shown: window.shown - from, passed: s.time - time }; });
  check('a screen of 120 Hz gets 60 pictures a second', Math.abs(drawn / shown - 0.5) < 0.03, `${drawn} of ${shown}`); check('and the match keeps its speed', Math.abs(passed - shown / 120) < 0.06, `${passed.toFixed(2)} s in ${(shown / 120).toFixed(2)} s`);
  check('no errors in the page', errors.length === 0, errors.join('\n')); await close();
}
(async () => { await Promise.all([twoThumbs(), callWhileKicking()]); await fastScreen(); finish(); })().catch(e => { console.error(e); process.exit(1); });
