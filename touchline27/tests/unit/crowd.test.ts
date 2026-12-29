import * as THREE from 'three';
import { expect, test } from 'vitest';
import { kitsFor } from '../../src/render/kits';
import { REACTION_KINDS } from '../../src/world/reactions';
import { crowdDraws, crowdOf, phaseSpread, reaction } from './helpers/crowd';

test('a reaction starts nearest the action and spreads', () => { const r = reaction('try', 30, -50); expect(r.delayAt('near')).toBeLessThan(0.3); expect(r.delayAt('far')).toBeGreaterThan(2); });
test('one side cheers, the other sinks', () => { const r = reaction('try', 0, -50); expect(r.leaping(0)).toBeGreaterThan(0.6); expect(r.leaping(1)).toBeLessThan(0.05); });
test('it settles again', () => expect(reaction('try', 0, -50).activityAfter(10)).toBeLessThan(0.1));
test('neighbours never move in step', () => expect(phaseSpread()).toBeGreaterThan(0.8));
test('twenty thousand people are still one draw call', () => expect(crowdDraws()).toBe(1));

test('everything that can happen gets a reaction that is over in half a minute', () => {
  for (const kind of REACTION_KINDS) { const r = reaction(kind, 20, -30); expect(r.beside(1.5), kind).toBeGreaterThan(0.5); expect(r.activityAfter(30), kind).toBe(0); }
});
test('a big hit is for those who sit nearby', () => { const far = reaction('hit', 34, 0); expect(far.beside(1)).toBeGreaterThan(0.5); expect(reaction('hit', 0, 0).beside(1)).toBeLessThan(far.beside(1)); });
test('most supporters are the user\'s, in the colours of whichever nation that is, and the others sit together', () => {
  const crowd = crowdOf(20000), who = crowd.mesh.geometry.getAttribute('who'), colour = new THREE.Color(), at = new THREE.Matrix4();
  for (const [us, them] of [['RSA', 'NZL'], ['NZL', 'RSA'], ['JPN', 'GEO']] as const) {
    const kits = kitsFor(us, them); crowd.setSides(kits);
    const count = [0, 0, 0], away = { north: 0, south: 0 }; let shirts = 0;
    for (let i = 0; i < crowd.mesh.count; i++) {
      const side = who.getZ(i); count[side]++; if (side === 2) continue;
      crowd.mesh.getColorAt(i, colour); crowd.mesh.getMatrixAt(i, at); if (side === 1) away[at.elements[14] < 0 ? 'north' : 'south']++;
      const kit = kits[side], like = (hex: string) => { const c = new THREE.Color(hex), k = Math.hypot(colour.r, colour.g, colour.b) / Math.hypot(c.r, c.g, c.b); return Math.abs(colour.r - c.r * k) + Math.abs(colour.g - c.g * k) + Math.abs(colour.b - c.b * k) < 1e-3; };
      if (like(kit.shirt) || like(kit.accent)) shirts++;
    }
    expect(count[0]).toBeGreaterThan(count[1] * 1.5); expect(count[1]).toBeGreaterThan(2500); expect(count[2]).toBeGreaterThan(4000);
    expect(shirts).toBe(count[0] + count[1]); expect(Math.max(away.north, away.south) / count[1]).toBeGreaterThan(0.65);
  }
});
test('both nations have flags in the stands, and they are one draw call more', () => {
  const { group, flags } = crowdOf(20000), who = flags.geometry.getAttribute('who'); let mine = 0;
  for (let i = 0; i < flags.count; i++) if (who.getZ(i) === 0) mine++;
  expect(flags.count).toBeGreaterThan(100); expect(mine).toBeGreaterThan(40); expect(flags.count - mine).toBeGreaterThan(20); expect(group.children).toHaveLength(2);
  expect(flags.count * flags.geometry.getIndex()!.count / 3).toBeLessThan(20000);
});
test('reacting makes nothing new, and the oldest of four reactions gives way', () => {
  const crowd = crowdOf(500); crowd.update(100);
  const before = crowd.reactions.map(r => r); for (let i = 0; i < 6; i++) { crowd.react('kick', i, -i, 0); crowd.update(100 + i); }
  expect(crowd.reactions.every((r, i) => r === before[i])).toBe(true); expect(crowd.reactions.map(r => r.x).sort()).toEqual([2, 3, 4, 5]);
});
test('a reaction can wait for the ball to come down', () => { const crowd = crowdOf(500); crowd.update(50); crowd.react('try', 1, 2, 1, 0.8); expect(crowd.reactions.some(r => Math.abs(r.z - 50.8) < 1e-6)).toBe(true); });
