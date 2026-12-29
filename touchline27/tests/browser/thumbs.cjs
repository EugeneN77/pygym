// Two thumbs in the real game, a call in the middle of a kick, and a screen that is faster than the game. Usage: node tests/browser/thumbs.cjs
const { open, check, finish, out, startMatch } = require('./helpers.cjs');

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
  await tap(1, '.ball'); check('one finger on Play brings the team sheet', (await screenOf(page)) === 'lineup'); await tap(1, '.ball'); check('and on Kick off plays', (await screenOf(page)) === 'match'); const was = await kept(page);
  await tap(1, '.pause'); check('one finger pauses', (await screenOf(page)) === 'paused'); check('and presses nothing behind the icon', (await kept(page)) === was);
  await tap(1, '.ball'); check('and resumes', (await screenOf(page)) === 'match');
  await put(1, 150, 250); await slide(1, 150, 200); await tap(2, '.pause'); check('the pause icon works while the left thumb steers', (await screenOf(page)) === 'paused', await screenOf(page)); check('and presses nothing behind it', (await kept(page)) === was);
  if ((await screenOf(page)) !== 'paused') { await lift(1); await tap(1, '.pause'); await put(1, 150, 250); }
  await tap(2, '.ball'); check('and Resume while it still rests there', (await screenOf(page)) === 'match', await screenOf(page)); await lift(1);
  check('no errors in the page', errors.length === 0, errors.join('\n')); await close();
}

async function callWhileKicking() {
  const { page, errors, go, close } = await open(saved({ userKicks: false })); await go('?still=1&seed=2&pixels=20000'); const { put, tap, at, cancel } = await glass(page); await startMatch(page);
  const ready = await page.evaluate(() => { const { play, advance } = window.__tl27, m = play.session.match; for (let n = 0; n < 7200; n++) { if (m.state.phase === 'open' && m.state.ball.holder >= 0 && m.buttons().main?.id === 'kick' && m.buttons().main.enabled) return true; advance(1); } return false; });
  const now = () => page.evaluate(() => { const s = window.__tl27.play.session.match.state; return { power: s.power, kick: s.kick?.kind ?? null, holder: s.ball.holder, time: s.time }; }), ahead = n => page.evaluate(n => window.__tl27.advance(n), n);
  await put(1, ...await at('.buttons .main')); await ahead(24); const held = await now(); check('a kick is being held', ready && held.power > 0.1 && held.kick === null, JSON.stringify(held));
  await page.evaluate(() => dispatchEvent(new Event('blur'))); await cancel(); check('a call pauses the match', (await screenOf(page)) === 'paused'); await tap(1, '.ball'); await ahead(3);
  const then = await now(); check('after Resume nobody kicks by themselves', (await screenOf(page)) === 'match' && then.time > held.time && then.power === 0 && then.kick === null && then.holder === held.holder, JSON.stringify(then));
  check('no errors in the page', errors.length === 0, errors.join('\n')); await close();
}

/** Runs in the page: puts the match into a moment of the full game, as if play had come to it by itself. */
const moments = page => page.addInitScript(() => {
  const lineUp = (kind, x, z) => { const s = window.__tl27.play.session.match.state; s.pass = s.kick = s.take = s.hold = s.ruck = s.landing = s.aiming = s.meter = null; if (kind === 'penalty') s.penalty = { team: 0, x, z, left: 30 }; s.next = { kind, team: 0, x, z, in: 0 }; for (let n = 0; n < 60 && s.next; n++) window.__tl27.advance(1); return s; };
  window.moment = { scrum: () => lineUp('scrum', 0, 0), lineout: () => lineUp('lineout', -34, 0), penalty: () => lineUp('penalty', 6, -20), drop() { const s = lineUp('freeKick', 0, -25); for (let n = 0; n < 300 && !(s.phase === 'open' && s.ball.state === 'held'); n++) window.__tl27.advance(1); s.heldFor = s.turnedFor = 5; } };
});
const FIFTEENS = { format: 'fifteens', minutesXV: 5 };

/** Two thumbs that come down on two of the three choices of a penalty at the same moment. */
async function oneChoice() {
  const { page, errors, go, close } = await open(saved(FIFTEENS)); await moments(page);
  for (const [first, second] of [['left', 'main'], ['main', 'left'], ['right', 'main']]) {
    await go('?still=1&seed=2&pixels=20000'); const { at } = await glass(page), cdp = await page.context().newCDPSession(page); await startMatch(page);
    const state = await page.evaluate(() => { const s = window.moment.penalty(); window.__tl27.advance(40); window.chosen = []; const was = window.__tl27.play.session.match.step; window.__tl27.play.session.match.step = i => { was(i); for (const e of s.events) if (e.type === 'setPiece') window.chosen.push(e.kind); }; return { phase: s.phase, labels: [...document.querySelectorAll('.buttons > *')].filter(e => !e.hidden).map(e => e.textContent).join() }; });
    check('a penalty offers its three choices', state.phase === 'penalty' && state.labels.split(',').sort().join() === 'Posts,Tap,Touch', JSON.stringify(state));
    const a = await at(`.buttons .${first}`), b = await at(`.buttons .${second}`), point = (id, [x, y]) => ({ id, x, y });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point(1, a), point(2, b)] }); await page.waitForTimeout(150); const chosen = await page.evaluate(() => { window.__tl27.advance(90); return window.chosen; });
    check(`${first} and ${second} at once make one choice`, chosen.length === 1, chosen.join()); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }
  check('no errors in the page', errors.length === 0, errors.join('\n')); await close();
}

/** The page is hidden while a pointer runs. It stops there, and nothing is pressed on the way back, although the thumb was down. */
async function hiddenPointers() {
  const { page, errors, go, close } = await open(saved(FIFTEENS)); await moments(page); await page.addInitScript(() => { window.hiddenNow = false; Object.defineProperty(document, 'hidden', { get: () => window.hiddenNow }); window.setHidden = v => { window.hiddenNow = v; document.dispatchEvent(new Event('visibilitychange')); }; });
  const now = () => page.evaluate(() => { const s = window.__tl27.play.session.match.state, p = document.querySelector('.pointer'); return { time: s.time, phase: s.phase, kick: s.kick?.kind ?? null, tapped: s.setPiece?.contest?.at ?? null, left: s.meter?.secondsLeft ?? null, aims: !!s.aiming, shown: !document.querySelector('.meter').hidden, at: p.style.transform }; });
  for (const [name, get, button, on] of [
    ['a scrum', () => page.evaluate(() => { window.moment.scrum(); window.__tl27.advance(20); }), '.main', s => s.phase === 'scrum' && s.tapped === -1],
    ['a lineout', () => page.evaluate(() => { window.moment.lineout(); window.__tl27.advance(20); }), '.main', s => s.phase === 'lineout' && s.tapped === -1],
    ['a kick at goal', async () => { await page.evaluate(() => { window.moment.penalty(); window.__tl27.advance(40); }); await page.keyboard.press('Space'); await page.evaluate(() => window.__tl27.advance(60)); }, '.main', s => s.phase === 'shot' && s.kick === null && s.left > 50],
    ['a drop goal', async () => { await page.evaluate(() => { window.moment.drop(); window.__tl27.advance(1); }); await page.keyboard.press('KeyG'); await page.evaluate(() => window.__tl27.advance(20)); }, '.read', s => s.aims && s.kick === null && s.left > 2],
  ]) {
    await go('?still=1&seed=2&pixels=20000'); const { put, cancel, at } = await glass(page); await startMatch(page); await get(); const was = await now(); check(`the pointer of ${name} runs`, was.shown && on(was), JSON.stringify(was));
    // The thumb lands, but the page is gone before the game has looked at it.
    await put(1, ...await at(`.buttons ${button}`)); const away = await page.evaluate(() => { window.setHidden(true); window.__tl27.advance(600); window.setHidden(false); window.__tl27.advance(600); return window.__tl27.screen; }); const then = await now();
    check('it stops while the page is hidden', away === 'paused' && then.time === was.time && then.left === was.left && then.at === was.at, JSON.stringify({ was, then })); await cancel(); await startMatch(page); await page.evaluate(() => window.__tl27.advance(6));
    const after = await now(); check('and goes on after Resume without a tap that nobody made', after.time > was.time && on(after) && after.at !== was.at, JSON.stringify(after));
  }
  check('no errors in the page', errors.length === 0, errors.join('\n')); await close();
}

/** Low has 30 pictures a second on Auto, and 60 for whoever asks for them. */
async function fastScreen(fps, pictures) {
  const { page, errors, go, close } = await open(saved({ fps }));
  // A screen of 120 pictures a second, however fast this computer is.
  await page.addInitScript(() => { let now = 0; window.shown = 0; window.requestAnimationFrame = f => setTimeout(() => { window.shown++; f(now += 1000 / 120); }, 0); });
  await go('?seed=7&pixels=20000'); await startMatch(page);
  const { drawn, shown, passed } = await page.evaluate(async () => { const { play } = window.__tl27, { draw } = play, s = play.session.match.state; let drawn = 0; play.draw = () => { drawn++; draw(); }; const from = window.shown, time = s.time; while (window.shown < from + 120) await new Promise(r => setTimeout(r, 5)); return { drawn, shown: window.shown - from, passed: s.time - time }; });
  check(`a screen of 120 Hz gets ${pictures} pictures a second when ${fps} is chosen`, Math.abs(drawn / shown - pictures / 120) < 0.03, `${drawn} of ${shown}`); check('and the match keeps its speed', Math.abs(passed - shown / 120) < 0.06, `${passed.toFixed(2)} s in ${(shown / 120).toFixed(2)} s`);
  check('no errors in the page', errors.length === 0, errors.join('\n')); await close();
}
/** An opponent runs. The user steers with the left thumb, somebody far off, and picks another with the right one. */
async function picksChaser() {
  const { page, errors, go, close } = await open(saved({ userKicks: false })); await go('?still=1&seed=2&pixels=20000'); const { put, tap } = await glass(page); await startMatch(page);
  await put(1, 150, 250);
  const now = () => page.evaluate(() => { const { state } = window.__tl27.play.session.match, c = state.players[state.ball.holder], far = p => Math.hypot(p.x - c.x, p.z - c.z), up = state.players.filter(p => p.team === 0 && p.mode === 'free' && p.onside).sort((a, b) => far(a) - far(b)); return { selected: state.selected, order: up.map(p => p.id), plate: document.querySelector('.plate span').textContent, shirt: state.players[state.selected].shirt }; });
  const found = await page.evaluate(() => { const { play, advance } = window.__tl27, m = play.session.match; for (let n = 0; n < 9000; n++) { const { state: s } = m; if (m.buttons().right?.id === 'switch' && m.buttons().right.enabled && s.ball.holder >= 7) { const c = s.players[s.ball.holder], far = p => Math.hypot(p.x - c.x, p.z - c.z), up = s.players.filter(p => p.team === 0 && p.mode === 'free' && p.onside).sort((a, b) => far(a) - far(b)); if (up.length > 3 && far(up[0]) > 6) { s.selected = up[3].id; s.chosenFor = 9; advance(1); if (s.selected === up[3].id) return true; } } advance(1); } return false; });
  const was = await now(), face = await page.locator('.buttons .right').boundingBox(), label = await page.locator('.buttons .right').innerText(), others = await Promise.all(['.main', '.read'].map(s => page.locator(`.buttons ${s}`).boundingBox()));
  check('Switch is there when an opponent runs', found && label.trim() === 'Switch' && face.width >= 44 && face.height >= 44, JSON.stringify({ found, label, face }));
  check('and lies on no other button', others.every(o => face.x >= o.x + o.width || o.x >= face.x + face.width || face.y >= o.y + o.height || o.y >= face.y + face.height), JSON.stringify({ face, others }));
  await tap(2, '.buttons .right'); await page.evaluate(() => { window.__tl27.advance(1); window.__tl27.draw(); }); await page.screenshot({ path: require('node:path').join(out, 'thumbs-switch.png') }); const then = await now(); check('a press while the other thumb steers gives the closest', then.selected === was.order[0] && then.selected !== was.selected, JSON.stringify({ was, then }));
  await page.evaluate(() => window.__tl27.advance(3)); const named = await now(); check('and their name is over their head', named.plate.startsWith(`${named.shirt} `), JSON.stringify(named));
  check('no errors in the page', errors.length === 0, errors.join('\n')); await close();
}
(async () => { await Promise.all([twoThumbs(), callWhileKicking(), picksChaser()]); await Promise.all([oneChoice(), hiddenPointers()]); await fastScreen(60, 60); await fastScreen('auto', 30); finish(); })().catch(e => { console.error(e); process.exit(1); });
