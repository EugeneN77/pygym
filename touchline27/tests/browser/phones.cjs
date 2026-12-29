// Which phone gets what: graphics by chip, pictures a second, heat, and changing the graphics in the middle of a match.
// Usage: node tests/browser/phones.cjs [folder] [start|heat|stall|pause|warmth|strain|screens|sharp]
const { check, finish, looking, open, out, startMatch } = require('./helpers.cjs');
const { join } = require('node:path');

const part = process.argv.slice(2).find(a => !a.includes('/')), wants = name => !part || part === name;
const WIDE = { width: 915, height: 412 }, A15 = 'Mali-G57', S21 = 'Mali-G78', S24 = 'Adreno (TM) 750', COOL = { status: 0, headroom: 0.5, battery: 30, saver: false };

/** A phone with this graphics chip in this state. What it is told is written down. Where time counts nothing is drawn (`quick`), because the computer has no graphics chip and would be far slower than any phone. */
const phone = (chip, { size = WIDE, heat = COOL, kept = {}, quick = true } = {}) => open({ ...size, before: page => page.addInitScript(([chip, heat, kept, quick]) => {
  const P = WebGL2RenderingContext.prototype, ask = P.getParameter; P.getParameter = function (what) { return what === 0x9246 ? chip : ask.call(this, what); };
  if (quick) for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'blitFramebuffer', 'clear']) P[name] = () => {};
  window.heat = JSON.parse(sessionStorage.heat ?? 'null') ?? heat; window.awake = []; window.tl27Phone = { heat: () => JSON.stringify(window.heat), awake: on => { window.awake.push(on); } };
  localStorage.tl27 ??= JSON.stringify({ minutes: 5, minutesXV: 5, since: 2, ...kept });
}, [chip, heat, kept, quick]) });
const effort = page => page.evaluate(() => window.__tl27.effort()), said = page => page.evaluate(() => document.querySelector('.ui')?.innerText ?? ''), settled = page => page.waitForFunction(() => window.__tl27.settled(), null, { timeout: 90_000 });
const pick = (page, label, name) => page.locator('.choice', { hasText: label }).locator('button', { hasText: new RegExp(`^${name}$`) }).click();
/** Pictures a second over so many seconds of real time. */
const pace = (page, seconds) => page.evaluate(s => new Promise(done => { const { play } = window.__tl27, draw = play.draw; let n = 0; play.draw = function () { n++; draw.call(this); }; setTimeout(() => { play.draw = draw; done(n / s); }, s * 1000); }), seconds);
const REAL = '?auto=1&seed=3&pixels=9000', STILL = '?still=1&auto=1&seed=3&pixels=20000';

async function start() {
  for (const [name, chip, quality, fps] of [['A15', A15, 'performance', 30], ['S21', S21, 'balanced', 60], ['S24 Ultra', S24, 'high', 60]]) {
    const { page, errors, go, close } = await phone(chip); await go(REAL); const at = await effort(page); check(`${name}: Auto`, at.level === quality && at.fit.fps === fps, JSON.stringify(at));
    const menu = await pace(page, 2); check(`${name}: menus are drawn at most 30 times a second`, menu > 5 && menu <= 31, menu); check(`${name}: the screen may sleep in the menus`, (await page.evaluate(() => window.awake.at(-1))) === false);
    await startMatch(page); const drawn = await pace(page, 3); check(`${name}: at most ${fps} pictures a second in the match`, drawn > fps * 0.7 && drawn <= fps + 1, drawn); check(`${name}: the screen stays on in the match`, (await page.evaluate(() => window.awake.at(-1))) === true);
    await page.keyboard.press('Escape'); await page.waitForFunction(() => window.__tl27.screen === 'paused'); await page.waitForTimeout(300); const still = await pace(page, 2); check(`${name}: a paused match hardly draws`, still >= 0.5 && still <= 3, still); check(`${name}: and lets the screen sleep`, (await page.evaluate(() => window.awake.at(-1))) === false);
    check(`${name}: no errors`, errors.length === 0, errors.join('\n')); await close();
  }
  { // The choices, and what they say about this phone.
    const { page, errors, go, close } = await phone(S21); await go(STILL); await page.click('text=Settings'); const text = await said(page); check('Settings say what Auto is on this phone', /Auto is Medium at 60 on this phone/.test(text), text.replace(/\n/g, ' | '));
    const on = () => page.evaluate(() => [...document.querySelectorAll('[aria-checked=true]')].map(b => b.textContent).join()); check('Auto is the start', (await on()).startsWith('Auto,Auto,'), await on());
    await pick(page, 'Graphics', 'Low'); await page.evaluate(() => window.__tl27.advance(3)); check('Low is built at once', (await page.evaluate(() => window.__tl27.play.ground.quality)) === 'performance'); check('Low means 30 pictures a second', (await effort(page)).match === 30);
    await pick(page, 'Frames', '60'); check('unless 60 are asked for', (await effort(page)).match === 60); await go(STILL); await page.click('text=Settings'); check('both are kept', (await on()).startsWith('Low,60,'), await on()); check('no errors', errors.length === 0, errors.join('\n')); await close();
  }
}

async function heat() {
  { const { page, errors, go, close } = await phone(S24, { heat: { ...COOL, battery: 41.5 } }); await go(REAL); await startMatch(page); const hot = await effort(page); check('a hot phone gets 30 pictures a second and a softer one', hot.fps === 30 && hot.most === 0.8 && hot.scale <= 0.8, JSON.stringify(hot)); const drawn = await pace(page, 2); check('and really draws no more', drawn <= 31, drawn);
    await page.keyboard.press('Escape'); await page.waitForFunction(() => window.__tl27.screen === 'paused'); check('the pause says why', /phone is warm/.test(await said(page))); check('no errors', errors.length === 0, errors.join('\n')); await close(); }
  { const { page, errors, go, close } = await phone(S24); await go(REAL); await startMatch(page); const cool = await effort(page); check('a cool one is not held back', cool.fps === 60 && cool.most === 1, JSON.stringify(cool)); await page.evaluate(() => { window.heat = { ...window.heat, status: 2 }; }); await page.waitForFunction(() => window.__tl27.effort().fps === 30, null, { timeout: 12_000 }).then(() => check('Android says it gets hot: 30 within eleven seconds', true), () => check('Android says it gets hot: 30 within eleven seconds', false));
    await page.keyboard.press('Escape'); await page.waitForFunction(() => window.__tl27.screen === 'paused'); check('no errors', errors.length === 0, errors.join('\n')); await close(); }
  for (const [name, answer] of [['nothing', null], ['nonsense', '{'], ['an exception', undefined]]) { const { page, errors, go, close } = await phone(S24); await page.addInitScript(a => { window.tl27Phone = a === null ? undefined : { heat: () => { if (a === undefined) throw new Error('gone'); return a; }, awake: () => { throw new Error('gone'); } }; }, answer); await go(REAL); await startMatch(page); await page.waitForTimeout(500); const at = await effort(page); check(`an app that answers ${name}: the game plays on`, at.fps === 60 && at.most === 1 && errors.length === 0, errors.join('\n')); await close(); }
}

/** Everything that must not change when the graphics do. */
const facts = page => page.evaluate(() => { const { play } = window.__tl27, m = play.session.match, { picture } = play; return { digest: window.__tl27.digest(), score: m.state.score.join(), mud: picture.wear.amounts.reduce((a, b) => a + b, 0).toFixed(4), torn: picture.view.pitch.wear.data.reduce((a, b) => a + b, 0), replaying: picture.replaying }; });
/** Taking their places in another stadium is one moment, in which a little mud may come. */
const alike = (a, b) => Math.abs(a.mud - b.mud) < 0.05 && JSON.stringify({ ...a, mud: 0 }) === JSON.stringify({ ...b, mud: 0 });
async function pause() {
  const { page, errors, go, close } = await phone(S21, { kept: { format: 'fifteens' }, quick: false }); await looking(page); await go(STILL); await startMatch(page); await page.evaluate(() => window.__tl27.advance(1500));
  const before = await facts(page); check('there is mud to lose', Number(before.mud) > 0 && before.torn > 0, JSON.stringify(before)); await page.evaluate(() => window.__tl27.back()); await pick(page, 'Graphics', 'Low'); check('it says that this takes a moment', /Building the stadium/.test(await said(page)));
  await page.evaluate(() => window.__tl27.advance(4)); const after = await facts(page); check('Low in the pause: another stadium, the same match', (await page.evaluate(() => window.__tl27.play.ground.quality)) === 'performance' && alike(after, before), JSON.stringify(after));
  check('the note is gone and the pause still there', !/Building/.test(await said(page)) && (await page.evaluate(() => window.__tl27.screen)) === 'paused'); await page.locator('.ball').click(); await page.evaluate(() => window.__tl27.advance(120)); check('the match goes on', (await facts(page)).digest !== before.digest);
  // Pressed at once: Resume, Exit, and twice in a row.
  const paused = await page.evaluate(() => { window.__tl27.back(); return window.__tl27.screen; }); check('paused again', paused === 'paused'); await pick(page, 'Graphics', 'High'); await page.locator('.ball').click(); await page.evaluate(() => window.__tl27.advance(40)); check('Resume before it stands: the match goes on in it', (await page.evaluate(() => [window.__tl27.screen, window.__tl27.play.ground.quality, window.__tl27.play.begun].join())) === 'match,high,true');
  await page.evaluate(() => window.__tl27.back()); await pick(page, 'Graphics', 'Medium'); await pick(page, 'Graphics', 'High'); await page.evaluate(() => window.__tl27.advance(4)); check('there and back: nothing is built', !/Building/.test(await said(page)) && (await page.evaluate(() => window.__tl27.play.ground.quality)) === 'high');
  // The graphics are lost while another stadium is wanted.
  await pick(page, 'Graphics', 'Low'); await page.evaluate(() => { const c = document.querySelector('#view').getContext('webgl2').getExtension('WEBGL_lose_context'); c.loseContext(); }); await page.waitForFunction(() => window.__tl27.screen === 'message'); await page.evaluate(() => window.__tl27.back()); await page.evaluate(() => window.__tl27.advance(4)); check('graphics lost meanwhile: back in the pause, in the right stadium', (await page.evaluate(() => [window.__tl27.screen, window.__tl27.play.ground.quality].join())) === 'paused,performance' && !/Building/.test(await said(page)), await page.evaluate(() => [window.__tl27.screen, window.__tl27.play.ground.quality].join()));
  // A Resume that the lost graphics have swallowed is not made up for later.
  await pick(page, 'Graphics', 'Medium'); await page.locator('.ball').click(); await page.evaluate(() => document.querySelector('#view').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext()); await page.waitForFunction(() => window.__tl27.screen === 'message'); await page.evaluate(() => { window.__tl27.back(); window.__tl27.advance(4); }); await page.locator('.ball').click(); await page.evaluate(() => { window.__tl27.advance(4); window.__tl27.back(); }); await pick(page, 'Graphics', 'Low'); await page.evaluate(() => window.__tl27.advance(4));
  check('a Resume from before is forgotten', (await page.evaluate(() => [window.__tl27.screen, window.__tl27.play.ground.quality].join())) === 'paused,performance', await page.evaluate(() => window.__tl27.screen));
  // During the replay of a try.
  await page.evaluate(() => window.__tl27.back()); const seen = await page.evaluate(() => { const t = window.__tl27; for (let i = 0; i < 26_000 && !t.play.picture.replaying; i++) t.advance(1); for (let i = 0; i < 30; i++) t.advance(1); return t.play.picture.replaying; }); check('a replay is on', seen);
  const film = await facts(page); await page.evaluate(() => window.__tl27.back()); await pick(page, 'Graphics', 'Medium'); await page.evaluate(() => window.__tl27.advance(4)); const same = await facts(page); check('graphics changed in a replay: it is still on, of the same moment', alike(same, film), JSON.stringify([film, same])); await page.evaluate(() => window.__tl27.draw()); await page.screenshot({ path: join(out, 'phones-pause.png') });
  await page.locator('.ball').click(); const ended = await page.evaluate(() => { const t = window.__tl27; for (let i = 0; i < 3000 && t.play.picture.replaying; i++) t.advance(1); return !t.play.picture.replaying; }); check('and it ends as it should', ended);
  // Exit while another stadium is wanted.
  await page.evaluate(() => window.__tl27.back()); await pick(page, 'Graphics', 'Low'); await page.locator('button', { hasText: /^Exit$/ }).click(); await page.locator('button', { hasText: 'Lose this match?' }).click(); await page.evaluate(() => window.__tl27.advance(4)); check('Exit before it stands: the start screen, in the right stadium', (await page.evaluate(() => [window.__tl27.screen, window.__tl27.play.ground.quality, window.__tl27.play.begun].join())) === 'start,performance,false');
  check('no errors', errors.length === 0, errors.join('\n')); await close();
}

/** Makes every picture of this match take so long. */
const slow = (page, ms) => page.evaluate(ms => { const { play } = window.__tl27, { draw } = play; play.draw = function () { const from = performance.now(); while (performance.now() - from < ms); draw.call(this); }; }, ms);
const paused = async page => { await page.keyboard.press('Escape'); await page.waitForFunction(() => window.__tl27.screen === 'paused'); };
/** Presses a button that asks back when a match would be lost. */
const sure = async (page, name) => { await page.locator('button', { hasText: new RegExp(`^${name}$`) }).click(); const again = page.locator('button', { hasText: 'Lose this match?' }); if (await again.count()) await again.click(); };
/** A phone that is slow because it is warm, or because it saves the battery, is none the worse for it afterwards. */
async function warmth() {
  for (const [name, state] of [['warm', { status: 1, battery: 39 }], ['saving the battery', { saver: true }]]) {
    const { page, errors, go, close } = await phone(S21, { heat: { ...COOL, ...state } }); await go(REAL); await startMatch(page); await slow(page, 60); await page.waitForTimeout(32_000); let at = await effort(page);
    check(`slow while ${name}: 30, and nothing is held against the phone`, at.fps === 30 && at.fit.quality === 'balanced' && at.fit.fps === 60 && !/"fps":30/.test(await page.evaluate(() => localStorage['tl27.fit'] ?? '')), JSON.stringify(at));
    await page.evaluate(h => { sessionStorage.heat = JSON.stringify(h); }, COOL); await go(REAL); await startMatch(page); at = await effort(page); check(`cool again after ${name}: 60`, at.fps === 60 && at.level === 'balanced', JSON.stringify(at)); check('no errors', errors.length === 0, errors.join('\n')); await close();
  }
}
async function strain() {
  const { page, errors, go, close } = await phone(S24); await go(REAL); await startMatch(page); await slow(page, 60); await page.waitForFunction(() => window.__tl27.effort().fps === 30, null, { timeout: 45_000 }).catch(() => {}); let at = await effort(page); check('a phone that cannot do 60 gets 30', at.fps === 30 && at.fit.quality === 'high', JSON.stringify(at));
  await page.waitForFunction(() => window.__tl27.effort().fit.quality === 'balanced', null, { timeout: 45_000 }).catch(() => {}); at = await effort(page); check('nor 30: the next lower level is wanted, but not in the middle of a match', at.fit.quality === 'balanced' && at.level === 'high' && (await page.evaluate(() => window.__tl27.screen)) === 'match', JSON.stringify(at));
  await page.locator('.eye').click(); await page.waitForTimeout(600); at = await effort(page); check('the drone button changes the view and nothing else', at.level === 'high' && !/Building/.test(await page.evaluate(() => document.body.innerText)), JSON.stringify(at));
  await paused(page); await page.locator('.choice', { hasText: 'Sound' }).getByText('Off', { exact: true }).first().click(); await page.waitForTimeout(600); check('nor does the sound in the pause', (await effort(page)).level === 'high');
  await sure(page, 'Restart'); await page.waitForFunction(() => window.__tl27.screen === 'match' && window.__tl27.effort().level === 'balanced', null, { timeout: 60_000 }).then(() => check('Restart begins with the lower level', true), () => check('Restart begins with the lower level', false));
  await slow(page, 60); await page.waitForFunction(() => window.__tl27.effort().fit.quality === 'performance', null, { timeout: 45_000 }).catch(() => {}); await paused(page); await sure(page, 'Exit'); await page.waitForFunction(() => window.__tl27.screen === 'start' && window.__tl27.effort().level === 'performance', null, { timeout: 60_000 }).then(() => check('back at the start the next one is built', true), () => check('back at the start the next one is built', false));
  await go(STILL); at = await effort(page); check('the phone is remembered', at.level === 'performance' && at.fit.fps === 30, JSON.stringify(at)); await page.click('text=Settings'); await pick(page, 'Graphics', 'Medium'); await pick(page, 'Graphics', 'Auto'); await page.evaluate(() => window.__tl27.advance(4)); at = await effort(page); check('Auto chosen again tries it all once more', at.level === 'high' && at.fit.fps === 60, JSON.stringify(at));
  check('no errors', errors.length === 0, errors.join('\n')); await close();
}

/** The first tackle came with a freeze, because the phone translated the physics only then. */
async function stall() {
  const { page, errors, go, close } = await phone(S24); await go(STILL); await startMatch(page);
  const took = await page.evaluate(() => { const t = window.__tl27, { falls } = t.play.picture.animator, { world } = falls, { step } = world, all = []; world.step = function (...a) { const from = performance.now(); step.apply(this, a); if (falls.busy) all.push(performance.now() - from); }; for (let i = 0; i < 6000 && all.length < 60; i++) t.advance(1); return all; });
  check('the first tackle comes without a freeze', took.length >= 60 && Math.max(...took.slice(0, 10)) < 30, `first steps ${took.slice(0, 5).map(t => t.toFixed(1)).join(', ')} ms`); check('no errors', errors.length === 0, errors.join('\n')); await close();
}

// Galaxy A0x, a Fold closed and open, a tablet, an Ultra, and the smallest there is.
const SIZES = [[740, 360], [882, 344], [829, 690], [1280, 800], [915, 412], [640, 296]];
/** What cannot be pressed where it is seen: too small, outside, or under something else. What scrolls is scrolled to first. */
const lost = page => page.evaluate(() => {
  const seen = e => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden' && !e.disabled, all = [...document.querySelectorAll('button')].filter(seen), bad = [], name = b => b.textContent.trim().slice(0, 24) || b.className || b.getAttribute('aria-label');
  for (const b of all) {
    b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); const r = b.getBoundingClientRect(); if (r.width < 43.5 || r.height < 43.5) bad.push(`${name(b)} is ${Math.round(r.width)} × ${Math.round(r.height)}`);
    if (r.left < -0.5 || r.top < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5) { bad.push(`${name(b)} is outside`); continue; }
    for (const [x, y] of [[0.5, 0.5], [0.2, 0.5], [0.8, 0.5], [0.5, 0.2], [0.5, 0.8]]) { const hit = document.elementFromPoint(r.left + r.width * x, r.top + r.height * y); if (!hit || !b.contains(hit)) { bad.push(`${name(b)} is under ${hit ? hit.className || hit.tagName : 'nothing'}`); break; } }
  }
  for (const e of document.querySelectorAll('.ui *')) if (getComputedStyle(e).overflowX !== 'visible' && e.querySelector('button') && e.scrollWidth > e.clientWidth + 1) bad.push(`${e.className} is ${e.scrollWidth - e.clientWidth} px too wide`);
  return { bad, count: all.length };
});
/** On a high screen the player with the ball can run behind a button for a skip pass. Their name then lies under it, which costs nobody a press. */
async function screens() {
  // Four at a time, because the computer has no more.
  const wanted = SIZES.flatMap(size => ['sevens', 'fifteens'].map(format => [size, format])); await Promise.all([0, 1, 2, 3].map(async () => {
    for (let job = wanted.shift(); job; job = wanted.shift()) {
      const [[width, height], format] = job, { page, errors, go, close } = await phone(A15, { size: { width, height, phone: width }, kept: { format } }), found = [], name = `${width} × ${height}, ${format}`; await looking(page); await go(STILL);
      const see = async screen => { const { bad, count } = await lost(page); if (count < 2) found.push(`${screen}: only ${count} buttons`); found.push(...bad.map(b => `${screen}: ${b}`)); };
      await see('start'); await page.click('text=Settings'); await see('settings'); await page.click('.ball'); await page.click('.ball'); if ((await page.evaluate(() => window.__tl27.screen)) !== 'lineup') found.push('no team sheet'); await see('team sheet'); await page.click('.ball'); await page.evaluate(() => window.__tl27.advance(2));
      const over = await page.evaluate(() => { const all = new Set(); let looks = 0; for (let i = 0; i < 400; i++) { window.__tl27.advance(12); if (window.__tl27.screen !== 'match') break; looks++; for (const o of window.look().overlaps) all.add(o); } return { all: [...all], looks }; }); const real = over.all.filter(o => !/^plate on skip/.test(o)); if (over.looks < 200) found.push(`only ${over.looks} looks at the match`); found.push(...real.map(o => `match: ${o}`));
      await page.evaluate(() => window.__tl27.back()); await see('pause'); await page.click('text=Reserves'); await see('reserves'); check(`${name}: all of it can be seen and pressed`, found.length === 0, found.join('; ')); check(`${name}: no errors`, errors.length === 0, errors.join('\n')); await close();
    }
  }));
}

/** How much fine detail there is in the middle of a picture. */
async function detail(png) {
  const { data, info: { width: w, height: h } } = await require('sharp')(png).extract({ left: 700, top: 380, width: 1000, height: 500 }).greyscale().raw().toBuffer({ resolveWithObject: true }); let sum = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; sum += Math.abs(4 * data[i] - data[i - 1] - data[i + 1] - data[i - w] - data[i + w]); }
  return sum / (w * h);
}
/** The same moment as a phone of 2340 x 1080 shows it. Low has fewer pixels, but must not be a blur. */
async function sharp() {
  const [high, medium, low, slow] = await Promise.all([['high', 1], ['balanced', 1], ['performance', 1], ['balanced', 0]].map(async ([quality, scale]) => {
    const { page, errors, go, close } = await open({ width: 892, height: 412, phone: 2340 }); page.setDefaultTimeout(110_000);
    await page.addInitScript(q => { localStorage.tl27 = JSON.stringify({ format: 'fifteens', minutes: 5, minutesXV: 5, since: 2, quality: q, weather: 'clear' }); }, quality);
    await go('?still=1&auto=1&seed=3'); await startMatch(page); await page.evaluate(least => { const t = window.__tl27; if (least) t.play.ground.view.setScale(0.7); t.advance(700); t.draw(); }, !scale);
    const png = await page.screenshot({ path: join(out, `sharp-${quality}${scale ? '' : '-slow'}.png`) }); check(`no errors on ${quality}`, errors.length === 0, errors.join('\n')); await close(); return detail(png);
  }));
  check('Low shows three quarters of the detail of High', low > high * 0.75, `${low.toFixed(2)} of ${high.toFixed(2)}`); check('Medium nearly all of it', medium > high * 0.9, medium.toFixed(2)); check('a slow phone on Medium no less than Low', slow > high * 0.7, slow.toFixed(2)); check('none is sharpened until it looks harsh', Math.max(low, medium, slow) < high * 1.1);
}

(async () => {
  for (const [name, run] of Object.entries({ start, heat, stall, pause, warmth, strain, screens, sharp })) if (wants(name)) await run();
  finish();
})().catch(e => { console.error(e); process.exit(1); });
