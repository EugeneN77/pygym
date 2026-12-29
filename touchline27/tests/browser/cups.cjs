// Choosing countries, and tournaments from the first match to the last. Usage: node tests/browser/cups.cjs [folder] [teams|league|knockout]
const { open, check, finish, startMatch } = require('./helpers.cjs');

const only = ['teams', 'league', 'knockout'].find(p => process.argv.includes(p));
const SIZES = { phone: { width: 891, height: 411, phone: 1782 }, small: { width: 740, height: 360, phone: 1110 } };
const Q = '?still=1&auto=1&seed=3&pixels=40000&stats=1';
const screenOf = page => page.evaluate(() => window.__tl27.screen), back = page => page.evaluate(() => window.__tl27.back()), sides = page => page.evaluate(() => { const { nation, against, format, minutes, decides } = window.__tl27.play.session.match.setup; return { nation, against, format, minutes, decides: !!decides }; });
const tap = (page, text) => page.locator('.ui button', { hasText: text }).first().tap(), text = (page, what) => page.locator(what).allInnerTexts().then(t => t.join(' | ').replace(/\s+/g, ' '));
/** Whatever is cut off, sticks out of the screen, lies on something else that can be pressed, or is too small for a thumb. */
const faults = page => page.evaluate(() => {
  const bad = [], box = e => e.getBoundingClientRect(), all = [...document.querySelectorAll('.ui button, .ui h1, .ui .next, .ui table, .ui .stands, .ui small, .ui td, .ui .team span, .ui b')].filter(e => box(e).width);
  for (const e of all) {
    const r = box(e), scroll = e.closest('.scroll'), name = `${e.tagName} "${e.textContent.slice(0, 30)}"`;
    if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline') bad.push(`${name} is cut`); if (r.left < 0 || r.right > innerWidth + 0.5 || !scroll && (r.top < 0 || r.bottom > innerHeight + 0.5)) bad.push(`${name} is off the screen`);
    if (e.tagName === 'BUTTON' && (r.width < 44 || r.height < 44)) bad.push(`${name} is ${Math.round(r.width)} by ${Math.round(r.height)}`);
  }
  const press = all.filter(e => e.matches('button, .next') && !e.closest('.scroll')); for (const a of press) for (const b of press) { const p = box(a), q = box(b); if (a !== b && !a.contains(b) && !b.contains(a) && p.left < q.right - 1 && q.left < p.right - 1 && p.top < q.bottom - 1 && q.top < p.bottom - 1) bad.push(`"${a.textContent.slice(0, 20)}" lies on "${b.textContent.slice(0, 20)}"`); }
  return [...new Set(bad)];
});
const clean = async (page, name) => { const bad = await faults(page); check(`${name}: nothing is cut, covered or too small`, bad.length === 0, bad.slice(0, 5).join('; ')); };
const memory = page => page.evaluate(() => { const t = window.__tl27; t.advance(2); t.draw(); const { view } = t.play.ground; let things = 0; view.scene.traverse(() => { things++; }); return { things, ...t.stats.kept() }; });
/** Plays the match in the stadium to its end. `score` settles it with a second to go. */
const playOut = (page, score) => page.evaluate(score => { const t = window.__tl27; for (let i = 0; i < 60000 && t.screen === 'match'; i++) { const { state } = t.play.session.match; if (score && state.phase !== 'fullTime') { state.score = [...score]; if (state.clock > 1) { state.half = 2; state.clock = 1; } } t.advance(1); } return t.screen; }, score);

async function teams(size) {
  const { page, errors, go, close } = await open(SIZES[size]); page.setDefaultTimeout(15_000); await go(Q); await clean(page, `${size}, start`);
  await page.locator('.versus .them').tap(); check('the other side is chosen from a list', (await screenOf(page)) === 'teams' && (await page.locator('.teams button').count()) === 114); await clean(page, `${size}, countries`);
  const names = async () => (await page.locator('.teams .team span').allInnerTexts()); check('the best come first', (await names()).slice(0, 3).join() === 'France,Ireland,New Zealand'); await tap(page, 'A to Z'); const sorted = await names(); check('or they stand from A to Z', sorted.join() === [...sorted].sort((a, b) => a.localeCompare(b, 'en')).join() && sorted[0] === 'Algeria', sorted.slice(0, 3).join());
  check('Back leaves everything as it was', (await back(page)) && (await screenOf(page)) === 'start' && (await sides(page)).against === 'NZL');
  await page.locator('.versus .them').tap(); await tap(page, 'Bosnia'); await page.locator('.versus .us').tap(); await tap(page, 'United Arab Emirates'); const now = await sides(page); check('both sides are in the stadium', now.nation === 'UAE' && now.against === 'BIH', JSON.stringify(now)); await clean(page, `${size}, the longest names`);
  await page.locator('.versus .us').tap(); await tap(page, 'Bosnia'); const turned = await sides(page); check('picking the other side\'s country turns them round', turned.nation === 'BIH' && turned.against === 'UAE', JSON.stringify(turned)); await go(Q); check('and they are kept', (await sides(page)).nation === 'BIH');
  if (size === 'phone') {
    const change = async (whose, name) => { await page.locator(`.versus .${whose}`).tap(); await tap(page, name); }; await change('them', 'Brazil'); await change('them', 'Kenya'); const before = await memory(page);
    for (const name of ['Fiji', 'Samoa', 'Japan', 'Chile', 'Tonga', 'Spain', 'Wales', 'Italy', 'Canada', 'Kenya']) await change('them', name); const after = await memory(page); check('ten changes of side leave nothing behind', JSON.stringify(after) === JSON.stringify(before), `${JSON.stringify(before)}, then ${JSON.stringify(after)}`);
    await page.locator('.options button', { hasText: /^1$/ }).tap(); await startMatch(page); check('the match ends with the same two', (await playOut(page)) === 'fullTime' && /BIH.*KEN/.test(await text(page, '.result .score')), await text(page, '.result .score')); await clean(page, 'full time');
  }
  check('no errors in the page', errors.length === 0, errors.join('\n')); await close();
}

/** Plays up to the whistle, and no further: the match is over, but still in the picture. */
const whistle = page => page.evaluate(() => { const t = window.__tl27; for (let i = 0; i < 60000 && t.play.session.match.state.phase !== 'fullTime'; i++) t.advance(1); return t.screen; });
const results = (page, id, format = 'sevens') => page.evaluate(key => JSON.parse(localStorage[key] ?? 'null')?.results, `tl27.cup.${id}.${format}`);
async function league() {
  const { page, errors, go, close } = await open(SIZES.phone); page.setDefaultTimeout(15_000); await page.addInitScript(() => { localStorage.tl27 ??= JSON.stringify({ minutes: 1, nation: 'ITA' }); }); await go(Q);
  await tap(page, 'Tournaments'); check('there are twelve in Sevens', (await page.locator('.cup').count()) === 12); await clean(page, 'the list'); await tap(page, 'Fifteens'); check('and ten in Fifteens', (await page.locator('.cup').count()) === 10); await tap(page, 'Sevens');
  await tap(page, 'Crownvale'); check('one that has not begun starts with the user\'s own country and length', /Italy/.test(await text(page, '.versus')) && (await sides(page)).minutes === 1); await clean(page, 'before it begins'); await page.locator('.versus .us').tap(); check('only its own countries can be picked', (await page.locator('.teams button').count()) === 6); await tap(page, 'Wales'); check('that is who plays then', (await sides(page)).nation === 'WAL');
  await tap(page, 'Back'); check('looking at it is not beginning it', (await results(page, 'crownvale')) === undefined && !/Round/.test(await text(page, '.cup'))); await tap(page, 'Crownvale'); await page.locator('.versus .us').tap(); await tap(page, 'Wales'); await tap(page, 'Start'); check('then it shows the table and the next match', (await page.locator('.standing tr').count()) === 7 && /Round 1 Wales/.test(await text(page, '.next')), await text(page, '.next')); await clean(page, 'the table');
  // A match that is left is still to be played, whether by the menu or because the app was closed.
  await startMatch(page); const first = await sides(page); await page.evaluate(() => window.__tl27.advance(300)); await page.locator('.pause').tap(); await tap(page, 'Exit'); check('leaving a match asks first', /Lose this match/.test(await text(page, '.ui'))); await page.locator('[data-asks]').tap(); check('and leads back to the tournament', (await screenOf(page)) === 'cup' && (await results(page, 'crownvale')).length === 0);
  await startMatch(page); await page.evaluate(() => window.__tl27.advance(300)); await go(Q); await tap(page, 'Tournaments'); check('the list says how far it is', /Crownvale Shield Round 1/.test(await text(page, '.cup')), await text(page, '.cup')); await tap(page, 'Crownvale'); const again = await sides(page); check('after the app was closed the same match waits', again.against === first.against && again.nation === 'WAL', JSON.stringify([first, again]));
  for (let n = 1; n <= 5; n++) {
    await startMatch(page); if (n > 2) { const was = await whistle(page), counted = (await results(page, 'crownvale')).length; if (n % 2) await back(page); else await page.evaluate(() => { dispatchEvent(new Event('blur')); }); check(`${n % 2 ? 'Back' : 'a call'} right after the whistle leads to the result, not to a match that is over`, was === 'match' && counted === n && (await screenOf(page)) === 'fullTime', `${was}, ${await screenOf(page)}`); }
    check(`match ${n} is played to its end`, (await playOut(page)) === 'fullTime'); const shown = await page.locator('.result .score strong').allInnerTexts(), kept = (await results(page, 'crownvale')).at(-1); check('its result counts at once', (await results(page, 'crownvale')).length === n && shown.join() === kept.slice(0, 2).join(), `${shown} and ${kept}`);
    if (n === 2) { await go(Q); await tap(page, 'Tournaments'); await tap(page, 'Crownvale'); check('it goes on after the app was closed', /Round 3/.test(await text(page, '.title')), await text(page, '.title')); } else { check('Continue is the way on', /Continue/.test(await text(page, '.ball'))); if (n % 2) await startMatch(page); else await back(page); }
    check('back at the table', (await screenOf(page)) === 'cup' && (await page.locator('[data-us] td').nth(1).innerText()) === String(n));
  }
  const end = await text(page, '.next'), top = (await page.locator('.standing .nation').first().innerText()).trim(); check('it has a winner, the one at the top of the table', end.startsWith(`Winner ${top}`) && /You (won|came \dth of 6|came [23][nr]d of 6)/.test(end), `${end}, ${top}`); await clean(page, 'the end'); await tap(page, 'Back'); check('the list knows', /Crownvale Shield Won/.test(await text(page, '.cup'))); await tap(page, 'Crownvale'); await startMatch(page); check('Play again shows a new one, and forgets nothing yet: it may have been a second tap on Continue', (await page.locator('.versus').count()) === 1 && (await results(page, 'crownvale')).length === 5);
  await tap(page, 'Back'); check('Back finds the old one as it was', /Crownvale Shield Won/.test(await text(page, '.cup'))); await tap(page, 'Crownvale'); check('with its table', (await text(page, '.next')) === end); await startMatch(page); await startMatch(page); check('Start begins anew', (await results(page, 'crownvale')).length === 0 && /Round 1/.test(await text(page, '.title')));
  await tap(page, 'Start again'); await page.locator('[data-asks]').tap(); check('Start again loses it, after asking', (await page.locator('.versus').count()) === 1 && (await results(page, 'crownvale')) === undefined);
  await back(page); await back(page); check('and Back leads home, to the usual two sides', (await screenOf(page)) === 'start' && (await sides(page)).nation === 'ITA' && (await sides(page)).against === 'NZL'); check('no errors in the page', errors.length === 0, errors.join('\n')); await close();
}

async function knockout() {
  const { page, errors, go, close } = await open(SIZES.small); page.setDefaultTimeout(15_000); await page.addInitScript(() => { localStorage.tl27 ??= JSON.stringify({ minutes: 1, nation: 'KEN' }); }); await go(Q);
  // Saves that make no sense are no saves.
  await page.evaluate(() => { localStorage['tl27.cup.atlas.sevens'] = '{"v":1,"nat'; localStorage['tl27.cup.savanna.sevens'] = '{"v":1,"nation":"KEN","minutes":1,"difficulty":"easy","seed":5,"results":[[7,7,1,1]]}'; }); await tap(page, 'Tournaments'); check('damaged saves are as if they were not there', !/Pool|final/.test(await text(page, '.cup')), await text(page, '.cup')); await clean(page, 'small, the list');
  await tap(page, 'Savanna'); await clean(page, 'small, before it begins'); await tap(page, 'Start'); await clean(page, 'small, the knockout'); await tap(page, 'Matches'); await clean(page, 'small, matches'); check('a knockout needs a winner', (await sides(page)).decides);
  // Level at the end: extra time, and the display says so. The first try there ends it.
  await startMatch(page); const extra = await page.evaluate(() => { const t = window.__tl27; for (let i = 0; i < 20000; i++) { const { state } = t.play.session.match; if (state.phase === 'fullTime' || state.half > 2 && state.phase === 'open') break; /* No last play with points in it. */ if (state.half < 3) { state.score = [5, 5]; if (/try|conversion/.test(state.phase)) { state.clock = 20; state.lastPlay = false; } else if (state.clock > 1) state.clock = 1; } t.advance(1); } return { half: t.play.session.match.state.half, now: document.querySelector('.now').textContent }; }); check('a draw leads to extra time', extra.half === 3 && /Next score wins/.test(extra.now), JSON.stringify(extra));
  check('which has an end', (await playOut(page)) === 'fullTime'); const won = await page.evaluate(() => { const [a, b] = window.__tl27.play.session.match.state.score; return a > b; }); await startMatch(page); if (won) { check('the winner goes on', /Semi-final /.test(await text(page, '.next')), await text(page, '.next')); await startMatch(page); await playOut(page, [0, 20]); await startMatch(page); }
  if (/bronze/i.test(await text(page, '.next'))) { await startMatch(page); await playOut(page, [0, 20]); await startMatch(page); } const end = await text(page, '.next'); check('the others play on without the user, up to the winner', /^Winner .* You (went out in the quarter-finals|came 4th)$/.test(end) && !/Kenya/.test(end), end); await clean(page, 'small, the end');
  // Pools of three, and a semi-final that is lost.
  await tap(page, 'Back'); await tap(page, 'Coral'); await tap(page, 'Start'); for (const score of [[40, 0], [40, 0], [0, 20], [0, 20]]) { await startMatch(page); await playOut(page, score); await startMatch(page); } check('the Coral Seas Cup ends well for those who lose', (await screenOf(page)) === 'cup' && /^Winner .* You came 4th$/.test(await text(page, '.next')), await page.evaluate(() => document.querySelector('.ui').innerText.slice(0, 200).replace(/\s+/g, ' '))); await clean(page, 'small, the end of Coral');
  // The longest list of tabs, the longest table, and all the matches of the biggest tournament.
  await tap(page, 'Back'); for (const name of ['Atlas', 'Equator', 'Harbour', 'Meridian']) { await tap(page, name); await tap(page, 'Start'); const tabs = await page.locator('.cup-side .options button').count(); for (let i = 0; i < tabs; i++) { await page.locator('.cup-side .options button').nth(i).tap(); await clean(page, `small, ${name}, ${await page.locator('.cup-side [aria-checked=true]').innerText()}`); } await tap(page, 'Back'); }
  // A phone that keeps nothing: it goes on as long as the game is open.
  await page.evaluate(() => { Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); }; localStorage.removeItem('tl27.cup.monsoon.sevens'); }); await tap(page, 'Monsoon'); await tap(page, 'Start'); await startMatch(page); await playOut(page, [30, 0]); await startMatch(page); await tap(page, 'Back'); await tap(page, 'Monsoon'); check('without storage it goes on while the game is open', /Round 2/.test(await text(page, '.title')), await text(page, '.title'));
  check('no errors in the page', errors.length === 0, errors.join('\n')); await close();
}

(async () => { if (!only || only === 'teams') { await teams('phone'); await teams('small'); } if (!only || only === 'league') await league(); if (!only || only === 'knockout') await knockout(); finish(); })().catch(e => { console.error(e); process.exit(1); });
