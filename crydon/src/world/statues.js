import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { GeoBuilder, SDF, surfaceNets } from '../core/geo.js';
import { noise3, clamp, smooth, TAU } from '../core/rng.js';
import { Scatter, place } from './scatter.js';

const { smin, capsule, ellipsoid, box } = SDF;

/**
 * Hooded saints modelled as signed distance fields and polygonised with surface nets.
 * Figure space is 4 units tall. A pose is a list of arm joints plus a prop, so new
 * statues are data, not code.
 */
const POSES = {
  vigil:   { bow: 0.16, arms: [[[0.52, 2.72, 0.02], [0.60, 2.05, 0.30], [0.10, 1.95, 0.62]], [[-0.52, 2.72, 0.02], [-0.60, 2.05, 0.30], [-0.08, 2.02, 0.64]]], sword: true },
  mourner: { bow: 0.42, arms: [[[0.50, 2.70, 0.06], [0.56, 2.15, 0.44], [0.13, 2.80, 0.56]], [[-0.50, 2.70, 0.06], [-0.56, 2.15, 0.44], [-0.13, 2.78, 0.56]]] },
  bearer:  { bow: -0.06, arms: [[[0.52, 2.74, 0], [0.92, 3.05, 0.30], [0.86, 3.72, 0.50]], [[-0.52, 2.72, 0.02], [-0.66, 2.05, 0.18], [-0.16, 2.02, 0.56]]], lamp: true, book: true },
  penitent:{ bow: 0.26, arms: [[[0.50, 2.70, 0.04], [0.60, 2.02, 0.22], [0.05, 2.42, 0.60]], [[-0.50, 2.70, 0.04], [-0.60, 2.02, 0.22], [-0.05, 2.42, 0.60]]], mask: true },
};

function figure(pose, seed, damage) {
  const hz = pose.bow, hy = 3.42 - Math.abs(hz) * 0.25, lost = damage > 0.62, hand = damage > 0.4;
  return (x, y, z) => {
    if (y < -0.1) return 1;
    const a = Math.atan2(z, x), t = clamp(y / 2.8), fold = smooth(2.7, 1.2, y);
    // robe: tapering column whose radius is modulated into pleats that deepen to the hem
    let R = 0.40 + 0.40 * Math.pow(1 - t, 1.25) + fold * (0.050 * Math.sin(a * 9 + y * 0.6 + seed) + 0.026 * Math.sin(a * 21 - y * 1.1)) + 0.03 * smooth(0.5, 0, y);
    let d = Math.max((Math.hypot(x * 0.96, z * 1.18) - R) * 0.82, y - 2.8);
    d = smin(d, ellipsoid(x, y, z, [0, 2.55, 0], [0.56, 0.46, 0.36]), 0.22);
    // mantle hanging from the shoulders, open down the front
    const mr = 0.60 + 0.24 * (1 - t) + 0.035 * Math.sin(a * 13 + seed * 2), shell = Math.max(Math.abs(Math.hypot(x * 0.95, (z + 0.06) * 1.2) - mr) - 0.035, y - 2.62, 0.55 - y, z - 0.18 - 0.25 * Math.abs(x));
    d = smin(d, shell * 0.8, 0.10);
    // hood with a hollow for the face
    if (!lost) {
      let h = smin(ellipsoid(x, y, z, [0, hy, hz * 0.5 - 0.02], [0.30, 0.37, 0.34]), capsule(x, y, z, [0, 2.75, -0.05], [0, hy - 0.1, hz * 0.4 - 0.05], 0.30, 0.26), 0.16);
      h = smin(h, capsule(x, y, z, [0, hy + 0.12, hz * 0.5 - 0.16], [0, hy - 0.02, hz * 0.5 - 0.48], 0.17, 0.06), 0.14);
      h = Math.max(h, -ellipsoid(x, y, z, [0, hy - 0.05, hz * 0.5 + 0.30], [0.19, 0.27, 0.24]));
      h = smin(h, ellipsoid(x, y, z, [0, hy - 0.06, hz * 0.5 + 0.06], [0.16, 0.22, 0.18]), 0.03);
      h = Math.min(h, capsule(x, y, z, [0, hy - 0.02, hz * 0.5 + 0.20], [0, hy - 0.09, hz * 0.5 + 0.27], 0.035));
      if (pose.mask) h = Math.min(h, capsule(x, y, z, [0, hy - 0.16, hz * 0.5 + 0.18], [0, hy - 0.24, hz * 0.5 + 0.40], 0.10), capsule(Math.abs(x), y, z, [0.085, hy + 0.02, hz * 0.5 + 0.16], [0.09, hy + 0.02, hz * 0.5 + 0.25], 0.062));
      d = smin(d, h, 0.10);
    } else d = Math.min(d, capsule(x, y, z, [0, 2.8, 0], [0.03, 3.02 + 0.08 * noise3(x * 9, z * 9, 2), 0.02], 0.17));
    pose.arms.forEach(([s, e, w], i) => {
      if (hand && i === 0) { d = smin(d, capsule(x, y, z, s, [s[0] + (e[0] - s[0]) * 0.7, s[1] + (e[1] - s[1]) * 0.7, s[2] + (e[2] - s[2]) * 0.7], 0.2, 0.15), 0.12); return; }
      d = smin(d, capsule(x, y, z, s, e, 0.20, 0.15), 0.12);
      const pl = 0.016 * Math.sin(y * 26 + x * 15); d = smin(d, capsule(x, y, z, e, [w[0] * 0.75 + e[0] * 0.25, w[1] * 0.75 + e[1] * 0.25, w[2] * 0.75 + e[2] * 0.25], 0.14, 0.19) + pl, 0.08);
      d = smin(d, capsule(x, y, z, w, [w[0] * 0.8, w[1] + 0.12, w[2] + 0.02], 0.075, 0.06), 0.04);
    });
    if (pose.sword) d = Math.min(d, box(x, y, z, [0, 0.98, 0.70], [0.085, 0.98, 0.028], 0.01), box(x, y, z, [0, 1.93, 0.70], [0.36, 0.045, 0.05], 0.02), capsule(x, y, z, [0, 1.95, 0.70], [0, 2.30, 0.68], 0.042), ellipsoid(x, y, z, [0, 2.36, 0.68], [0.075, 0.075, 0.075]));
    if (pose.lamp && !hand) d = Math.min(d, box(x, y, z, [0.86, 3.42, 0.62], [0.12, 0.2, 0.12], 0.03), capsule(x, y, z, [0.86, 3.62, 0.62], [0.86, 3.8, 0.56], 0.03));
    if (pose.book) d = Math.min(d, box(x, y, z, [-0.14, 2.14, 0.62], [0.24, 0.30, 0.06], 0.02));
    d = Math.min(d, Math.max(Math.hypot(x, z) - 0.92, y - 0.12));                          // plinth disc
    return d + 0.012 * noise3(x * 7 + seed, y * 7, z * 7);                                 // weather loss
  };
}

export function buildStatues(rng, S, mats, col, props, ground) {
  const kinds = Object.keys(POSES), group = new THREE.Group(), plinth = new GeoBuilder(), lists = {}; group.name = 'statues';
  const uv = (g) => { const b = new GeoBuilder(); b.add(g, { project: true }); g.dispose(); return b.build(); };
  const geos = {}, scatters = [];
  for (const k of kinds) {
    const f = figure(POSES[k], rng.range(0, 50), k === 'vigil' ? 0 : rng.next()), lo = [-1.2, -0.05, -1.2], hi = [1.25, 4.1, 1.2];
    geos[k] = [uv(surfaceNets(f, lo, hi, 0.044)), uv(surfaceNets(f, lo, hi, 0.11))]; lists[k] = [];
  }
  const n = CONFIG.courtyard.statuesPerSide, k0 = CONFIG.courtyard.statueHeight / 4;
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) {
    const x = s * 11.5, z = S.court.z0 + 12 + (i * (S.court.z1 - S.court.z0 - 20)) / Math.max(1, n - 1), y = ground(x, z), lean = rng.chance(0.4) ? rng.range(0.04, 0.13) * rng.sign() : 0;
    const ph = 2.6; plinth.push(x, y - 0.6, z, 0, lean * 0.6, lean); plinth.box(0, 0, 0, 5.4, 0.9, 5.4).box(0, 0.9, 0, 4.8, 0.35, 4.8, 0.9).box(0, 1.25, 0, 4.1, 1.4, 4.1).box(0, ph, 0, 4.7, 0.3, 4.7).box(0, ph + 0.3, 0, 4.3, 0.2, 4.3, 0.92);
    for (const f of [0, 1, 2, 3]) plinth.within([0, 0, 0, f * Math.PI / 2], () => { for (const o of [-1.25, 0, 1.25]) plinth.box(o, 1.35, 2.08, 0.9, 1.05, 0.12, 0.8); });
    const m = plinth.m.clone(); plinth.pop();
    lists[rng.pick(kinds)].push(m.multiply(place(0, ph + 0.45, 0, -s * Math.PI / 2 + s * 0.35 + rng.range(-0.1, 0.1), k0)));
    col.box(x, z, 2.7, 2.7, 0, y + 12);
  }
  for (const [x, y, z, ry, s] of props.niches) lists[rng.pick(kinds)].push(place(x, y, z, ry, s * 0.62));
  lists.vigil.push(place(0, S.floorY + 0.4, S.naveEnd - 4.9, 0, 3.0));                      // the Last Saint, in the apse
  for (const k of kinds) if (lists[k].length) scatters.push(new Scatter(`statue:${k}`, lists[k], 2.4, [{ parts: [[geos[k][0], mats.statue]], dist: 38 }, { parts: [[geos[k][1], mats.statue]], dist: 900 }], { height: 2, occlude: false }));
  for (const sc of scatters) group.add(sc.group);
  const pm = new THREE.Mesh(plinth.build(), mats.trim); pm.castShadow = pm.receiveShadow = true; group.add(pm);
  return { group, scatters };
}

/** Pinnacles and crockets: two small carved pieces repeated several hundred times. */
export function buildOrnament(props, mats) {
  const p = new GeoBuilder(); p.box(0, 0, 0, 1.15, 0.25, 1.15); p.box(0, 0.25, 0, 0.9, 1.7, 0.9);
  for (let f = 0; f < 4; f++) p.within([0, 0, 0, f * Math.PI / 2], () => { p.box(0, 0.4, 0.46, 0.42, 1.2, 0.1, 0.9); p.face([[-0.52, 1.9, 0.5], [0.52, 1.9, 0.5], [0, 2.7, 0.44]]); });
  p.box(0, 1.95, 0, 1.12, 0.14, 1.12); p.box(0, 2.05, 0, 0.92, 3.1, 0.92, 0.06);
  for (let k = 0; k < 4; k++) for (let f = 0; f < 4; f++) { const r = 0.46 * (1 - k / 4.6) * 1.25; p.within([Math.cos(f * TAU / 4 + 0.785) * r * 1.2, 2.3 + k * 0.62, Math.sin(f * TAU / 4 + 0.785) * r * 1.2, -f * TAU / 4 - 0.785], () => p.box(0, 0, 0, 0.26, 0.2, 0.16, 1.4)); }
  p.box(0, 5.1, 0, 0.16, 0.3, 0.16, 2.2); p.box(0, 5.4, 0, 0.36, 0.28, 0.36, 0.3);
  const c = new GeoBuilder(); c.box(0.02, -0.15, 0, 0.2, 0.32, 0.2, 1.3); c.within([0.12, 0.12, 0, 0, 0, -0.7], () => c.box(0, 0, 0, 0.3, 0.28, 0.34, 0.5)); c.within([0.3, 0.2, 0, 0, 0, 0.5], () => c.box(0, 0, 0, 0.16, 0.2, 0.26, 0.6));
  const c2 = new GeoBuilder(); c2.box(0.1, -0.15, 0, 0.36, 0.6, 0.26, 0.6);
  return [
    new Scatter('pinnacles', props.pinnacles, 3.4, [{ parts: [[p.build(), mats.trim]], dist: 900 }], { height: 2.7, occlude: false }),
    new Scatter('crockets', props.crockets, 0.6, [{ parts: [[c.build(), mats.trim]], dist: 45 }, { parts: [[c2.build(), mats.trim]], dist: 260 }], { occlude: false }),
  ];
}
