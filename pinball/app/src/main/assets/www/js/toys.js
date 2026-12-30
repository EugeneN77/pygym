/* ============================================================================
   TOYS. The moulded characters and models on each table, and the turret heads.
   Local space: y is up and the face looks along +z. Everything is one painted
   mesh per toy, so a toy costs one draw call.
   ========================================================================== */
import { THREE, Paint } from './gfx.js';

const sph = (r = 1, a = 22, b = 14) => new THREE.SphereGeometry(r, a, b), cyl = (r1, r0, h, n = 18) => new THREE.CylinderGeometry(r1, r0, h, n), cone = (r, h, n = 14) => new THREE.ConeGeometry(r, h, n), tor = (r, t, arc = Math.PI * 2) => new THREE.TorusGeometry(r, t, 10, 36, arc);
const mat = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
const lathe = (pts, n = 28) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), n);
const eye = (P, x, y, z, r, px = 0, py = 0) => { P.add('#ffffff', sph(r), mat(x, y, z)); P.add('#0b1022', sph(r * 0.58), mat(x + px * r, y + py * r, z + r * 0.62)); P.add('#ffffff', sph(r * 0.17, 8, 6), mat(x + (px - 0.2) * r, y + (py + 0.26) * r, z + r * 1.13)); };

const MODEL = {
  rocket(P) {
    P.add((x, y) => y > 1.05 ? '#ff7a1a' : y > -0.75 && y < -0.5 ? '#1b57c8' : '#eef4ff', lathe([[0.0001, 1.95], [0.13, 1.7], [0.27, 1.35], [0.36, 1.05], [0.42, 0.6], [0.44, 0.1], [0.42, -0.5], [0.4, -0.75], [0.36, -1.05]])); P.add('#39455e', cyl(0.24, 0.34, 0.24), mat(0, -1.15, 0)); P.add('#ff9a3c', tor(0.17, 0.045), mat(0, 0.6, 0.42)); P.add('#58c2ff', sph(0.155), mat(0, 0.6, 0.38, 0, 0, 0, 1, 1, 0.5), 1.6);
    const fin = new THREE.ExtrudeGeometry(new THREE.Shape([[0.3, 0.1], [0.62, -0.3], [0.86, -0.95], [0.84, -1.5], [0.56, -1.15], [0.3, -1]].map(q => new THREE.Vector2(...q))), { depth: 0.09, bevelEnabled: false }).translate(0, 0, -0.045); for (const a of [0.5, 2.64, 4.71]) P.add('#ff6a10', fin.clone(), mat(0, 0, 0, 0, a, 0)); P.add('#ffb040', cone(0.27, 0.95), mat(0, -1.7, 0, Math.PI), 2.4); P.add('#fff0d0', cone(0.15, 0.6), mat(0, -1.55, 0, Math.PI), 3);
  },
  globe(P) {
    P.add((x, y, z) => Math.sin(x * 3.2 + 1) + Math.sin(y * 4.1 + z * 2.4) + Math.sin(z * 3.7 + x * 2) > 0.9 ? '#58b4ff' : y > 0.94 ? '#e6f1ff' : '#1558d0', sph(1, 40, 26)); P.add('#ff8a2a', tor(1.42, 0.045), mat(0, 0, 0, 1.25, 0.3, 0), 1.5); P.add('#58b4ff', tor(1.58, 0.022), mat(0, 0, 0, 1.25, 0.3, 0), 1.8); P.add('#ffffff', sph(0.13), mat(1.3, 0.42, 0.45)); P.add('#ff8a2a', new THREE.BoxGeometry(0.55, 0.02, 0.17), mat(1.3, 0.42, 0.45, 0.4));
  },
  ringed(P) { P.add((x, y) => { const k = y * 3.1 + 5 | 0; return ['#ff5fb0', '#ffa8d4', '#e0308e', '#ff8ac8', '#ffc4e2'][k % 5]; }, sph(1, 36, 40), mat(0, 0, 0, 0.25, 0, 0.3)); for (const [r0, r1, c] of [[1.3, 1.62, '#ffd21a'], [1.66, 1.8, '#19c3d6']]) P.add(c, lathe([[r0, 0.03], [r1, 0.03], [r1, -0.03], [r0, -0.03], [r0, 0.03]], 48), mat(0, 0, 0, 0.55, 0, 0.3)); },
  astronaut(P) {
    P.add('#b9aee6', new THREE.BoxGeometry(0.95, 0.95, 0.4), mat(0, -0.05, -0.36)); P.add('#f6f4ff', new THREE.CapsuleGeometry(0.44, 0.45, 6, 18), mat(0, -0.15, 0)); P.add('#f6f4ff', sph(0.56, 28, 20), mat(0, 0.78, 0)); P.add('#ff9a1a', sph(0.46, 24, 16), mat(0, 0.78, 0.17, 0, 0, 0, 1, 0.86, 0.95), 0.5); P.add('#ff3b30', tor(0.42, 0.06), mat(0, 0.78, 0.36)); P.add('#ffd21a', new THREE.BoxGeometry(0.42, 0.28, 0.12), mat(0, -0.05, 0.42)); P.add('#ff3b30', sph(0.055), mat(-0.1, -0.05, 0.49), 1.5); P.add('#19c3d6', sph(0.055), mat(0.1, -0.05, 0.49), 1.5);
    const limb = (x, y, z, rz, l) => P.add('#f6f4ff', new THREE.CapsuleGeometry(0.17, l, 5, 12), mat(x, y, z, 0, 0, rz)); limb(-0.66, 0.36, 0.05, 0.65, 0.55); limb(0.66, -0.12, 0.05, 0.75, 0.5); limb(-0.24, -1, 0, -0.08, 0.5); limb(0.26, -1, 0, 0.12, 0.5); for (const [x, y] of [[-0.94, 0.72], [0.96, -0.4]]) P.add('#ff3b30', sph(0.2), mat(x, y, 0.05)); for (const s of [-1, 1]) P.add('#ff3b30', sph(0.24), mat(0.29 * s, -1.42, 0.08, 0, 0, 0, 1, 0.75, 1.3));
  },
  mossy(P) {
    P.add((x, y, z) => z > 0.45 && y < -0.1 ? '#d8ff8a' : Math.sin(x * 7 + 2) * Math.sin(y * 7) > 0.72 ? '#1c7a34' : '#4fd84a', sph(1, 36, 26), mat(0, -0.1, 0, 0, 0, 0, 0.98, 0.9, 0.85)); for (const [x, y, dx] of [[-0.5, 0.6, -0.26], [0, 0.72, 0], [0.5, 0.6, 0.26]]) { P.add('#2fb24a', cyl(0.09, 0.13, 0.6), mat(x + dx / 2, y + 0.26, 0, 0, 0, -dx * 1.5)); eye(P, x + dx, y + 0.66, 0.05, x ? 0.28 : 0.33, -Math.sign(x) * 0.12); }
    P.add('#5c0f28', sph(0.42), mat(0, 0.08, 0.62, 0.15, 0, 0, 1.15, 0.62, 0.62)); P.add('#ff6a8a', sph(0.24), mat(0, -0.06, 0.8, 0, 0, 0, 1, 0.5, 0.6)); for (const s of [-1, 1]) { P.add('#ffffff', cone(0.09, 0.2), mat(0.2 * s, 0.26, 0.86, Math.PI)); P.add('#2fb24a', new THREE.CapsuleGeometry(0.13, 0.3, 4, 10), mat(1.02 * s, 0.05, 0.12, 0, 0, s * 1)); P.add('#1c7a34', sph(0.3), mat(0.42 * s, -0.95, 0.24, 0, 0, 0, 1, 0.5, 1.3)); }
  },
  ember(P) {
    P.add((x, y, z) => z > 0.5 && y < -0.1 ? '#ff9a3a' : '#ff4a2a', sph(0.86, 32, 22)); const g = new THREE.IcosahedronGeometry(1, 1).attributes.position, up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), seen = new Set(); for (let i = 0; i < g.count; i++) { v.fromBufferAttribute(g, i).normalize(); const k = v.toArray().map(q => q.toFixed(2)).join(); if (seen.has(k) || (v.z > 0.55 && Math.abs(v.y) < 0.75)) continue; seen.add(k); P.add('#d0202a', cone(0.2, 0.46, 7), new THREE.Matrix4().compose(v.clone().multiplyScalar(0.98), new THREE.Quaternion().setFromUnitVectors(up, v), new THREE.Vector3(1, 1, 1))); }
    for (const s of [-1, 1]) { for (let i = 0; i < 12; i++) P.add(i % 4 > 2 ? '#e89a10' : '#ffd42a', sph(0.21 - i * 0.015, 12, 8), mat((0.48 + 0.42 * Math.sin(i * 0.13)) * s, 0.68 + i * 0.075, 0.05)); eye(P, 0.31 * s, 0.22, 0.68, 0.24, -s * 0.14, -0.1); P.add('#5a0a12', new THREE.BoxGeometry(0.46, 0.11, 0.14), mat(0.33 * s, 0.5, 0.82, 0, 0, s * 0.38)); P.add('#8f1420', sph(0.27), mat(0.36 * s, -0.86, 0.25, 0, 0, 0, 1, 0.5, 1.3)); }
    P.add('#5c0f28', sph(0.36), mat(0, -0.22, 0.62, 0, 0, 0, 1.2, 0.55, 0.62)); for (const x of [-0.24, -0.08, 0.08, 0.24]) P.add('#ffffff', cone(0.075, 0.17, 8), mat(x, -0.1, 0.85 - Math.abs(x) * 0.12, Math.PI));
  },
};
const CAST = { launch: ['rocket', 'globe'], comet: ['ringed', 'astronaut'], critter: ['mossy', 'ember'] };
/** Two models for the corners beside the arch, tipped back so they look at the player. */
export function buildToys(id, material) { return CAST[id].map((n, i) => { const P = new Paint(material); MODEL[n](P); const m = P.mesh(); m.rotation.order = 'YXZ'; m.userData = { i, k: 0 }; return m; }); }

/** Turret heads. They aim along -z and sit on the slingshot plastics, so they are modelled to be seen from above. */
export const TURRET = {
  launch(P) { P.add('#c9d6ee', sph(0.32), mat(0, 0, 0, 0, 0, 0, 1, 0.8, 1)); P.add('#ff7a1a', tor(0.32, 0.04).rotateX(Math.PI / 2)); P.add('#3f9dff', sph(0.13), mat(0, 0.23, 0.02), 2); for (const s of [-1, 1]) { P.add('#1d2536', cyl(0.085, 0.1, 0.66).rotateX(-Math.PI / 2), mat(0.24 * s, 0.05, -0.3)); P.add('#ff7a1a', cone(0.085, 0.2).rotateX(-Math.PI / 2), mat(0.24 * s, 0.05, -0.72), 0.9); } },
  comet(P) { P.add('#ff3b30', sph(0.33)); P.add('#ffd21a', tor(0.33, 0.05).rotateX(Math.PI / 2)); P.add('#19c3d6', sph(0.17), mat(0, 0.24, 0.06), 0.8); P.add('#f4f1ff', cyl(0.06, 0.12, 0.62).rotateX(-Math.PI / 2), mat(0, 0.08, -0.5)); [0.2, 0.16, 0.12].forEach((r, i) => P.add(i % 2 ? '#ff3b30' : '#ffd21a', cyl(r, r, 0.05).rotateX(-Math.PI / 2), mat(0, 0.08, -0.36 - i * 0.15))); P.add('#ff3b30', sph(0.09), mat(0, 0.08, -0.84), 1.2); },
  critter(P, side) {
    const [a, b] = side < 0 ? ['#3aa8ff', '#1560c4'] : ['#ffd42a', '#e89a10']; P.add(a, sph(0.4)); for (const s of [-1, 1]) { P.add('#ffffff', sph(0.15), mat(0.16 * s, 0.28, 0.06)); P.add('#0b1022', sph(0.09), mat(0.16 * s, 0.39, 0.03)); P.add(b, sph(0.13), mat(0.36 * s, 0, 0.16)); } if (side > 0) P.add('#ff8a1a', cone(0.1, 0.2), mat(0, 0.26, 0.28, 1.2)); else P.add('#5c0f28', sph(0.08), mat(0, 0.28, 0.27)); P.add(b, cyl(0.11, 0.14, 0.42).rotateX(-Math.PI / 2), mat(0, 0.12, -0.5)); P.add('#ffffff', tor(0.12, 0.035), mat(0, 0.12, -0.72)); P.add('#fff04d', sph(0.08), mat(0, 0.12, -0.72), 1.6);
  },
};
