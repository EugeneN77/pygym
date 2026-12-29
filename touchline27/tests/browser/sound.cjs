// What there is to hear, measured. Usage: node tests/browser/sound.cjs
const { open, check, finish } = require('./helpers.cjs');
const dB = v => 20 * Math.log10(Math.max(v, 1e-6)), n = (v, d = 2) => Number(v).toFixed(d);

async function sounds() {
  const { page, errors, go, close } = await open({ width: 400, height: 200 }); await go('?scene=sound');
  const { facts, took } = await page.evaluate(() => { const { facts, took } = window.__tl27; return { facts, took }; }), CEILING = 10 ** (-1 / 20);
  console.log(`     made in ${Math.round(took)} ms`);
  check('no sound is louder than −1 dB', Object.values(facts).every(f => f.peak <= CEILING), Object.entries(facts).map(([k, f]) => `${k} ${n(dB(f.peak), 1)}`).join(', '));
  for (const id of ['whistleShort', 'whistleLong']) check(`${id} is a whistle`, facts[id].strongest > 2500 && facts[id].strongest < 4000, `${Math.round(facts[id].strongest)} Hz`);
  for (const id of ['boot', 'thud1', 'thud2', 'thud3']) check(`${id} is short and dull`, facts[id].lasts < 0.4 && facts[id].below400 > 0.6, `${n(facts[id].lasts)} s, ${Math.round(facts[id].below400 * 100)}% below 400 Hz`);
  check('the murmur has no seam', facts.bed.seam <= 1 && Math.abs(dB(facts.bed.joins)) < 2.5, `${n(facts.bed.seam)} of the largest step, ${n(dB(facts.bed.joins), 1)} dB`);

  const rehearse = (seconds, moments, murmur) => page.evaluate(([s, m, c]) => window.__tl27.rehearse(s, m, c), [seconds, moments, murmur]);
  // Everything by itself: when does it begin?
  const ALONE = { launch: { type: 'launch', player: 1, kick: 'punt' }, hit: { type: 'hit', carrier: 8, tackler: 2, hit: 'hitFront', speed: 7 }, start: { type: 'whistle', why: 'start' }, stoppage: { type: 'whistle', why: 'stoppage' }, halfTime: { type: 'whistle', why: 'halfTime' } };
  const names = Object.keys(ALONE), alone = await rehearse(names.length * 1.8 + 1, names.map((k, i) => ({ at: 0.5 + i * 1.8, events: [ALONE[k]] })), false);
  names.forEach((k, i) => { const from = Math.floor(alone.starts[i] * 200), first = alone.levels.findIndex((v, j) => j >= from && v > 0.003); const late = (first / 200 - alone.starts[i]) * 1000; check(`${k} is heard within 30 ms`, first >= 0 && late <= 30 && alone.levels.slice(from - 20, from).every(v => v < 0.003), `${Math.round(late)} ms`); });

  // A try by either side, at three seconds.
  const level = (levels, from, to) => { const part = levels.slice(Math.round(from * 200), Math.round(to * 200)); return dB(Math.sqrt(part.reduce((s, v) => s + v * v, 0) / part.length)); };
  const TRY = player => [{ at: 3, events: [{ type: 'try', player, x: 0, z: -52, how: 'dive', in: 0.1 }], state: { phase: 'try' } }], heard = {};
  for (const [who, player] of [['ours', 2], ['theirs', 9]]) {
    const { levels, peak } = heard[who] = await rehearse(13, TRY(player), true), calm = level(levels, 1, 3), high = Math.max(...[0.3, 0.6, 0.9, 1.2].map(t => level(levels, 3 + t, 3.3 + t))), later = level(levels, 10.7, 11.2);
    check(`the crowd rises for a try of ${who}, and calms down`, high - calm >= 6 && later - calm < 3, `${n(high - calm, 1)} dB up, ${n(later - calm, 1)} dB after 8 s`); check('without getting too loud', peak <= CEILING, `${n(dB(peak), 1)} dB`);
  }
  check('theirs is not cheered', level(heard.ours.levels, 3.3, 7) - level(heard.theirs.levels, 3.3, 7) > 3, `${n(level(heard.ours.levels, 3.3, 7) - level(heard.theirs.levels, 3.3, 7), 1)} dB`);

  // The TMO: quiet while everybody looks, and an answer to the decision.
  const VERDICT = team => [{ at: 0, events: [], state: { phase: 'review', review: { time: 4, told: false } } }, { at: 6, events: [{ type: 'verdict', what: 'highTackle', upheld: true, team, player: 3 }], state: { phase: 'review', review: { time: 10, told: true } } }];
  const ruled = {}; for (const team of [0, 1]) { const { levels, peak } = ruled[team] = await rehearse(9, VERDICT(team), true); check(`the crowd answers a decision for ${team ? 'them' : 'us'}`, level(levels, 6.2, 7.4) - level(levels, 4, 6) > 4 && peak <= CEILING, `${n(level(levels, 6.2, 7.4) - level(levels, 4, 6), 1)} dB up`); }
  const calm = level((await rehearse(6, [], true)).levels, 4, 6); check('and is quieter while the pictures run', calm - level(ruled[0].levels, 4, 6) > 3, `${n(calm - level(ruled[0].levels, 4, 6), 1)} dB`);

  // Far too much at once.
  const storm = await rehearse(4, Array.from({ length: 40 }, (_, i) => ({ at: 0.5 + i * 0.03, events: [ALONE.hit, ALONE.launch, ALONE.start, TRY(2)[0].events[0]] })), true); check('at most twelve sounds at once, and still no clipping', storm.most <= 12 && storm.most > 9 && storm.peak <= CEILING, `${storm.most}, ${n(dB(storm.peak), 1)} dB`);
  // Eight a side meet 0.95 s after everybody was put in place. Three a side do so without a sound.
  for (const [places, heard] of [['pack', true], ['scrum', false]]) { const { levels } = await rehearse(2.5, [{ at: 0.5, events: [{ type: 'setPiece', kind: 'scrum', team: 0, x: 0, z: 0 }], state: { setPiece: { places } } }], false); const first = levels.findIndex(v => v > 0.003) / 200; check(heard ? 'a pack is heard when it meets' : 'a scrum of three is not', heard ? Math.abs(first - 1.45) < 0.05 : first < 0, `${n(first)} s`); }
  const left = await rehearse(1.5, [{ at: 0.2, events: [{ type: 'grounded', player: 8, x: -25, z: 0 }] }], false); check('what happens on the left is heard on the left', left.left > left.right * 1.4, `${n(left.left / left.right)}`);
  check('no errors in the page', errors.length === 0, errors.join('\n')); await close();
}

async function inTheGame() {
  const taps = []; const { page, errors, go, close } = await open({ width: 891, height: 411, before: async p => {
    await p.exposeFunction('tapped', k => { taps.push(k); });
    await p.addInitScript(() => { window.tl27Touch = { feel: k => window.tapped(k) }; window.hiddenNow = false; Object.defineProperty(document, 'hidden', { get: () => window.hiddenNow }); window.setHidden = v => { window.hiddenNow = v; document.dispatchEvent(new Event('visibilitychange')); }; localStorage.tl27 ??= JSON.stringify({ minutes: 2, quality: 'performance' }); });
  } });
  const playing = () => page.evaluate(() => window.__tl27.mixer.playing);
  await go('?still=1&auto=1&seed=1&pixels=40000'); const silent = want => page.waitForFunction(w => window.__tl27.mixer?.silent === w, want, { timeout: 60_000 }).then(() => true, () => false), advance = k => page.evaluate(k => window.__tl27.advance(k), k);
  check('nothing sounds before the first tap', await page.evaluate(() => !window.__tl27.mixer)); await page.click('.ball'); check('then the stadium does', await silent(false)); await advance(120);
  await page.click('.pause'); check('a pause is silent', await silent(true)); await page.click('.ball'); check('and ends', await silent(false));
  await page.evaluate(() => window.setHidden(true)); check('a hidden page is silent', await silent(true)); await page.evaluate(() => window.setHidden(false)); await advance(5); check('and stays so until the match goes on', await silent(true)); await page.click('.ball'); check('with sound', await silent(false));
  await page.click('.pause'); await page.locator('.choice', { hasText: 'Sound' }).getByText('Off').click(); await page.click('.ball'); await advance(1500); check('sound off is silent', await silent(true)); check('and keeps nothing for later', (await playing()) === 1, `${await playing()} sounds`); await page.click('.pause'); await page.locator('.choice', { hasText: 'Sound' }).getByText('On').click(); await page.click('.ball'); check('sound on is not', await silent(false));
  await advance(3000); check('kicks and tackles of the own player are felt', taps.includes('kick') && taps.includes('tackle') && taps.every(t => t === 'kick' || t === 'tackle'), `${taps.length}`);
  await page.click('.pause'); await page.locator('.choice', { hasText: 'Vibration' }).getByText('Off').click(); await page.click('.ball'); const was = taps.length; await advance(2000); check('and not when that is off', taps.length === was);
  const cheered = await page.evaluate(() => { const t = window.__tl27; t.mixer.hear(t.play.session.match, [{ type: 'try', player: 2, x: 0, z: -52, how: 'dive', in: 0.1 }], t.play.picture.view.camera); return t.mixer.playing; });
  await page.click('.pause'); await page.click('text=Restart'); await page.click('[data-asks]'); check('the cheers for the last match end with it', cheered > 1 && (await playing()) === 1, `${cheered}, then ${await playing()}`);
  // Android may refuse. The match does not depend on it.
  await page.evaluate(() => { for (const f of ['suspend', 'resume']) AudioContext.prototype[f] = () => Promise.reject(new DOMException('no', 'InvalidStateError')); }); await page.click('.pause'); await page.click('.ball'); await page.waitForTimeout(100); check('no sound does not stop the match', (await page.evaluate(() => window.__tl27.screen)) === 'match');
  check('no errors in the page', errors.length === 0, errors.join('\n')); await close();
}
(async () => { await sounds(); await inTheGame(); finish(); })().catch(e => { console.error(e); process.exit(1); });
