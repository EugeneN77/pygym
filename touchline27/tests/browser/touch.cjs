// Real fingers on the controls. Usage: node tests/browser/touch.cjs
const { join } = require('node:path');
const { open, check, finish, out } = require('./helpers.cjs');

const SLOT = (id, enabled = true) => ({ id, enabled }), NONE = { main: null, left: null, right: null, read: null, skipL: null, skipR: null };
const CARRY = { main: SLOT('kick'), left: SLOT('passL'), right: SLOT('passR'), read: null, skipL: SLOT('skipL'), skipR: SLOT('skipR', false) }, DEFEND = { ...NONE, main: SLOT('tackle'), read: SLOT('intercept') };

(async () => {
  const { page, errors, go, close } = await open({ width: 891, height: 411, phone: 2340 });
  const cdp = await page.context().newCDPSession(page); await go('?scene=touch');
  // What is on the glass now, by finger. Each call says what every finger does, as a real screen would.
  const fingers = new Map();
  const send = async type => { await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [...fingers].map(([id, [x, y]]) => ({ id, x, y })) }); await frames(2); };
  const frames = n => page.evaluate(n => new Promise(r => { const next = () => (n-- > 0 ? requestAnimationFrame(next) : r()); next(); }), n);
  const put = (id, x, y) => { fingers.set(id, [x, y]); return send('touchStart'); }, slide = (id, x, y) => { fingers.set(id, [x, y]); return send('touchMove'); };
  // For 'touchEnd' the list says who goes, not who stays.
  const lift = async id => { const [x, y] = fingers.get(id); fingers.delete(id); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: fingers.size ? [{ id, x, y }] : [] }); await frames(2); };
  const now = () => page.evaluate(() => { const { at, x, y, ...held } = window.__tl27.last(); return { x: +x.toFixed(2), y: +y.toFixed(2), ...held }; });
  const show = b => page.evaluate(b => window.__tl27.show(b), b);
  const box = name => page.locator(`.buttons .${name}`).evaluate(e => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, cx: r.left + r.width / 2, cy: r.top + r.height / 2 }; });
  const is = (name, got, want) => check(name, Object.entries(want).every(([k, v]) => (typeof v === 'number' ? Math.abs(got[k] - v) < 0.02 : got[k] === v)), JSON.stringify(got));
  const STILL = { x: 0, y: 0, main: false, left: false, right: false, read: false, skipL: false, skipR: false };

  await show(CARRY); const main = await box('main'), left = await box('left'), right = await box('right');
  await page.evaluate(() => { window.ups = []; for (const t of ['pointerup', 'pointercancel']) addEventListener(t, e => window.ups.push(e.pointerId), true); });
  await put(1, 150, 250); is('a thumb that only lands asks for nothing', await now(), STILL);
  await slide(1, 150, 198); is('up the screen is up', await now(), { x: 0, y: 1 });
  await put(2, right.cx, right.cy); is('stick and button work together', await now(), { y: 1, right: true, main: false });
  await slide(1, 330, 60); const far = await now(); check('a thumb off the circle keeps steering', Math.abs(Math.hypot(far.x, far.y) - 1) < 0.02 && far.x > 0.5 && far.y > 0.3 && far.right, JSON.stringify(far));
  await slide(1, 330 - 90, 60); check('and turns round without a long way back', (await now()).x < 0, String((await now()).x));
  await slide(1, 520, 250); check('the stick may cross into the right part', (await now()).x > 0.7 && !(await now()).main);
  await put(3, 200, 300); await slide(3, 100, 300); const third = await now(); check('a third finger changes nothing', third.x > 0.7 && third.right && !third.left && !third.main, JSON.stringify(third));
  await put(4, right.cx + 5, right.cy + 5); await lift(4); check('(exactly one finger was lifted)', (await page.evaluate(() => window.ups.length)) === 1); is('a second finger on a held button does not let go of it', await now(), { right: true });
  await lift(3); await lift(1); is('lifting it centres the stick', await now(), { x: 0, y: 0, right: true }); await lift(2); is('and the button lets go', await now(), STILL);

  await put(1, 150, 250); await slide(1, 190, 250); await put(2, main.cx, main.cy); fingers.clear(); await send('touchCancel'); is('a touch cancelled by the system lets go of everything', await now(), STILL);
  check('and nothing looks held', await page.locator('[data-held]').count() === 0);
  await put(1, 150, 250); await slide(1, 190, 250); await put(2, main.cx, main.cy);
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  await frames(2); is('a hidden page lets go of everything', await now(), STILL); await slide(1, 210, 250); is('and fingers that stayed do not count again', await now(), STILL);
  await page.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); }); await lift(1); await lift(2);

  // The game acts when a button goes down. One that changes under the finger must not go down again.
  const pressesOf = name => page.evaluate(name => window.__tl27.log.reduce((n, l, i, all) => n + (l[name] && !all[i - 1]?.[name] ? 1 : 0), 0), name), wipe = () => page.evaluate(() => { window.__tl27.log.length = 0; });
  await show(DEFEND); await frames(2); await wipe(); await put(2, main.cx, main.cy); await show(NONE); await frames(3); await show(CARRY); await frames(3);
  check('a button that changes while held is not pressed again', await pressesOf('main') === 1, `${await pressesOf('main')} presses`); await lift(2);
  await wipe(); await put(2, main.cx, main.cy); await lift(2); check('and works again after it was let go', await pressesOf('main') === 1);
  await show(NONE); await wipe(); await put(2, main.cx, main.cy); await show(CARRY); await frames(2); check('a finger that waits where a button appears does not press it', await pressesOf('main') === 0); await lift(2);

  const quick = await page.evaluate(([x, y]) => new Promise(done => {
    const layer = document.querySelector('.controls'), at = performance.now(), base = { bubbles: true, clientX: x, clientY: y, pointerId: 1, pointerType: 'mouse', button: 0 };
    window.__tl27.log.length = 0; layer.dispatchEvent(new PointerEvent('pointerdown', base)); layer.dispatchEvent(new PointerEvent('pointerup', base));
    requestAnimationFrame(() => requestAnimationFrame(() => done({ taps: window.__tl27.log.filter(l => l.left).length, first: window.__tl27.log[0].left, ms: window.__tl27.log[0].at - at })));
  }), [left.cx, left.cy]);
  check('a tap shorter than a picture still counts, once, in the next one', quick.first && quick.taps === 1, `${quick.ms.toFixed(0)} ms`);
  await put(2, main.x - 5, main.cy); is('a near miss counts', await now(), { main: true, read: false }); await lift(2);
  const skip = await box('skipL'); await put(2, skip.cx, skip.cy); is('a skip is not a pass', await now(), { skipL: true, left: false, main: false }); await lift(2);
  await put(2, skip.cx, skip.y + skip.h + 11); is('and between the two it is only one of them', await now(), { skipL: false, left: true }); await lift(2);
  await page.keyboard.down('KeyW'); await page.keyboard.down('Space'); await frames(2); is('keys work', await now(), { y: 1, main: true }); await page.keyboard.up('KeyW'); await page.keyboard.up('Space'); await frames(2); is('and let go', await now(), STILL);

  const ALL = { main: SLOT('kickOff'), left: SLOT('offloadL'), right: SLOT('offloadR'), read: SLOT('intercept', false), skipL: SLOT('skipL'), skipR: SLOT('skipR') };
  for (const [w, h, wide, inset] of [[891, 411, 2340, [0, 34, 0, 34]], [891, 411, 2340, [0, 0, 0, 48]], [800, 360, 1600, [0, 0, 0, 0]], [800, 360, 1600, [0, 40, 21, 0]]]) {
    await page.setViewportSize({ width: w, height: h }); const [top, r, bottom, l] = inset;
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top, right: r, bottom, left: l } }); await show(ALL); await frames(3);
    const boxes = await Promise.all(['main', 'left', 'right', 'read', 'skipL', 'skipR'].map(box)), stick = await page.locator('.stick').evaluate(e => { const r = e.getBoundingClientRect(); return { x: r.left - 56, y: r.top - 56, w: 112, h: 112 }; }), name = `${wide} wide, safe area ${inset}`;
    const inside = b => b.x >= l && b.y >= top && b.x + b.w <= w - r && b.y + b.h <= h - bottom;
    check(`${name}: every button is inside`, [...boxes, stick].every(inside)); check(`${name}: at least 72 across, 56 high and right of the stick's part`, boxes.every(b => b.w >= 72 && b.h >= 56 && b.x > w * 0.45));
    const gap = (a, b) => Math.max(a.x - b.x - b.w, b.x - a.x - a.w, a.y - b.y - b.h, b.y - a.y - a.h);
    const gaps = boxes.flatMap((a, i) => boxes.slice(i + 1).map(b => gap(a, b))); check(`${name}: at least 14 between`, Math.min(...gaps) >= 13.9, Math.min(...gaps).toFixed(1));
    const tight = await page.locator('.buttons span').evaluateAll(all => all.filter(s => s.scrollWidth > s.parentElement.clientWidth - 14).map(s => s.textContent)); check(`${name}: words fit`, tight.length === 0, tight.join());
  }
  await page.setViewportSize({ width: 891, height: 411 }); await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 0, right: 0, bottom: 0, left: 34 } }); await show(CARRY); await page.screenshot({ path: join(out, 'touch.png') });
  check('no errors', errors.length === 0, errors.join('\n')); await close(); finish();
})().catch(e => { console.error(e); process.exit(1); });
