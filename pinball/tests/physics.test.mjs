// Run with: node --test tests/*.mjs     (Node 22.7 or newer, no dependencies)
import test from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG, Game, BUMPER_SETS, makeInvader, makeRng } from '../app/src/main/assets/www/js/core.js';

const DT = 1 / 120;
const empty = seed => { const g = new Game(seed); g.auto = false; g.timers = []; g.aliens = []; g.form = null; g.syncHostiles(); g.world.balls = []; g.phase = 'live'; g.kickback = false; return g; };

test('soak: the autopilot never loses a ball, produces NaN or needs a rescue shove', () => {
  for (const seed of [1977, 2, 3, 4242]) {
    const g = new Game(seed); g.start(); g.auto = true;
    for (let i = 0; i < 150 * 120; i++) { g.tick(DT); for (const b of g.world.balls) assert.ok(Number.isFinite(b.x + b.y + b.vx + b.vy)); }
    assert.equal(g.lost ?? 0, 0, `seed ${seed} let a ball leave the table`);
    assert.ok((g.searches ?? 0) <= 1, `seed ${seed} needed ${g.searches} rescue shoves`);
    assert.ok(g.score > 0);
  }
});

test('the same seed replays identically, tick for tick', () => {
  const run = () => { const g = new Game(77); g.start(); g.auto = true; for (let i = 0; i < 30 * 120; i++) g.tick(DT); return [g.score, g.wave, g.world.balls.map(b => [b.x, b.y])]; };
  assert.deepEqual(run(), run());
});

test('different seeds change the bumper cluster, the invaders and the waves', () => {
  const sets = new Set(), sprites = new Set(), shapes = new Set();
  for (let s = 1; s <= 40; s++) { const g = new Game(s); sets.add(g.layout.bumperSet); sprites.add(JSON.stringify(makeInvader(makeRng(s), false))); g.wave = 1; g.nextWave(); shapes.add(g.form.shape); }
  assert.equal(sets.size, BUMPER_SETS.length); assert.ok(sprites.size > 35); assert.ok(shapes.size >= 4);
});

test('no gap between solids can trap a ball', () => {
  for (let s = 1; s <= 30; s++) { const L = new Game(s).layout, D = CONFIG.physics.ballR * 2; for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) { const a = L.bumpers[i], b = L.bumpers[j]; assert.ok(Math.hypot(a.x - b.x, a.y - b.y) - a.r - b.r > D + 0.05); } }
});

test('timed flips from either inlane reach the ramp, orbit, targets and centre', () => {
  for (const side of [-1, 1]) {
    const seen = {};
    for (let k = 0; k < 40; k++) {
      const g = empty(1977); g.world.addBall(3.57 * side, -5.2, 0, -3); let first = ''; g.on((t, d) => { if (!first && ['railIn', 'drop', 'arm', 'well', 'spinner', 'bumper'].includes(t)) first = t; if (t === 'ramp') seen.rampMade = 1; });
      const at = 0.52 + k * 0.006, f = g.flippers[side < 0 ? 0 : 1]; for (let i = 0; i < 300; i++) { const t = i * DT; f.on = t >= at && t < at + 0.2; g.tick(DT); } seen[first] = (seen[first] || 0) + 1;
    }
    for (const k of ['railIn', 'rampMade', 'spinner', 'bumper', 'well']) assert.ok(seen[k], `side ${side} cannot reach ${k}: ${JSON.stringify(seen)}`);
    assert.ok(seen.drop || seen.arm); assert.ok(seen.railIn >= 3, 'the ramp needs a timing window of at least 18 ms');
  }
});

test('plunger strength selects all three top lanes', () => {
  const lanes = new Set(); for (let p = 0.25; p <= 1; p += 0.05) { const g = empty(1977); const b = g.serve(); g.phase = 'lane'; let hit = null; g.on((t, d) => { if (t === 'lane' && hit === null) hit = d.i; }); for (let i = 0; i < 60; i++) g.tick(DT); g.launch(b, p); for (let i = 0; i < 500 && hit === null; i++) g.tick(DT); if (hit !== null) lanes.add(hit); } assert.equal(lanes.size, 3);
});
