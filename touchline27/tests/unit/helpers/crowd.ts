import * as THREE from 'three';
import { stadium } from '../../../src/config/stadium';
import { createCrowd } from '../../../src/world/crowd';
import { delay, feeling, strength, type ReactionKind } from '../../../src/world/reactions';
import { planStadium, seatsOf } from '../../../src/world/stadiumPlan';

export const plan = planStadium(27, stadium), seats = seatsOf(plan);
const sheet = new THREE.Texture();
export const crowdOf = (count: number) => createCrowd(plan, count, 27, sheet);

/** Something that happens at a place on the pitch, and what it does to the people in the stands. */
export function reaction(kind: ReactionKind, x: number, z: number) {
  let near = Infinity, far = 0;
  for (let i = 0; i < seats.length; i += 4) { const d = Math.hypot(seats[i] - x, seats[i + 2] - z); near = Math.min(near, d); far = Math.max(far, d); }
  return {
    /** Seconds until the closest or the furthest people move. */
    delayAt: (where: 'near' | 'far') => delay(where === 'near' ? near : far),
    /** Share of a team's supporters who are in the air at the height of it. The reaction is team 0's. */
    leaping: (team: 0 | 1) => { const f = feeling(kind, team === 0 ? 'for' : 'against'); return f.up * f.leap; },
    /** What is left of it so many seconds after it happened, wherever that is most. */
    activityAfter: (seconds: number) => Math.max(...[near, (near + far) / 2, far].map(d => strength(kind, seconds - delay(d), d))),
    /** The same right beside it. */
    beside: (seconds: number) => strength(kind, seconds - delay(near), near),
  };
}

/** How evenly people who sit together are spread over the beat: 0 all as one, 1 each at a moment of their own. */
export function phaseSpread(): number {
  const { mesh } = crowdOf(20000), who = mesh.geometry.getAttribute('who'), at = new THREE.Matrix4(), places = Array.from({ length: mesh.count }, (_, i) => { mesh.getMatrixAt(i, at); return at.elements.slice(12, 15); });
  let sum = 0; const groups = 40;
  for (let g = 0; g < groups; g++) {
    const [x, y, z] = places[g * 487], near = places.map((p, i) => ({ i, d: Math.hypot(p[0] - x, p[1] - y, p[2] - z) })).sort((a, b) => a.d - b.d).slice(0, 80);
    const turn = near.map(({ i }) => who.getW(i) * Math.PI * 2); sum += 1 - Math.hypot(turn.reduce((s, a) => s + Math.cos(a), 0), turn.reduce((s, a) => s + Math.sin(a), 0)) / near.length;
  }
  return sum / groups;
}
/** Draw calls for twenty thousand people. */
export function crowdDraws(): number {
  const { group } = crowdOf(20000); let draws = 0, people = 0;
  group.traverse(o => { if (o instanceof THREE.InstancedMesh && o.name === 'crowd') { draws++; people += o.count; } });
  if (people !== 20000) throw new Error(`only ${people} people`);
  return draws;
}
