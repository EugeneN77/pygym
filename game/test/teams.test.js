import test from 'node:test';
import assert from 'node:assert/strict';
import { TEAMS, pickKits, colorDistance } from '../src/data/teams.js';

test('24 nations, each with shirts 1-15 and one captain', () => {
  assert.equal(TEAMS.length, 24); assert.equal(new Set(TEAMS.flatMap(t => t.players.map(p => p.name))).size, 360);
  for (const t of TEAMS) {
    assert.deepEqual(t.players.map(p => p.no), [...Array(15)].map((_, i) => i + 1), t.id);
    assert.equal(t.players.filter(p => p.captain).length, 1, t.id);
    for (const p of t.players) {
      assert.ok(p.cm > 160 && p.cm < 212 && p.kg > 70 && p.kg < 150, p.name);
      assert.ok(p.kmh > 26 && p.kmh < 41 && p.last, p.name); for (const k of ['quick', 'power', 'hands', 'tackle', 'boot', 'goal']) assert.ok(p[k] >= .05 && p[k] <= 1, `${p.name} ${k} ${p[k]}`);
    }
  }
});

test('surnames keep their particles', () => {
  const all = TEAMS.flatMap(t => t.players.map(p => p.last));
  for (const n of ['de Allende', 'van der Flier', 'du Toit', 'Di Bartolomeo', 'Dupont', 'da Cunha', 'den Hoedt', 'Vunipola']) assert.ok(all.includes(n), n);
});

test('no kit clash in any fixture', () => {
  for (const a of TEAMS) for (const b of TEAMS) if (a !== b) {
    const [x, y] = pickKits(a, b);
    const s = k => k.style === 'hoops' ? k.main : k.main;
    assert.ok(colorDistance(s(x), s(y)) > .3, `${a.id} v ${b.id}`);
  }
});
