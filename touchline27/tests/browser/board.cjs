// Plays a match of one minute with the keyboard, on the board that shows it from above, and saves a picture of every phase into out/board/ for a person to look at.
// Usage: node tests/browser/board.cjs [easy|medium|hard|expert] [every], where `every` also saves one every so many seconds.
const { mkdirSync, rmSync } = require('node:fs');
const { join } = require('node:path');
const { open, check, finish, out } = require('./helpers.cjs');

const level = ['easy', 'medium', 'hard', 'expert'].includes(process.argv[2]) ? process.argv[2] : 'medium', every = Number(process.argv[3]) || 0, SPEED = 2;
const folder = join(out, 'board', level);

/** Which way the arrow keys go to get from one place to another. */
const arrows = (dx, dz) => [dx > 0.4 && 'ArrowRight', dx < -0.4 && 'ArrowLeft', dz < -0.4 && 'ArrowUp', dz > 0.4 && 'ArrowDown'].filter(Boolean);

(async () => {
  rmSync(folder, { recursive: true, force: true }); mkdirSync(folder, { recursive: true });
  const { page, errors, go, close } = await open({ width: 900, height: 1080 });
  await go(`?scene=board&minutes=1&seed=4&level=${level}&speed=${SPEED}`);
  const see = () => page.evaluate(() => window.__tl27.board()), held = new Set(), seen = new Map(), used = {}, started = Date.now();
  const hold = async keys => { for (const k of [...held]) if (!keys.includes(k)) { held.delete(k); await page.keyboard.up(k); } for (const k of keys) if (!held.has(k)) { held.add(k); await page.keyboard.down(k); } };
  const tap = async (key, what) => { used[what] = (used[what] ?? 0) + 1; await page.keyboard.press(key, { delay: 40 }); };
  let now = await see(), shot = 0, after = null, carrier = -1, carries = 0;
  check('the board shows a match before the kick-off', now.phase === 'restart' && now.clock === 30, JSON.stringify({ phase: now.phase, clock: now.clock }));
  while (now.phase !== 'fullTime' && Date.now() - started < 240_000 / SPEED) {
    if (!seen.has(now.phase)) { seen.set(now.phase, now.time); after = now.phase; }
    // A moment later there is more to see than in the first picture of a phase.
    if (after === now.phase && now.time - seen.get(after) > 0.35) { await page.screenshot({ path: join(folder, `${seen.size}-${after}.png`) }); after = null; }
    if (every && now.time - shot > every) { shot = now.time; await page.screenshot({ path: join(folder, `t${String(Math.round(now.time)).padStart(3, '0')}.png`) }); }
    const { main, left, right } = now.buttons, me = now.me;
    if (now.ours && now.phase === 'open') {
      // Every other carrier passes before they are caught, and the rest go into the tackle.
      if (now.holder !== carrier) { carrier = now.holder; carries++; }
      await hold(['ArrowUp', ...(now.gap && now.gap.near < 6 ? [now.gap.side < 0 ? 'ArrowRight' : 'ArrowLeft'] : [])]);
      if (carries % 2 === 0 && now.gap && now.gap.near < 4) { if (left?.enabled) await tap('q', left.id); else if (right?.enabled) await tap('e', right.id); }
    } else if (now.phase === 'open' || now.phase === 'tackle') await hold(arrows(now.ball.x - me.x, now.ball.z - me.z)); else await hold([]);
    if (main?.enabled && main.id !== 'kick' && (main.id !== 'convert' || now.error < 1.2) && (main.id !== 'tackle' || now.away < 2)) await tap(' ', main.id);
    await page.waitForTimeout(25); now = await see();
  }
  await hold([]); await page.waitForTimeout(200); await page.screenshot({ path: join(folder, `${seen.size + 1}-fullTime.png`) });
  check('it gets to full time', now.phase === 'fullTime', `${now.phase} after ${now.time.toFixed(0)} s, ${now.score.join('–')}`);
  check('it goes through the phases of a match', ['restart', 'open', 'tackle', 'ruck', 'halfTime'].every(p => seen.has(p)), [...seen.keys()].join());
  check('the keys do what the buttons say', used.kickOff > 0 && Object.keys(used).length >= 3, JSON.stringify(used));
  check('it runs at the speed that was asked for', Math.abs(now.time / ((Date.now() - started) / 1000) / SPEED - 1) < 0.35, `${(now.time / ((Date.now() - started) / 1000)).toFixed(2)}`);
  const end = now.time; await page.keyboard.press('Enter'); await page.waitForTimeout(400); now = await see(); check('Enter starts another match', now.time < end && now.phase !== 'fullTime', `${now.phase} at ${now.time.toFixed(1)}`);
  await page.keyboard.press('p'); const paused = (await see()).time; await page.waitForTimeout(300); check('P holds still', (await see()).time === paused);
  check('no errors on the board', errors.length === 0, errors.slice(0, 2).join('\n'));
  await close(); finish();
})().catch(e => { console.error(e); process.exit(1); });
