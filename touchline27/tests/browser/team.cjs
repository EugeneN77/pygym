// The team sheet before a match, and reserves in the middle of one. Usage: node tests/browser/team.cjs [folder] [phone|small|sevens|low|names|fifteens|elsewhere|tones]
const { existsSync, readFileSync } = require('node:fs'); const { join } = require('node:path');
const { open, check, finish, out, startMatch } = require('./helpers.cjs');

const PHONE = { width: 915, height: 412, phone: 1830 }, SMALL = { width: 740, height: 360, phone: 1110 }, LOW = { width: 640, height: 296, phone: 960 }, Q = '?still=1&auto=1&seed=3&pixels=40000&stats=1';
const saved = (size, more) => ({ ...size, before: page => page.addInitScript(more => { localStorage.tl27 ??= JSON.stringify({ minutes: 1, minutesXV: 2, quality: 'performance', since: 1, ...more }); }, more) });
const screenOf = page => page.evaluate(() => window.__tl27.screen), back = page => page.evaluate(() => window.__tl27.back());
const tap = (page, shirt) => page.locator(`.person[data-shirt="${shirt}"]`).tap(), press = (page, text) => page.locator('.ui button:not(.person)', { hasText: text }).tap();
/** What the sheet says: the shirts of those who run on and of the bench, and the words that matter. */
const sheet = page => page.evaluate(() => {
  const of = q => [...document.querySelectorAll(q)], shirts = q => of(`${q} .person`).map(e => +e.dataset.shirt), said = {}; for (const e of of('.person')) if (e.dataset.now) said[e.dataset.shirt] = `${e.dataset.now}: ${e.querySelector('small').textContent}`;
  return { people: shirts('.people'), bench: shirts('.bench'), said, first: of('.person[aria-pressed=true]').map(e => +e.dataset.shirt), hint: document.querySelector('.between .hint').textContent, title: document.querySelector('.sheet .name').textContent, press: of('button.person').length };
});
const pitch = page => page.evaluate(() => { const { match } = window.__tl27.play.session, { picture } = window.__tl27.play, { data, width } = picture.view.players.looks.image; return { shirts: match.squads[0].map(p => p.shirt), gone: match.gone.map(p => p.shirt), changes: match.state.changes.length, /** The numbers on their backs. */ drawn: match.squads[0].map((_, i) => data[i * width * 4 + 2]) }; });
/** Moves on until this is true. */
const until = (page, wanted, most = 40000) => page.evaluate(({ wanted, most }) => { const t = window.__tl27, is = new Function('m', 's', `return ${wanted}`); for (let i = 0; i < most; i++) { const m = t.play.session.match; if (is(m, m.state)) return true; t.advance(1); } return false; }, { wanted, most });
/** Whatever is cut off, sticks out of the screen, lies on something else, or is too small for a thumb. */
const faults = page => page.evaluate(() => {
  const bad = [], box = e => e.getBoundingClientRect(), seen = e => box(e).width > 0, name = e => `"${e.textContent.slice(0, 24)}"`;
  for (const e of [...document.querySelectorAll('.ui button, .ui .person, .ui strong, .ui small, .ui .name span, .ui .hint, .ui .legend, .ui .between b')].filter(seen)) {
    const r = box(e); if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline') bad.push(`${name(e)} is cut`); if (r.left < 0 || r.right > innerWidth + 0.5 || !e.closest('.scroll') && (r.top < 0 || r.bottom > innerHeight + 0.5)) bad.push(`${name(e)} is off the screen`);
    if (e.matches('button') && (r.width < 44 || r.height < 43.9)) bad.push(`${name(e)} is ${Math.round(r.width)} by ${Math.round(r.height)}`);
  }
  // Only the part of the list that is not scrolled away counts.
  const list = document.querySelector('.squad'), clip = box(list), parts = [...document.querySelectorAll('.ball, .sheet header button, .name, .people, .between > *, .bench')].filter(seen).map(e => { const r = box(e), inside = list.contains(e); return { e, l: r.left, r: r.right, t: inside ? Math.max(r.top, clip.top) : r.top, b: inside ? Math.min(r.bottom, clip.bottom) : r.bottom }; });
  for (const a of parts) for (const b of parts) if (a !== b && !a.e.contains(b.e) && !b.e.contains(a.e) && Math.min(a.r, b.r) - Math.max(a.l, b.l) > 1 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 1) bad.push(`${a.e.className || name(a.e)} on ${b.e.className || name(b.e)}`);
  return [...new Set(bad)];
});
/** Pauses with the icon. The same finger must not press anything that appears under it. */
const paused = async (page, label) => { await page.locator('.pause').tap(); check(`${label}: the icon pauses, and presses nothing else`, (await screenOf(page)) === 'paused', await screenOf(page)); };
/** Buttons that lie on each other or on the board, or that stick out of the screen. */
const stacked = page => page.evaluate(() => { const all = [...document.querySelectorAll('.ui button, .game .board')].map(e => ({ e, r: e.getBoundingClientRect() })).filter(b => b.r.width), bad = []; for (const a of all) { if (a.r.left < 0 || a.r.top < 0 || a.r.right > innerWidth || a.r.bottom > innerHeight) bad.push(`${a.e.textContent} is off the screen`); for (const b of all) if (a !== b && Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left) > 1 && Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top) > 1) bad.push(`${a.e.textContent} on ${b.e.textContent}`); } return bad; });
const asked = async (page, label) => { for (const name of ['Restart', 'Exit']) { await press(page, name); await page.waitForTimeout(250); const bad = await stacked(page); check(`${label}: ${name} asks, and nothing covers anything`, (await page.locator('[data-asks]').count()) === 1 && bad.length === 0, `${await page.locator('.ui .row').innerText()} ${bad.join()}`); } };
const clean = async (page, name) => { const bad = await faults(page); check(`${name}: nothing is cut, covered or too small`, bad.length === 0, bad.slice(0, 6).join('; ')); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b), USUAL = Array.from({ length: 15 }, (_, i) => i + 1), BENCH = [16, 17, 18, 19, 20, 21, 22, 23];

async function before(size, label) {
  const { page, errors, go, close } = await open(saved(size, { format: 'fifteens', nation: 'RSA', against: 'NZL' })); page.setDefaultTimeout(15_000); await go(Q);
  await page.locator('.ball').tap(); let now = await sheet(page); check(`${label}: Play shows who runs on and who sits on the bench`, (await screenOf(page)) === 'lineup' && same(now.people, USUAL) && same(now.bench, BENCH) && now.title === 'South Africa', JSON.stringify(now)); await clean(page, label);
  check('the default team is there already', await page.locator('.ui button', { hasText: 'Default team' }).isDisabled());
  await tap(page, 22); now = await sheet(page); check('the first tap picks somebody, and says what comes next', same(now.first, [22]) && /changes places/.test(now.hint), now.hint); await clean(page, `${label}, one picked`); await tap(page, 22); check('tapped again they are let go', (await sheet(page)).first.length === 0);
  await tap(page, 22); await tap(page, 23); check('two on the bench do not swap', same((await sheet(page)).bench, BENCH) && same((await sheet(page)).first, [23])); await tap(page, 23);
  await tap(page, 22); await tap(page, 10); await tap(page, 15); await tap(page, 11); now = await sheet(page); const wanted = USUAL.map(s => ({ 10: 22, 15: 11, 11: 15 })[s] ?? s); check('two taps swap a reserve with somebody, or two who both run on', same(now.people, wanted) && same(now.bench, BENCH.map(s => (s === 22 ? 10 : s))) && now.first.length === 0, JSON.stringify(now));
  await press(page, 'They'); now = await sheet(page); check('the other side is only there to look at', now.title === 'New Zealand' && same(now.people, USUAL) && now.press === 0, JSON.stringify(now)); await clean(page, `${label}, the others`); await press(page, 'You'); check('and back', same((await sheet(page)).people, wanted));
  check('Back goes to the start screen', (await back(page)) && (await screenOf(page)) === 'start'); await page.locator('.ball').tap(); check('where nothing is forgotten', same((await sheet(page)).people, wanted));
  await page.locator('.ball').tap(); let on = await pitch(page); check('Kick off starts with them on the pitch', (await screenOf(page)) === 'match' && same(on.shirts, wanted) && same(on.drawn, wanted), JSON.stringify(on));
  await go(Q); await page.locator('.ball').tap(); check('they are still picked after the app was closed', same((await sheet(page)).people, wanted)); await press(page, 'Default team'); check('Default team brings the others back', same((await sheet(page)).people, USUAL) && await page.evaluate(() => localStorage['tl27.teams'] === undefined));
  await page.locator('.ball').tap(); on = await pitch(page); check('also on the pitch', same(on.shirts, USUAL), JSON.stringify(on));
  // The other country has a team of its own.
  await go(Q); await page.locator('.versus .us').tap(); await page.locator('.teams button', { hasText: 'New Zealand' }).tap(); await page.locator('.ball').tap(); await tap(page, 17); await tap(page, 1); await back(page); await page.locator('.versus .us').tap(); await page.locator('.teams button', { hasText: 'South Africa' }).tap(); await page.locator('.ball').tap();
  check('each country keeps its own team', same((await sheet(page)).people, USUAL) && await page.evaluate(() => JSON.parse(localStorage['tl27.teams'])['fifteens.NZL'][0] === 17));
  check('no errors in the page', errors.length === 0, errors.join('\n')); await close();
}

async function during(size, label, format) {
  const { page, errors, go, close } = await open(saved(size, { format, nation: 'NZL', against: 'RSA' })), [on, on2, off, off2] = format === 'sevens' ? [22, 23, 10, 14] : [16, 23, 2, 14]; page.setDefaultTimeout(15_000); await go(Q); await page.locator('.ball').tap(); await clean(page, `${label}, before`); await page.locator('.ball').tap();
  await until(page, "s.phase === 'open' && s.ball.state === 'held' && s.time > 6"); await paused(page, label);
  await asked(page, label); await press(page, 'Reserves'); let now = await sheet(page); check(`${label}: Pause has the reserves`, (await screenOf(page)) === 'reserves' && now.bench.includes(on) && /goes off/.test(now.hint), JSON.stringify(now)); await clean(page, `${label}, reserves`);
  await tap(page, on); await tap(page, off); await tap(page, off2); await tap(page, on2); now = await sheet(page); check('a reserve and whoever goes off, in either order', now.said[on] === `changes: Comes on for ${off}` && now.said[off] === `changes: Goes off for ${on}` && now.said[on2] === `changes: Comes on for ${off2}`, JSON.stringify(now.said)); await clean(page, `${label}, two to come on`);
  await page.screenshot({ path: `${out}/reserves-${format}.png` }); await tap(page, off2); now = await sheet(page); check('a tap takes it back', !now.said[on2] && !now.said[off2] && !!now.said[on], JSON.stringify(now.said));
  check('Back goes to the pause', (await back(page)) && (await screenOf(page)) === 'paused'); await press(page, 'Reserves'); check('where nothing is forgotten', !!(await sheet(page)).said[on]);
  const then = await page.evaluate(() => { const t = window.__tl27, was = t.play.session.match.state.time; t.advance(60); return t.play.session.match.state.time === was; }); check('the match stands still meanwhile', then);
  await page.locator('.ball').tap(); let p = await pitch(page); check('while play goes on nobody comes on', (await screenOf(page)) === 'match' && p.changes === 1 && p.shirts.includes(off), JSON.stringify(p));
  const came = await until(page, 'm.gone.length > 0'); p = await pitch(page); const call = await page.evaluate(() => { const { play, advance } = window.__tl27; for (let i = 0; i < 40 && !/reserve/i.test(play.hud.call); i++) advance(1); return play.hud.call; });
  check('they come on when play stops, and that is called out', came && p.shirts.includes(on) && !p.shirts.includes(off) && same(p.gone, [off]) && same(p.drawn, p.shirts) && call.startsWith(`Reserve on|${on} `), `${JSON.stringify(p)}, ${call}`);
  await until(page, "s.phase === 'open' && s.ball.state === 'held'"); await page.locator('.pause').tap(); await press(page, 'Reserves'); now = await sheet(page); check('whoever went off cannot come back', now.said[off] === 'gone: Went off' && await page.evaluate(off => !document.querySelector(`.person[data-shirt="${off}"]`).matches('button'), off), JSON.stringify(now.said));
  // Lost graphics in the middle of it.
  await page.evaluate(() => { const c = document.querySelector('#view').getContext('webgl2').getExtension('WEBGL_lose_context'); window.gone = c; c.loseContext(); }); await page.waitForFunction(() => window.__tl27.screen === 'message'); await page.locator('.ui button').tap(); check('lost graphics lead back to the pause', (await screenOf(page)) === 'paused' && same((await pitch(page)).gone, [off]) && same((await pitch(page)).drawn, (await pitch(page)).shirts), await screenOf(page));
  await page.locator('.ui button', { hasText: 'Restart' }).tap(); await page.locator('[data-asks]').tap(); p = await pitch(page); check('Restart begins with the team that ran on', (await screenOf(page)) === 'match' && p.gone.length === 0 && p.shirts.includes(off) && !p.shirts.includes(on), JSON.stringify(p));
  const calls = await page.evaluate(() => { const t = window.__tl27; t.stats.begin(); t.draw(); return t.stats.read().calls; }); check('draw calls', calls > 10 && calls <= 120, calls);
  check('no errors in the page', errors.length === 0, errors.join('\n')); await close();
}

/** Every name of every country, real ones if this build has them, in every place on the sheet. */
async function names() {
  const file = join(__dirname, '../../names.local.json'), all = existsSync(file) ? Object.values(JSON.parse(readFileSync(file, 'utf8'))) : [['OUTSIDE BACK', 'VAN DER QUILLERMOND', 'OMBASHI-LANDER']];
  for (const size of [PHONE, SMALL]) for (const format of ['sevens', 'fifteens']) {
    const { page, go, close } = await open(saved(size, { format })); await go(Q); await page.locator('.ball').tap(); await page.evaluate(() => document.fonts.ready);
    // As lengthOf in src/ui/lineup.ts has it.
    const cut = await page.evaluate(all => { let cut = 0; for (const e of document.querySelectorAll('.person')) for (const list of all) { const name = list[+e.dataset.shirt - 1] ?? list[0]; if (!name) continue; const s = e.querySelector('strong'); s.textContent = name; if (name.length > 10) e.dataset.long = name.length > 12 ? 'very' : 'long'; else delete e.dataset.long; if (s.scrollWidth > s.clientWidth + 1) cut++; } return cut; }, all);
    check(`${size.width} wide, ${format}: every name of ${all.length} countries fits`, cut === 0, `${cut} are cut`); await close();
  }
}
/** Everybody has the same skin in every match, and whoever is in `tones.local.json` the one that it says. */
async function tones() {
  const file = join(__dirname, '../../tones.local.json'), known = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}, was = {}, wrong = []; let said = 0, again = 0;
  for (const [nation, against, format] of [['RSA', 'NZL', 'fifteens'], ['FRA', 'RSA', 'sevens'], ['ENG', 'FRA', 'fifteens'], ['NZL', 'ENG', 'sevens']]) {
    const { page, go, close } = await open(saved(PHONE, { format, nation, against })); await go(Q); await startMatch(page);
    const drawn = await page.evaluate(() => { const { play } = window.__tl27, { squads } = play.session.match, { data, width } = play.picture.view.players.looks.image; return squads.map((squad, t) => squad.map(({ name }, i) => ({ name, skin: data[(t * squad.length + i) * width * 4 + 3] }))); });
    drawn.forEach((team, t) => { const code = [nation, against][t]; for (const { name, skin } of team) { const id = `${code} ${name}`, tone = known[code]?.[name]; if (tone !== undefined) { said++; if (tone !== skin) wrong.push(`${id} has ${skin}, not ${tone}`); } if (id in was) { again++; if (was[id] !== skin) wrong.push(`${id} had ${was[id]}, now ${skin}`); } was[id] = skin; } }); await close();
  }
  check('everybody has their own skin, the same in every match', again > 20 && wrong.length === 0 && (said > 80 || !existsSync(file)), `${said} in the file, ${again} seen again; ${wrong.slice(0, 5).join('; ')}`);
}
/** The lowest screen there is. */
async function low() { const { page, errors, go, close } = await open(saved(LOW, {})); await go(Q); await startMatch(page); await until(page, 's.time > 1'); await paused(page, 'a very low screen'); await asked(page, 'a very low screen'); check('no errors in the page', errors.length === 0, errors.join('\n')); await close(); }
/** The same in a tournament, and in a stadium that still has to be built. */
async function elsewhere() {
  const { page, errors, go, close } = await open(saved(PHONE, { format: 'sevens', nation: 'RSA', against: 'NZL' })); page.setDefaultTimeout(15_000); await go(Q);
  await page.locator('.options button', { hasText: /^Rain$/ }).tap(); await page.locator('.ball').tap(); await tap(page, 21); await tap(page, 9); await page.locator('.ball').tap(); await page.evaluate(() => { for (let i = 0; i < 20; i++) window.__tl27.advance(1); }); let p = await pitch(page); check('a new stadium opens with the team that was picked', (await screenOf(page)) === 'match' && p.shirts.includes(21) && !p.shirts.includes(9), JSON.stringify(p));
  await page.locator('.pause').tap(); await press(page, 'Exit'); await page.locator('[data-asks]').tap(); await press(page, 'Tournaments'); await page.locator('.cup').first().tap(); await page.locator('.ball').tap(); await page.locator('.ball').tap(); const now = await sheet(page); check('a tournament shows it too, with the same team', (await screenOf(page)) === 'lineup' && now.people.includes(21), JSON.stringify(now)); await clean(page, 'in a tournament');
  check('Back goes to the tournament', (await back(page)) && (await screenOf(page)) === 'cup'); await page.locator('.ball').tap(); await page.locator('.ball').tap(); p = await pitch(page); check('and its match has them on the pitch', (await screenOf(page)) === 'match' && p.shirts.includes(21), JSON.stringify(p));
  check('no errors in the page', errors.length === 0, errors.join('\n')); await close();
}

(async () => {
  // Parts by name, so that they can run next to each other.
  const only = process.argv[3], parts = { phone: () => before(PHONE, 'phone'), small: () => before(SMALL, 'small'), sevens: () => during(PHONE, 'Sevens', 'sevens'), low, names, fifteens: () => during(SMALL, 'Fifteens on a small phone', 'fifteens'), elsewhere, tones };
  for (const [name, part] of Object.entries(parts)) if (!only || only === name) await part(); finish();
})();
