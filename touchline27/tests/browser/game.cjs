// The game as somebody plays it: start screen, match, pause, full time, and what may come between. Usage: node tests/browser/game.cjs
const { existsSync, readFileSync } = require('node:fs');
const { join } = require('node:path');
const { open, check, finish, out } = require('./helpers.cjs');

const PHASES = ['restart', 'open', 'tackle', 'ruck', 'lineout', 'scrum', 'try', 'conversion', 'halfTime', 'fullTime'];

const back = page => page.evaluate(() => window.__tl27.back()), screenOf = page => page.evaluate(() => window.__tl27.screen), digest = page => page.evaluate(() => window.__tl27.digest());
const settled = page => page.evaluate(() => { while (!window.__tl27.settled()) window.__tl27.advance(1); });
const setupOf = page => page.evaluate(() => { const { setup } = window.__tl27.play.session.match, { weather, quality } = window.__tl27.play.ground, { nation, minutes, difficulty, userKicks } = setup; return { nation, minutes, difficulty, userKicks, weather, quality }; });
/** Moves the match on until this is true. */
const until = (page, wanted, most = 40000) => page.evaluate(({ wanted, most }) => { const { advance } = window.__tl27, is = new Function('m', 's', `return ${wanted}`); for (let i = 0; i < most; i++) { const m = window.__tl27.play.session.match; if (is(m, m.state)) return true; advance(1); } return false; }, { wanted, most });
/** Picks a country for the user's side. */
const playAs = async (page, name) => { await page.click('.versus .us'); await page.locator('.teams button', { hasText: name }).click(); };
const canHide = page => page.addInitScript(() => {
  window.hiddenNow = false; Object.defineProperty(document, 'hidden', { get: () => window.hiddenNow });
  window.setHidden = v => { window.hiddenNow = v; document.dispatchEvent(new Event('visibilitychange')); };
});
/** How many things there are in the stadium. One match after another must not leave any behind. */
const things = page => page.evaluate(() => { let n = 0; window.__tl27.play.ground.view.scene.traverse(() => { n++; }); return n; });
const SIZE = { width: 891, height: 411, phone: 1782 };

async function screens() {
  const { page, errors, go, close } = await open({ ...SIZE, before: canHide }); await go('?still=1&auto=1&seed=3&pixels=60000');
  // --- Start screen
  check('it opens on the start screen', (await screenOf(page)) === 'start'); check('Back closes the app there', (await back(page)) === false && (await screenOf(page)) === 'start');
  for (const format of ['Fifteens', 'Sevens']) {
    await page.locator('.options button', { hasText: new RegExp(`^${format}$`) }).click();
    const small = await page.evaluate(() => [...document.querySelectorAll('.ui button')].filter(b => { const r = b.getBoundingClientRect(), m = b.closest('.menu')?.getBoundingClientRect() ?? { left: 0, top: 0, right: innerWidth, bottom: innerHeight }; return r.width < 48 || r.height < 48 || r.left < Math.max(0, m.left) || r.top < Math.max(0, m.top) || r.right > Math.min(innerWidth, m.right) + 0.5 || r.bottom > Math.min(innerHeight, m.bottom) + 0.5; }).map(b => b.textContent));
    check(`${format}: every button is big enough for a thumb, on the board and on the screen`, small.length === 0, small.join());
    const lengths = await page.locator('.choice', { hasText: 'Minutes' }).locator('button').allTextContents(); check(`${format} has its own lengths`, lengths.join() === (format === 'Sevens' ? '1,2,3,5,14' : '1,2,3,5,10,20,40,80'), lengths.join());
  }
  const alone = await things(page); for (const label of ['3', 'Easy']) await page.locator('.options button', { hasText: new RegExp(`^${label}$`) }).click(); for (const name of ['New Zealand', 'South Africa']) await playAs(page, name); check('choosing leaves nothing behind in the stadium', (await things(page)) === alone, `${alone}, then ${await things(page)}`);
  await playAs(page, 'New Zealand'); for (const label of ['5', 'Hard', 'They', 'Rain']) await page.locator('.options button', { hasText: new RegExp(`^${label}$`) }).click();
  await page.click('text=Settings'); await page.click('text=Performance'); await page.locator('.choice', { hasText: 'Sound' }).getByText('Off').click(); await page.click('text=Done');
  const WANTED = { nation: 'NZL', minutes: 5, difficulty: 'hard', userKicks: false, weather: 'rain', quality: 'performance' }, same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  await go('?still=1&auto=1&seed=3&pixels=60000'); const kept = await page.evaluate(() => [...document.querySelectorAll('.versus button, [aria-checked=true]')].map(b => b.textContent).join()); check('choices survive a reload', kept === 'YouNew Zealand,TheySouth Africa,Sevens,5,Hard,They,Rain', kept);
  await page.click('text=Settings'); check('settings too', (await page.evaluate(() => [...document.querySelectorAll('[aria-checked=true]')].map(b => b.textContent).join())) === 'Performance,Off,On'); check('Back leaves the settings', (await back(page)) && (await screenOf(page)) === 'start');
  await page.click('text=Credits'); await page.waitForFunction(() => /NSF EIA-0196217/.test(document.querySelector('.text')?.textContent), null, { timeout: 5000 }); const credits = await page.textContent('.text');
  check('credits carry the licences that must travel with the app', ['three.js authors', 'Permission is hereby granted', 'The Barlow Project Authors', 'SIL OPEN FONT LICENSE', 'Ian Mason, Sebastian Starke and Taku Komura', 'https://doi.org/10.1145/3522618', 'CC BY 4.0', 'cut into loops and retargeted', 'Dimforge', 'Apache License', 'TERMS AND CONDITIONS FOR USE, REPRODUCTION, AND DISTRIBUTION', 'flag-icons'].every(t => credits.toLowerCase().includes(t.toLowerCase()))); check('Credits open, and Back leaves them', (await back(page)) && (await screenOf(page)) === 'start');
  // Pressed while the stadium for another weather is still to be built, it begins as soon as that stands.
  await page.locator('.options button', { hasText: /^Clear$/ }).click(); await page.click('.ball'); await settled(page);
  const played = await setupOf(page); check('the match starts with exactly those choices', (await screenOf(page)) === 'match' && same(played, { ...WANTED, weather: 'clear' }), JSON.stringify(played));

  // --- Pause
  await until(page, 's.time > 4');
  for (const [name, press] of [['the pause icon', () => page.click('.pause')], ['Esc', () => page.keyboard.press('Escape')], ['Back', () => back(page)]]) { await press(); check(`${name} pauses`, (await screenOf(page)) === 'paused'); const was = await digest(page); await page.evaluate(() => window.__tl27.advance(60)); check('and nothing moves', (await digest(page)) === was); await back(page); check('Back again resumes', (await screenOf(page)) === 'match'); }
  const away = await page.evaluate(() => { const t = window.__tl27, was = t.digest(); window.setHidden(true); const now = t.screen; t.advance(120); window.setHidden(false); t.advance(120); return { was, now, later: t.digest(), screen: t.screen }; });
  check('hiding the page pauses on the spot, and showing it waits for Resume', away.now === 'paused' && away.screen === 'paused' && away.later === away.was, JSON.stringify(away)); await page.click('.ball'); check('Resume goes on', (await screenOf(page)) === 'match'); await page.evaluate(() => window.__tl27.advance(5)); check('with the same match', (await digest(page)) !== away.was);
  await page.evaluate(() => dispatchEvent(new Event('blur'))); check('so does a call that covers the game', (await screenOf(page)) === 'paused'); await back(page);
  await page.click('.pause'); await page.locator('.choice', { hasText: 'Vibration' }).getByText('Off').click(); check('sound and vibration change in the pause too', (await page.evaluate(() => JSON.parse(localStorage.tl27).vibration)) === false && (await screenOf(page)) === 'paused');
  const before = await things(page); await page.click('text=Restart'); check('Restart asks first', (await screenOf(page)) === 'paused' && (await page.locator('[data-asks]').textContent()) === 'Lose this match?'); await page.click('[data-asks]');
  const fresh = await page.evaluate(() => ({ screen: window.__tl27.screen, time: window.__tl27.play.session.match.state.time })); check('and starts the match again', fresh.screen === 'match' && fresh.time === 0 && same(await setupOf(page), played), JSON.stringify(fresh));
  check('without anything of the last one', (await things(page)) === before, `${before}, then ${await things(page)}`);
  await until(page, 's.time > 2'); await page.click('.pause'); await page.click('text=Exit'); await page.click('[data-asks]'); check('Exit goes to the start screen', (await screenOf(page)) === 'start'); check('and the next match waits behind it', await page.evaluate(() => { const t = window.__tl27; t.advance(30); return t.play.session.match.state.time === 0 && !t.play.begun; }));

  // --- A conversion in the background, and full time
  await page.evaluate(() => { localStorage.tl27 = JSON.stringify({ minutes: 1, quality: 'performance' }); }); let found = false;
  for (let seed = 1; seed < 9 && !found; seed++) { await go(`?still=1&auto=1&seed=${seed}&pixels=60000`); await page.click('.ball'); await until(page, "(s.meter && s.shot?.team === 0 && s.phaseTime > 1) || s.phase === 'fullTime'"); found = await page.evaluate(() => !!window.__tl27.play.session.match.state.meter); }
  if (found) { const kick = await page.evaluate(() => { const t = window.__tl27, m = () => t.play.session.match.state.meter.secondsLeft, was = m(); window.setHidden(true); t.advance(600); window.setHidden(false); t.advance(600); return { was, now: m() }; }); check('a kick at goal keeps its seconds while the page is hidden', kick.was === kick.now, JSON.stringify(kick)); await page.click('.ball'); }
  else check('there was a kick at goal to hide', false);
  await until(page, "window.__tl27.screen === 'fullTime'"); const end = await page.evaluate(() => { const { state } = window.__tl27.play.session.match; return { stats: state.stats, score: state.score.join(), shown: Object.fromEntries([...document.querySelectorAll('.stat')].map(r => [r.dataset.stat, [...r.querySelectorAll('b')].map(b => Number(b.textContent))])), says: [...document.querySelectorAll('.result strong')].map(e => e.textContent).join(), title: document.querySelector('.name').textContent }; });
  check('full time shows the score and what both sides did', end.score === end.says && Object.keys(end.shown).length === 7 && Object.entries(end.shown).every(([k, v]) => v.join() === end.stats[k].join()) && /won$|draw$/.test(end.title), JSON.stringify(end)); await page.evaluate(() => window.__tl27.draw()); await page.screenshot({ path: join(out, 'game-fulltime.png') });
  await page.click('text=Play again'); check('Play again plays again', (await screenOf(page)) === 'match' && (await page.evaluate(() => window.__tl27.play.session.match.state.time)) === 0); await until(page, "window.__tl27.screen === 'fullTime'"); await page.click('text=Home'); check('Home goes home', (await screenOf(page)) === 'start');

  // --- The graphics are lost
  for (const at of ['start', 'match', 'paused']) {
    if (at === 'match') { await page.click('.ball'); await until(page, 's.time > 6'); } if (at === 'paused') { await until(page, 's.time > 9'); await back(page); } const was = await digest(page);
    await page.evaluate(() => { document.querySelector('#view').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext(); }); await page.waitForFunction(() => window.__tl27.screen === 'message');
    check(`graphics lost (${at}): it says so`, (await page.textContent('.ui')) === 'The graphics were reset. Tap to continue.'); const how = at === 'match' ? 'Back' : 'a tap'; if (at === 'match') check('Back does not close the app then', await back(page)); if ((await screenOf(page)) === 'message') await page.click('.big'); check(`and ${how} goes on with the same match`, (await screenOf(page)) === at && (await digest(page)) === was, await screenOf(page));
    const drawn = await page.evaluate(async () => { const t = window.__tl27; t.advance(30); t.draw(); const c = document.querySelector('#view'), k = document.createElement('canvas'); k.width = 64; k.height = 32; const g = k.getContext('2d'); g.drawImage(c, 0, 0, 64, 32); const d = g.getImageData(0, 0, 64, 32).data, seen = new Set(); for (let i = 0; i < d.length; i += 4) seen.add(`${d[i] >> 4},${d[i + 1] >> 4},${d[i + 2] >> 4}`); return { colours: seen.size, error: c.getContext('webgl2').getError() }; });
    check('with a picture again', drawn.colours > 20 && drawn.error === 0, JSON.stringify(drawn));
  }
  const lines = errors.filter(e => !/context lost|CONTEXT_LOST/i.test(e)); check('no errors in the page', lines.length === 0, lines.join('\n')); await close();
}

/** Real time, with nobody helping. */
async function byItself() {
  const { page, errors, go, close } = await open({ width: 640, height: 296 }); await page.addInitScript(() => { localStorage.tl27 = JSON.stringify({ minutes: 1, quality: 'performance' }); }); await go('?auto=1&pixels=20000&closed=crash');
  check('the start screen says that Android closed the page', /crashed/.test(await page.textContent('.warning'))); await page.click('.ball'); await page.waitForFunction(() => window.__tl27.play.session.match.state.time > 1.5, null, { timeout: 60_000 }); check('the match runs by itself', true);
  await page.keyboard.press('Escape'); await page.click('text=Exit'); await page.click('[data-asks]'); await page.click('text=Settings'); await page.click('text=Phone test'); await page.waitForFunction(() => /Run test/.test(document.querySelector('.panel .main')?.textContent ?? '') && window.__tl27.ready, null, { timeout: 60_000 });
  check('the phone test opens from the settings', true); await page.click('text=Back to the game'); await page.waitForFunction(() => window.__tl27?.screen === 'start', null, { timeout: 60_000 }); check('and leads back to the game', true); check('no errors in the page', errors.length === 0, errors.join('\n')); await close();
}

/** A match of Fifteens and then one of Sevens, in the same stadium and without a reload. */
async function bothFormats() {
  const { page, errors, go, close } = await open(SIZE); await go('?still=1&auto=1&seed=6&pixels=60000'); await page.evaluate(() => { localStorage.tl27 = JSON.stringify({ minutes: 1, quality: 'performance' }); }); await go('?still=1&auto=1&seed=6&pixels=60000');
  const pick = label => page.locator('.options button', { hasText: new RegExp(`^${label}$`) }).click(), stands = () => page.evaluate(() => { window.stadium0 ??= window.__tl27.play.ground.view; return window.stadium0 === window.__tl27.play.ground.view; });
  const format = () => page.evaluate(() => { const m = window.__tl27.play.session.match; window.__tl27.draw(); return `${m.setup.format} ${m.setup.minutes} ${m.state.players.length} ${window.__tl27.play.picture.director.agents.length}`; }), alone = await things(page); await stands();
  await pick('Fifteens'); check('10 minutes are the usual length of Fifteens', (await format()) === 'fifteens 10 30 30', await format()); await pick('1'); check('the match behind the menu is one of Fifteens', (await format()) === 'fifteens 1 30 30', await format());
  await page.click('.ball'); check('a match of Fifteens is played to the end', await until(page, "window.__tl27.screen === 'fullTime'")); const rows = await page.evaluate(() => [...document.querySelectorAll('.stat')].map(r => [r.dataset.stat, r.getBoundingClientRect().bottom <= innerHeight]));
  check('and its table has all nine lines, on the screen', rows.length === 9 && rows.every(([, on]) => on), JSON.stringify(rows)); await page.screenshot({ path: join(out, 'game-fulltime-fifteens.png') });
  await page.click('text=Home'); check('the choice is still there', (await page.evaluate(() => [...document.querySelectorAll('[aria-checked=true]')].map(b => b.textContent).join())) === 'Fifteens,South Africa,1,Medium,You,Night'); await pick('Sevens'); check('back to Sevens, with its own length', (await format()) === 'sevens 1 14 14', await format());
  await page.click('.ball'); check('and a match of Sevens is played to the end', await until(page, "window.__tl27.screen === 'fullTime'")); check('in the same stadium', await stands()); await page.click('text=Home'); check('with nothing left behind', (await things(page)) === alone, `${alone}, then ${await things(page)}`);
  check('no errors in the page', errors.length === 0, errors.join('\n')); await close();
}

/** What the display says, next to what the rules say. `look` runs in the page. */
const looking = page => page.addInitScript(() => {
  window.look = () => {
    const { play } = window.__tl27, m = play.session.match, s = m.state, { picture } = play, { camera } = picture.view, $ = q => document.querySelector(`.hud ${q}`), all = q => [...document.querySelectorAll(q)];
    const seen = e => !!e && !e.hidden && e.getClientRects().length > 0 && getComputedStyle(e).display !== 'none', box = e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; };
    const over = (a, b) => Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > 0.5 && Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > 0.5;
    const parts = all('.hud > *:not(.thumb)').flatMap(e => (e.classList.contains('plate') ? [...e.children] : [e])).filter(seen), buttons = all('.buttons > *').filter(seen);
    const overlaps = []; for (const p of parts) { for (const b of buttons) if (over(box(p), box(b))) overlaps.push(`${p.className || p.parentElement.className} on ${b.className}`); const [l, t, r, d] = box(p); if (!p.closest('.plate') && (l < 0 || t < 0 || r > innerWidth || d > innerHeight)) overlaps.push(`${p.className} off the screen`); }
    for (const p of parts) for (const q of parts) if (p !== q && !p.closest('.plate') && !q.closest('.plate') && over(box(p), box(q))) overlaps.push(`${p.className} on ${q.className}`);
    const { x, z } = picture.director.agents[s.selected], at = camera.position.clone().set(x, 2.05, z).project(camera), plate = $('.plate span'), pb = seen(plate) ? box(plate) : null, { shirt, name } = m.squads[0][s.selected];
    const { players } = picture.view, { animator } = picture, coarse = [...animator.detail].some((d, i) => d > players.shown[i] || (players.fade[i] < 0.25 && d > players.from[i]));
    return {
      phase: s.phase, flags: all('.flag').map(f => f.complete && f.naturalWidth > 0), codes: all('.score b').map(e => e.textContent).join(), score: all('.score strong').map(e => e.textContent).join(), real: s.score.join(), clock: $('time').textContent, status: $('.now').textContent,
      marks: picture.markers.shown.slice(), holder: s.ball.holder, landing: !!s.landing, power: s.power, bar: seen($('.power')), meter: s.meter && { ...s.meter }, aims: !!s.meter && s.shot?.team === 0 && !s.kick, meterShown: seen($('.meter')), green: seen($('.meter')) ? $('.green').getBoundingClientRect().width / $('.track').clientWidth : 0,
      plate: pb && { text: plate.textContent, want: `${shirt} ${name}`, dx: (pb[0] + pb[2]) / 2 - (at.x + 1) / 2 * innerWidth, dy: pb[3] - (1 - at.y) / 2 * innerHeight }, overlaps, coarse,
    };
  };
});

async function display() {
  const { page, errors, go, close } = await open(SIZE); await looking(page);
  await page.addInitScript(() => { localStorage.tl27 = JSON.stringify({ minutes: 2, quality: 'high', userKicks: !location.search.includes('receive') }); });
  // A match with line-outs, and with tries and conversions by the user's side. Scrums are too rare to wait for.
  await go('?still=1&auto=1&seed=7'); await page.click('.ball');
  await page.waitForFunction(() => [...document.querySelectorAll('.flag')].every(f => f.complete));
  const sheets = existsSync(join(__dirname, '../../names.local.json')) ? JSON.parse(readFileSync(join(__dirname, '../../names.local.json'), 'utf8')) : null;
  if (sheets) { const squads = await page.evaluate(() => window.__tl27.play.session.match.squads.map(s => s.map(({ shirt, name }) => [shirt, name]))); check('the names are those of the team sheets', ['RSA', 'NZL'].every((code, i) => squads[i].length === 7 && squads[i].every(([shirt, name]) => sheets[code][shirt - 1] === name)), JSON.stringify(squads)); }
  // One look every quarter of a second, all through the match.
  const looks = await page.evaluate(() => { const list = [], { play, advance } = window.__tl27, s = play.session.match.state; let after = 0; while (after < 3 && list.length < 4000) { advance(15); list.push(window.look()); if (s.phase === 'fullTime') after += 0.25; } return list; });
  const all = (name, pass, from = looks) => { const bad = from.filter(l => !pass(l)); check(`${name} (${from.length} looks)`, from.length > 0 && bad.length === 0, bad.length ? `${bad.length} wrong, first ${JSON.stringify(bad[0])}` : ''); };
  check('the match goes through the phases', PHASES.filter(p => looks.some(l => l.phase === p)).length >= 8, PHASES.filter(p => !looks.some(l => l.phase === p)).map(p => `no ${p}`).join());
  for (const phase of PHASES) { const from = looks.filter(l => l.phase === phase); if (from.length) all(`scoreboard in ${phase}`, l => l.flags.length === 2 && l.flags.every(Boolean) && l.codes === 'RSA,NZL' && l.score === l.real && /^\d:[0-5]\d$/.test(l.clock) && l.status.length > 0, from); }
  const inPlay = looks.filter(l => l.phase === 'open'), theirs = inPlay.filter(l => l.holder >= 7);
  all('a lime ring under the player under the thumb', l => l.marks.includes('you'), inPlay);
  all('an orange ring under an opponent with the ball', l => l.marks.includes('carrier'), theirs);
  all('and none when nobody of theirs has it', l => !l.marks.includes('carrier'), looks.filter(l => l.holder < 7));
  all('the ring where the ball comes down', l => l.marks.includes('landing') === l.landing);
  all('the guide of a kick only for somebody who may kick', l => !l.marks.includes('guide') || l.phase === 'restart' || l.phase === 'open' || l.phase === 'tap');
  const named = looks.filter(l => l.plate); all('the name is that of the player under the thumb', l => l.plate.text === l.plate.want && /^\d+ (Mc)?[A-Z' -]+$/.test(l.plate.text), named);
  all('and stands over their head', l => Math.abs(l.plate.dx) < 2 && l.plate.dy < 0 && l.plate.dy > -14, named);
  all('the meter only for the own kick at goal', l => l.meterShown === l.aims); all('its green part is as wide as the goal', l => Math.abs(l.green - Math.min(1, 2.72 / l.meter.spread)) < 0.01, looks.filter(l => l.meterShown));
  all('no power without a kick', l => l.bar === l.power > 0); all('nothing on the buttons, on each other or off the screen', l => l.overlaps.length === 0); all('nobody is drawn with bones that were not moved', l => !l.coarse);

  // No match is sure to have a scrum. So somebody takes the ball back over their own dead-ball line, once on each side.
  for (const team of [0, 1]) {
    await go('?still=1&auto=1&seed=7'); await page.click('.ball');
    const seen = await page.evaluate(team => {
      const seenSign = () => { const e = document.querySelector('.hud .call'); return e && !e.hidden ? e.textContent : ''; }, { play, advance } = window.__tl27, s = play.session.match.state, list = [], theirs = () => s.phase === 'open' && s.ball.state === 'held' && s.players[s.ball.holder].team !== team;
      for (let n = 0; n < 7200 && !theirs(); n++) advance(1); if (!theirs()) return list;
      const p = s.players[s.ball.holder]; p.x = s.ball.x = 6; p.z = s.ball.z = team === 0 ? -57.5 : 57.5;
      for (let n = 0; n < 60 && (n < 8 || s.phase === 'scrum'); n++) { advance(15); if (s.setPiece?.kind === 'scrum') list.push({ ...window.look(), sign: seenSign(), bound: s.setPiece.who.length, held: s.setPiece.who.every(i => s.players[i].mode === 'bound') }); } return list;
    }, team), side = ['South Africa', 'New Zealand'][team];
    all(`scoreboard in a scrum for ${side}`, l => l.status.includes('Scrum') && l.score === l.real, seen); all('six players hold on to each other', l => l.bound === 6 && l.held, seen);
    all('nothing on the buttons, on each other or off the screen', l => l.overlaps.length === 0, seen); all('nobody is drawn with bones that were not moved', l => !l.coarse, seen); check('a sign says whose scrum it is', seen.some(l => l.sign === `Scrum${['RSA', 'NZL'][team]}`), seen.map(l => l.sign).join('|'));
  }
  // A real key makes a real kick.
  await go('?still=1&seed=2&receive=1'); await page.click('.ball');
  const ready = await page.evaluate(() => { const { play, advance } = window.__tl27, m = play.session.match; for (let n = 0; n < 7200; n++) { if (m.state.phase === 'open' && m.state.ball.holder >= 0 && m.buttons().main?.id === 'kick' && m.buttons().main.enabled) return true; advance(1); } return false; });
  check('the user gets the ball', ready); await page.keyboard.down('Space'); const kick = await page.evaluate(() => { window.__tl27.advance(24); window.__tl27.draw(); return window.look(); });
  check('held, the kick shows its power and its way', kick.bar && kick.power > 0.1 && kick.marks.includes('guide'), JSON.stringify({ power: kick.power, bar: kick.bar, marks: kick.marks, phase: kick.phase }));
  await page.screenshot({ path: join(out, 'game-kick.png') }); await page.keyboard.up('Space');
  const away = await page.evaluate(() => { window.__tl27.advance(40); return window.look(); }); check('let go, it flies', !away.bar && away.holder < 0, JSON.stringify({ bar: away.bar, holder: away.holder, phase: away.phase }));
  check('no errors in the page', errors.length === 0, errors.join('\n')); await close();
}
/** The same for the full game: every phase of it, and the pointers of its set pieces and drop goals. */
async function displayFifteens() {
  const { page, errors, go, close } = await open(SIZE); await looking(page); await page.addInitScript(() => { localStorage.tl27 = JSON.stringify({ format: 'fifteens', minutesXV: 5, quality: 'performance' }); });
  const looks = []; for (const seed of [4, 12]) { await go(`?still=1&auto=1&seed=${seed}&pixels=60000`); await page.click('.ball'); await page.waitForFunction(() => [...document.querySelectorAll('.flag')].every(f => f.complete));
    looks.push(...await page.evaluate(() => { const list = [], { play, advance } = window.__tl27, s = play.session.match.state; let after = 0; while (after < 2 && list.length < 4000) { advance(15); list.push({ ...window.look(), contest: !!s.setPiece?.contest && !s.setPiece.contest.decided && !s.next, aiming: !!s.aiming && s.players[s.aiming.player].team === 0, call: play.hud.call }); if (s.phase === 'fullTime') after += 0.25; } return list; })); }
  const all = (name, pass, from = looks) => { const bad = from.filter(l => !pass(l)); check(`${name} (${from.length} looks)`, from.length > 0 && bad.length === 0, bad.length ? `${bad.length} wrong, first ${JSON.stringify(bad[0])}` : ''); };
  const missing = [...PHASES, 'penalty', 'shot'].filter(p => p !== 'try' && p !== 'conversion' && !looks.some(l => l.phase === p)); check('the full game goes through its phases', missing.length === 0, missing.join());
  all('the scoreboard says what the rules say', l => l.score === l.real && l.status.length > 0 && !l.status.includes('undefined')); all('nothing on the buttons, on each other or off the screen', l => l.overlaps.length === 0);
  all('the pointer is there for whatever the user has to time, and for nothing else', l => l.meterShown === (l.contest || l.aims || l.aiming)); all('a contest has its pointer and no name over the crowd', l => l.meterShown && !l.plate, looks.filter(l => l.contest)); all('nobody is drawn with bones that were not moved', l => !l.coarse);
  const calls = [...new Set(looks.map(l => l.call.split('|')[0]).filter(Boolean))]; check('penalties, set pieces and what was dropped are called out', ['Penalty', 'Lineout', 'Scrum'].every(c => calls.includes(c)), calls.join());
  check('no errors in the page', errors.length === 0, errors.join('\n')); await close();
}
(async () => { await Promise.all([screens(), bothFormats()]); await byItself(); await Promise.all([display(), displayFifteens()]); finish(); })().catch(e => { console.error(e); process.exit(1); });
