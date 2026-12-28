// A match as it is shown: scoreboard, marks on the turf, names and the meter. Usage: node tests/browser/game.cjs
const { join } = require('node:path');
const { open, check, finish, out } = require('./helpers.cjs');

const PHASES = ['restart', 'open', 'tackle', 'ruck', 'lineout', 'scrum', 'try', 'conversion', 'halfTime', 'fullTime'];

(async () => {
  const { page, errors, go, close } = await open({ width: 891, height: 411, phone: 1782 });
  // Runs in the page: what the display says, next to what the rules say.
  await page.addInitScript(() => {
    window.look = () => {
      const { play } = window.__tl27, m = play.session.match, s = m.state, { picture } = play, { camera } = picture.view, $ = q => document.querySelector(`.hud ${q}`), all = q => [...document.querySelectorAll(q)];
      const seen = e => !!e && !e.hidden && e.getClientRects().length > 0 && getComputedStyle(e).display !== 'none', box = e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; };
      const over = (a, b) => Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > 0.5 && Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > 0.5;
      const parts = all('.hud > *:not(.thumb)').flatMap(e => (e.classList.contains('plate') ? [...e.children] : [e])).filter(seen), buttons = all('.buttons > *').filter(seen);
      const overlaps = []; for (const p of parts) { for (const b of buttons) if (over(box(p), box(b))) overlaps.push(`${p.className || p.parentElement.className} on ${b.className}`); const [l, t, r, d] = box(p); if (!p.closest('.plate') && (l < 0 || t < 0 || r > innerWidth || d > innerHeight)) overlaps.push(`${p.className} off the screen`); }
      for (const p of parts) for (const q of parts) if (p !== q && !p.closest('.plate') && !q.closest('.plate') && over(box(p), box(q))) overlaps.push(`${p.className} on ${q.className}`);
      const { x, z } = picture.director.agents[s.selected], at = camera.position.clone().set(x, 2.05, z).project(camera), plate = $('.plate span'), pb = seen(plate) ? box(plate) : null, { shirt, name } = m.squads[0][s.selected];
      const { players, animator } = picture.view, coarse = [...animator.detail].some((d, i) => d > players.shown[i] || (players.fade[i] < 0.25 && d > players.from[i]));
      return {
        phase: s.phase, flags: all('.flag').map(f => f.complete && f.naturalWidth > 0), codes: all('.score b').map(e => e.textContent).join(), score: all('.score strong').map(e => e.textContent).join(), real: s.score.join(), clock: $('time').textContent, status: $('.now').textContent,
        marks: picture.markers.shown.slice(), holder: s.ball.holder, landing: !!s.landing, power: s.power, bar: seen($('.power')), meter: s.meter && { ...s.meter }, aims: !!s.meter && s.scored?.team === 0 && !s.kick, meterShown: seen($('.meter')), green: seen($('.meter')) ? $('.green').getBoundingClientRect().width / $('.track').clientWidth : 0,
        plate: pb && { text: plate.textContent, want: `${shirt} ${name}`, dx: (pb[0] + pb[2]) / 2 - (at.x + 1) / 2 * innerWidth, dy: pb[3] - (1 - at.y) / 2 * innerHeight }, overlaps, coarse,
      };
    };
  });
  await go('?scene=live&still=1&auto=1&seed=1&minutes=2');
  await page.waitForFunction(() => [...document.querySelectorAll('.flag')].every(f => f.complete));
  // One look every quarter of a second, all through the match.
  const looks = await page.evaluate(() => { const list = [], { play, advance } = window.__tl27, s = play.session.match.state; let after = 0; while (after < 8 && list.length < 4000) { advance(15); list.push(window.look()); if (s.phase === 'fullTime') after += 0.25; } return list; });
  const all = (name, pass, from = looks) => { const bad = from.filter(l => !pass(l)); check(`${name} (${from.length} looks)`, from.length > 0 && bad.length === 0, bad.length ? `${bad.length} wrong, first ${JSON.stringify(bad[0])}` : ''); };
  check('the match goes through the phases', PHASES.filter(p => looks.some(l => l.phase === p)).length >= 8, PHASES.filter(p => !looks.some(l => l.phase === p)).map(p => `no ${p}`).join());
  for (const phase of PHASES) { const from = looks.filter(l => l.phase === phase); if (from.length) all(`scoreboard in ${phase}`, l => l.flags.length === 2 && l.flags.every(Boolean) && l.codes === 'RSA,NZL' && l.score === l.real && /^\d:[0-5]\d$/.test(l.clock) && l.status.length > 0, from); }
  const inPlay = looks.filter(l => l.phase === 'open'), theirs = inPlay.filter(l => l.holder >= 7);
  all('a lime ring under the player under the thumb', l => l.marks.includes('you'), inPlay);
  all('an orange ring under an opponent with the ball', l => l.marks.includes('carrier'), theirs);
  all('and none when nobody of theirs has it', l => !l.marks.includes('carrier'), looks.filter(l => l.holder < 7));
  all('the ring where the ball comes down', l => l.marks.includes('landing') === l.landing);
  all('the guide of a kick only for somebody who may kick', l => !l.marks.includes('guide') || l.phase === 'restart' || l.phase === 'open' || l.phase === 'tap');
  const named = looks.filter(l => l.plate); all('the name is that of the player under the thumb', l => l.plate.text === l.plate.want && /^\d+ [A-Z' -]+$/.test(l.plate.text), named);
  all('and stands over their head', l => Math.abs(l.plate.dx) < 2 && l.plate.dy < 0 && l.plate.dy > -14, named);
  all('the meter only for the own kick at goal', l => l.meterShown === l.aims); all('its green part is as wide as the goal', l => Math.abs(l.green - Math.min(1, 2.72 / l.meter.spread)) < 0.01, looks.filter(l => l.meterShown));
  all('no power without a kick', l => l.bar === l.power > 0); all('nothing on the buttons, on each other or off the screen', l => l.overlaps.length === 0); all('nobody is drawn with bones that were not moved', l => !l.coarse);

  // A real key makes a real kick.
  await go('?scene=live&still=1&seed=2&minutes=2&kicks=0');
  const ready = await page.evaluate(() => { const { play, advance } = window.__tl27, m = play.session.match; for (let n = 0; n < 7200; n++) { if (m.state.phase === 'open' && m.state.ball.holder >= 0 && m.buttons().main?.id === 'kick' && m.buttons().main.enabled) return true; advance(1); } return false; });
  check('the user gets the ball', ready); await page.keyboard.down('Space'); const kick = await page.evaluate(() => { window.__tl27.advance(24); window.__tl27.draw(); return window.look(); });
  check('held, the kick shows its power and its way', kick.bar && kick.power > 0.1 && kick.marks.includes('guide'), JSON.stringify({ power: kick.power, bar: kick.bar, marks: kick.marks, phase: kick.phase }));
  await page.screenshot({ path: join(out, 'game-kick.png') }); await page.keyboard.up('Space');
  const away = await page.evaluate(() => { window.__tl27.advance(40); return window.look(); }); check('let go, it flies', !away.bar && away.holder < 0, JSON.stringify({ bar: away.bar, holder: away.holder, phase: away.phase }));
  check('no errors in the page', errors.length === 0, errors.join('\n')); await close(); finish();
})().catch(e => { console.error(e); process.exit(1); });
