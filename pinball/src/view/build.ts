import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { P } from '../table';
export const at = (x: number, y: number, h = 0) => new THREE.Vector3(x, h, -y);
type H = (x: number, y: number) => number;

/** A wall of even thickness along a polyline. */
export function wallGeo(pts: P[], half: number, height: number, base: H = () => 0) {
  const pos: number[] = [], idx: number[] = [], n = pts.length;
  pts.forEach((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], d = (u: P, v: P): P => { const l = Math.hypot(v[0] - u[0], v[1] - u[1]) || 1; return [(v[0] - u[0]) / l, (v[1] - u[1]) / l]; };
    const d0 = i ? d(a, p) : d(p, b), d1 = i < n - 1 ? d(p, b) : d0; let nx = -(d0[1] + d1[1]), ny = d0[0] + d1[0]; const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
    const m = half / Math.max(0.5, -d0[1] * nx + d0[0] * ny), y0 = base(p[0], p[1]);
    for (const [s, h] of [[1, 0], [1, height], [-1, height], [-1, 0]]) pos.push(p[0] + nx * m * s, y0 + h, -(p[1] + ny * m * s));
  });
  for (let i = 0; i < n - 1; i++) { const a = i * 4, b = a + 4; for (const [u, v] of [[0, 1], [1, 2], [2, 3]]) idx.push(a + u, a + v, b + v, a + u, b + v, b + u); }
  for (const a of [0, (n - 1) * 4]) idx.push(a, a + 1, a + 2, a, a + 2, a + 3);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  const f = g.toNonIndexed(); f.computeVertexNormals(); return f;
}
/** Round cord along a polyline. */
export function cordGeo(pts: P[], r: number, h: H, closed = false) {
  const list = closed ? [...pts, pts[0]] : pts, parts: THREE.BufferGeometry[] = [], up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < list.length; i++) {
    const a = at(list[i][0], list[i][1], h(...list[i])); const s = new THREE.SphereGeometry(r, 8, 6); s.translate(a.x, a.y, a.z); parts.push(s);
    if (i === list.length - 1) break;
    const b = at(list[i + 1][0], list[i + 1][1], h(...list[i + 1])), d = b.clone().sub(a), c = new THREE.CylinderGeometry(r, r, d.length(), 8, 1, true);
    c.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d.normalize())); c.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); parts.push(c);
  }
  return mergeGeometries(parts)!;
}
export function plateGeo(pts: P[], height: number, bevel = 0.06, hole?: P[]) {
  const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))); if (hole) s.holes.push(new THREE.Path(hole.map(([x, y]) => new THREE.Vector2(x, y))));
  const g = new THREE.ExtrudeGeometry(s, { depth: height - bevel, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 4 });
  g.rotateX(-Math.PI / 2); return g;
}
