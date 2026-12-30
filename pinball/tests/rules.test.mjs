import test from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG, Game } from '../app/src/main/assets/www/js/core.js';

const DT = 1 / 120, run = (g, s) => { for (let i = 0; i < s * 120; i++) g.tick(DT); };
const fresh = () => { const g = new Game(1977); g.start(); g.log = []; g.on((t, d) => g.log.push([t, d])); return g; };
const saw = (g, t) => g.log.some(e => e[0] === t);

test('three drop targets light the black hole, and the black hole starts a three-ball multiball', () => {
  const g = fresh(); run(g, 1); for (const s of g.layout.drops) g.onHit({ x: 0, y: 0 }, s, 9, -1, 0); assert.ok(g.lit); assert.ok(g.layout.drops.every(d => !d.on));
  g.phase = 'live'; const b = g.world.balls[0]; b.lane = false; b.x = 0; b.y = 3.55; b.vx = b.vy = 0; run(g, 5); assert.ok(saw(g, 'multiball')); assert.equal(g.world.balls.length, 3); assert.ok(g.layout.drops.every(d => d.on), 'targets reset');
});

test('three ramps fire a nova that clears the wave, and the next wave follows', () => {
  const g = fresh(); run(g, 4); const n = g.aliens.length; assert.ok(n > 0); g.phase = 'live'; for (let i = 0; i < 3; i++) g.rampDone({ rail: g.layout.rails[i % 2], x: 0, y: 5 }); run(g, 2); assert.ok(saw(g, 'nova')); assert.equal(g.aliens.length, 0); assert.ok(saw(g, 'waveClear')); run(g, 3); assert.equal(g.wave, 2); assert.ok(g.aliens.length > 0);
});

test('every fourth wave is a mothership whose shield must break before it takes damage', () => {
  const g = fresh(); g.timers = []; g.aliens = []; g.wave = CONFIG.rules.bossEvery - 1; g.nextWave(); assert.ok(g.boss); run(g, 4); const hp = g.boss.hp, ball = { x: 0, y: 0, vx: 0, vy: 20 };
  g.onHostile(ball, g.boss, 0, -1, 0); assert.equal(g.boss.hp, hp, 'shield absorbs the ball'); for (const s of g.layout.drops) g.onHit(ball, s, 9, -1, 0); assert.equal(g.boss.shielded, false); g.damage(g.boss, 9999, 'ball'); assert.equal(g.boss, null); assert.equal(g.extra, 1); assert.ok(saw(g, 'bossDown'));
});

test('losing all shield power stuns the flippers, then they reboot', () => {
  const g = fresh(); g.phase = 'live'; for (let i = 0; i < 30 && !g.stun; i++) g.hurtShield(CONFIG.rules.boltDamage, 0, -8); assert.ok(g.stun > 0); g.flip(-1, true); run(g, 0.2); assert.ok(g.flippers[0].ang < 0, 'dead flipper stays down'); run(g, CONFIG.rules.stunTime + 0.2); assert.equal(g.flippers[0].power, 1); assert.equal(g.shield >= CONFIG.rules.shieldReboot - 20, true);
});

test('ball save relaunches once armed, later drains cost a ball, and the third ends the game', () => {
  const g = fresh(); g.timers = []; g.aliens = []; const drain = () => { const b = g.world.balls[0]; b.lane = false; b.x = 0; b.y = -11.3; b.vx = 0; b.vy = -5; g.tick(DT); };
  g.phase = 'live'; g.save = 5; drain(); assert.ok(saw(g, 'saved')); assert.equal(g.ball, 1); for (let i = 0; i < 3; i++) { g.save = 0; g.phase = 'live'; drain(); run(g, 3); } assert.equal(g.mode, 'over');
});

test('nudging too much tilts and forfeits the bonus', () => { const g = fresh(); g.phase = 'live'; for (let i = 0; i < 5; i++) g.nudge(1, 0); assert.ok(g.tilted); assert.ok(g.flippers.every(f => f.power === 0)); });

test('turrets spend energy only when there is something to shoot', () => { const g = fresh(); g.timers = []; g.aliens = []; const e = g.energy; g.fire(); assert.equal(g.energy, e); g.nextWave(); run(g, 3); g.cool = 0; g.fire(); assert.equal(g.energy, e - 1); assert.equal(g.bolts.length, 2); });
