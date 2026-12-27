import * as THREE from 'three';

const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _nm = new THREE.Matrix3();
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();

/**
 * Accumulates geometry from many primitives into one buffer (one draw call).
 *
 * Conventions: a matrix stack positions primitives; `tint` is written to the vertex
 * colour and multiplies albedo, which doubles as cheap baked occlusion. Masonry UVs are
 * box-projected in world metres so the block courses line up across separate pieces.
 */
export class GeoBuilder {
  constructor() {
    this.pos = []; this.nrm = []; this.uv = []; this.col = []; this.idx = [];
    this.stack = [new THREE.Matrix4()];
    this.tint = [1, 1, 1];
    this.extra = null;            // optional per-vertex scalar (wind sway weight)
    this.sway = 0;
  }
  get m() { return this.stack[this.stack.length - 1]; }
  get count() { return this.pos.length / 3; }
  push(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = 1) {
    const sc = typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s);
    const l = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), sc);
    this.stack.push(this.m.clone().multiply(l));
    return this;
  }
  pushMatrix(m) { this.stack.push(this.m.clone().multiply(m)); return this; }
  pop() { this.stack.pop(); return this; }
  within(args, fn) { this.push(...args); fn(); this.pop(); return this; }

  vert(x, y, z, nx, ny, nz, u, v) {
    _v.set(x, y, z).applyMatrix4(this.m);
    _nm.setFromMatrix4(this.m);                       // scales here are near-uniform
    _n.set(nx, ny, nz).applyMatrix3(_nm).normalize();
    this.pos.push(_v.x, _v.y, _v.z); this.nrm.push(_n.x, _n.y, _n.z);
    this.uv.push(u, v); this.col.push(...this.tint);
    if (this.extra) this.extra.push(this.sway);
    return this.count - 1;
  }
  tri(a, b, c) { this.idx.push(a, b, c); }
  quadIdx(a, b, c, d) { this.idx.push(a, b, c, a, c, d); }

  /** Flat polygon (3 or 4 points, CCW) with box-projected UVs. */
  face(pts, uvs) {
    _a.fromArray(pts[0]); _b.fromArray(pts[1]).sub(_a); _c.fromArray(pts[2]).sub(_a);
    const n = _b.cross(_c).normalize().clone();
    const base = this.count;
    pts.forEach((p, i) => {
      const k = this.vert(p[0], p[1], p[2], n.x, n.y, n.z, 0, 0);
      if (uvs) { this.uv[k * 2] = uvs[i][0]; this.uv[k * 2 + 1] = uvs[i][1]; } else this.project(k);
    });
    for (let i = 1; i < pts.length - 1; i++) this.tri(base, base + i, base + i + 1);
  }
  /** Box projection along the dominant world axis of the vertex normal. */
  project(k) {
    const x = this.pos[k * 3], y = this.pos[k * 3 + 1], z = this.pos[k * 3 + 2];
    const nx = Math.abs(this.nrm[k * 3]), ny = Math.abs(this.nrm[k * 3 + 1]), nz = Math.abs(this.nrm[k * 3 + 2]);
    let u, v;
    if (ny > nx && ny > nz) { u = x; v = z; } else if (nx > nz) { u = z; v = y; } else { u = x; v = y; }
    this.uv[k * 2] = u; this.uv[k * 2 + 1] = v;
  }

  /** Box centred in x/z with its base at y. `top` scales the upper face (taper / slope). */
  box(x, y, z, sx, sy, sz, top = 1, topZ = top) {
    const a = sx / 2, c = sz / 2, A = a * top, C = c * topZ, Y = y + sy;
    const p = [[x - a, y, z - c], [x + a, y, z - c], [x + a, y, z + c], [x - a, y, z + c],
      [x - A, Y, z - C], [x + A, Y, z - C], [x + A, Y, z + C], [x - A, Y, z + C]];
    for (const f of [[3, 2, 6, 7], [1, 0, 4, 5], [2, 1, 5, 6], [0, 3, 7, 4], [7, 6, 5, 4], [0, 1, 2, 3]])
      this.face(f.map((i) => p[i]));
    return this;
  }

  /** Append any THREE geometry through the current matrix. */
  add(g, { project = false, uvScale = 1 } = {}) {
    const P = g.attributes.position, N = g.attributes.normal, T = g.attributes.uv, base = this.count;
    for (let i = 0; i < P.count; i++) {
      const k = this.vert(P.getX(i), P.getY(i), P.getZ(i), N.getX(i), N.getY(i), N.getZ(i),
        T ? T.getX(i) * uvScale : 0, T ? T.getY(i) * uvScale : 0);
      if (project) this.project(k);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.idx.push(base + g.index.getX(i));
    else for (let i = 0; i < P.count; i++) this.idx.push(base + i);
    return this;
  }

  /** Extrude a 2D shape (with holes) lying in XY by `depth`, centred on z = 0. */
  panel(shape, depth, curveSegments = 7) {
    const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments });
    g.translate(0, 0, -depth / 2);
    this.add(g, { project: true });
    g.dispose();
    return this;
  }

  /**
   * Sweep a closed 2D profile along a 3D path. `side` fixes the profile's first axis so
   * mouldings never twist. The second axis is tangent x side.
   */
  sweep(path, profile, side, { closed = false, scale = null, smoothN = true } = {}) {
    const S = new THREE.Vector3(...side).normalize(), T = new THREE.Vector3(), B = new THREE.Vector3(), A = new THREE.Vector3();
    // square bars keep hard arrises: split each corner into two vertices, one per face
    let faceN = null;
    if (profile.length === 4) {
      const P = [], N = [];
      for (let i = 0; i < 4; i++) { const p = profile[i], q = profile[(i + 1) % 4], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, nn = [(q[1] - p[1]) / l, -(q[0] - p[0]) / l]; P.push(p, q); N.push(nn, nn); }
      profile = P; faceN = N;
    }
    const n = path.length, m = profile.length, base = this.count;
    // 2D profile normals, averaged per vertex on round mouldings
    const pn = faceN ?? profile.map((p, i) => {
      const q = profile[(i + 1) % m], o = profile[(i - 1 + m) % m];
      const nx = q[1] - o[1], ny = -(q[0] - o[0]), l = Math.hypot(nx, ny) || 1;
      return [nx / l, ny / l];
    });
    let len = 0;
    for (let i = 0; i < n; i++) {
      const p = path[i], q = closed ? path[(i + 1) % n] : path[Math.min(i + 1, n - 1)];
      const o = closed ? path[(i - 1 + n) % n] : path[Math.max(i - 1, 0)];
      T.set(q[0] - o[0], q[1] - o[1], q[2] - o[2]).normalize();
      B.crossVectors(T, S).normalize(); A.crossVectors(B, T).normalize();
      if (i) len += Math.hypot(p[0] - path[i - 1][0], p[1] - path[i - 1][1], p[2] - path[i - 1][2]);
      const s = scale ? scale(i / (n - 1)) : 1;
      let around = 0;
      for (let j = 0; j <= m; j++) {
        const jj = j % m, [a, b] = profile[jj], [na, nb] = pn[jj];
        if (j) around += Math.hypot(a - profile[j - 1][0], b - profile[j - 1][1]);
        this.vert(p[0] + (A.x * a + B.x * b) * s, p[1] + (A.y * a + B.y * b) * s, p[2] + (A.z * a + B.z * b) * s,
          A.x * na + B.x * nb, A.y * na + B.y * nb, A.z * na + B.z * nb, around, len);
      }
    }
    const rows = closed ? n : n - 1;
    for (let i = 0; i < rows; i++) for (let j = 0; j < m; j++) {
      const a = base + i * (m + 1) + j, b = base + ((i + 1) % n) * (m + 1) + j;
      this.quadIdx(a, a + 1, b + 1, b);
    }
    return this;
  }

  /**
   * Generalised cylinder: rings[i] = {c:[x,y,z], r | rx,rz, t(tangent, optional)} with an
   * optional radius function shape(theta, i) for buttress roots, clustered piers, folds.
   */
  loft(rings, seg, shape = null, { uvU = 1, cap = false, vScale = 1, tintFn = null, swayFn = null } = {}) {
    const base = this.count, T = new THREE.Vector3(), X = new THREE.Vector3(), Z = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    let len = 0; const P = [];
    X.set(1, 0, 0);
    rings.forEach((r, i) => {
      const q = rings[Math.min(i + 1, rings.length - 1)].c, o = rings[Math.max(i - 1, 0)].c;
      T.set(q[0] - o[0], q[1] - o[1], q[2] - o[2]).normalize();
      // parallel transport of X keeps the tube from twisting
      X.addScaledVector(T, -X.dot(T));
      if (X.lengthSq() < 1e-6) X.crossVectors(T, up);
      X.normalize(); Z.crossVectors(X, T);
      if (i) len += Math.hypot(r.c[0] - rings[i - 1].c[0], r.c[1] - rings[i - 1].c[1], r.c[2] - rings[i - 1].c[2]);
      const row = [];
      for (let j = 0; j <= seg; j++) {
        const th = (j / seg) * Math.PI * 2, k = shape ? shape(th, i) : 1;
        const cx = Math.cos(th) * (r.rx ?? r.r) * k, cz = Math.sin(th) * (r.rz ?? r.r) * k;
        row.push(new THREE.Vector3(r.c[0] + X.x * cx + Z.x * cz, r.c[1] + X.y * cx + Z.y * cz, r.c[2] + X.z * cx + Z.z * cz));
      }
      row.v = len; P.push(row);
    });
    const du = new THREE.Vector3(), dv = new THREE.Vector3();
    P.forEach((row, i) => {
      if (tintFn) this.tint = tintFn(i);
      if (swayFn) this.sway = swayFn(i);
      const circ = Math.PI * 2 * Math.max(rings[i].rx ?? rings[i].r, 0.02);
      const uR = Math.max(1, Math.round(circ / uvU)) * 1;   // integer wraps -> no seam
      for (let j = 0; j <= seg; j++) {
        du.subVectors(row[(j + 1) % seg === 0 ? seg : (j + 1) % seg], row[(j - 1 + seg) % seg]);
        dv.subVectors(P[Math.min(i + 1, P.length - 1)][j], P[Math.max(i - 1, 0)][j]);
        du.cross(dv).normalize();
        // orient outward
        _c.set(row[j].x - rings[i].c[0], row[j].y - rings[i].c[1], row[j].z - rings[i].c[2]);
        if (du.dot(_c) < 0) du.negate();
        if (du.lengthSq() < 0.5) du.copy(_c).normalize();
        this.vert(row[j].x, row[j].y, row[j].z, du.x, du.y, du.z, (j / seg) * (this._uFix ?? uR), row.v * vScale);
      }
    });
    for (let i = 0; i < P.length - 1; i++) for (let j = 0; j < seg; j++) {
      const a = base + i * (seg + 1) + j;
      this.quadIdx(a, a + seg + 1, a + seg + 2, a + 1);
    }
    if (cap) {
      const L = P.length - 1, c = rings[L].c;
      const k = this.vert(c[0], c[1], c[2], T.x, T.y, T.z, 0.5, 0.5);
      for (let j = 0; j < seg; j++) this.tri(k, base + L * (seg + 1) + j + 1, base + L * (seg + 1) + j);
    }
    return this;
  }

  /** Two-sided card facing `n`, optionally bent; used for foliage. */
  card(c, right, up, w, h, cell, n = null, swayTop = 1, swayBase = 0) {
    const [u0, v0, u1, v1] = cell, N = n ?? new THREE.Vector3().crossVectors(right, up).normalize();
    const base = this.count;
    for (const [i, j] of [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]]) {
      this.sway = j ? swayTop : swayBase;
      this.vert(c.x + right.x * w * i + up.x * h * j, c.y + right.y * w * i + up.y * h * j, c.z + right.z * w * i + up.z * h * j,
        N.x, N.y, N.z, i < 0 ? u0 : u1, j ? v1 : v0);
    }
    this.quadIdx(base, base + 1, base + 2, base + 3);
  }

  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    if (this.extra) g.setAttribute('aSway', new THREE.Float32BufferAttribute(this.extra, 1));
    g.setIndex(this.count > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}

/**
 * Pointed (two-centred) gothic arch from (-w/2, 0) over the apex to (w/2, 0).
 * `sharp` = radius / span: 0.5 is a semicircle, 1 the equilateral arch, >1 a lancet.
 * Each half is an arc of radius R = sharp*w centred on the springing line.
 */
export function archCurve(w, sharp = 1, seg = 10) {
  const R = sharp * w, cx = R - w / 2, end = Math.acos(cx / R), pts = [];
  for (let i = 0; i <= seg; i++) { const a = (i / seg) * end; pts.push([cx - R * Math.cos(a), R * Math.sin(a)]); }
  for (let i = seg - 1; i >= 0; i--) pts.push([-pts[i][0], pts[i][1]]);
  return pts;
}
export const archRise = (w, sharp = 1) => { const R = sharp * w; return Math.sqrt(R * R - (R - w / 2) ** 2); };

/** Closed outline of a lancet opening: base at y0, springing at y1. */
export function lancet(cx, y0, y1, w, sharp = 1, seg = 8, T = THREE.Path) {
  const p = new T();
  p.moveTo(cx - w / 2, y0);
  for (const [x, y] of archCurve(w, sharp, seg)) p.lineTo(cx + x, y1 + y);
  p.lineTo(cx + w / 2, y0); p.closePath();
  return p;
}
export const lancetPath = (cx, y0, y1, w, sharp, seg, z = 0) =>
  [[cx - w / 2, y0, z], ...archCurve(w, sharp, seg).map(([x, y]) => [cx + x, y1 + y, z]), [cx + w / 2, y0, z]];

/** Roll moulding profiles, in metres. */
export const rollProfile = (r, seg = 6) => Array.from({ length: seg }, (_, i) => {
  const a = (i / seg) * Math.PI * 2; return [Math.cos(a) * r, Math.sin(a) * r];
});
export const rectProfile = (a, b) => [[-a / 2, -b / 2], [a / 2, -b / 2], [a / 2, b / 2], [-a / 2, b / 2]];

/**
 * Naive surface nets: turns a signed distance function into a smooth indexed mesh.
 * One vertex is placed in every cell the surface crosses, at the mean of its edge
 * crossings; quads join the four cells around each crossed lattice edge.
 */
export function surfaceNets(sdf, min, max, cell) {
  const n = [0, 1, 2].map((i) => Math.ceil((max[i] - min[i]) / cell) + 1);
  const [nx, ny, nz] = n, V = new Float32Array(nx * ny * nz), id = new Int32Array(nx * ny * nz).fill(-1);
  const at = (x, y, z) => x + nx * (y + ny * z);
  for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++)
    V[at(x, y, z)] = sdf(min[0] + x * cell, min[1] + y * cell, min[2] + z * cell);
  const pos = [], idx = [];
  const C = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
    let mask = 0; const d = C.map(([a, b, c], i) => { const v = V[at(x + a, y + b, z + c)]; if (v < 0) mask |= 1 << i; return v; });
    if (mask === 0 || mask === 255) continue;
    let sx = 0, sy = 0, sz = 0, k = 0;
    for (const [a, b] of E) {
      if ((d[a] < 0) === (d[b] < 0)) continue;
      const t = d[a] / (d[a] - d[b]), A = C[a], B = C[b];
      sx += A[0] + (B[0] - A[0]) * t; sy += A[1] + (B[1] - A[1]) * t; sz += A[2] + (B[2] - A[2]) * t; k++;
    }
    id[at(x, y, z)] = pos.length / 3;
    pos.push(min[0] + (x + sx / k) * cell, min[1] + (y + sy / k) * cell, min[2] + (z + sz / k) * cell);
  }
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; flip ? idx.push(a, c, b, a, d, c) : idx.push(a, b, c, a, c, d); };
  for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
    const s = V[at(x, y, z)] < 0;
    if (s !== V[at(x + 1, y, z)] < 0) quad(id[at(x, y - 1, z - 1)], id[at(x, y, z - 1)], id[at(x, y, z)], id[at(x, y - 1, z)], !s);
    if (s !== V[at(x, y + 1, z)] < 0) quad(id[at(x - 1, y, z - 1)], id[at(x - 1, y, z)], id[at(x, y, z)], id[at(x, y, z - 1)], !s);
    if (s !== V[at(x, y, z + 1)] < 0) quad(id[at(x - 1, y - 1, z)], id[at(x, y - 1, z)], id[at(x, y, z)], id[at(x - 1, y, z)], !s);
  }
  const g = new THREE.BufferGeometry(), N = new Float32Array(pos.length), e = cell * 0.35;
  for (let i = 0; i < pos.length; i += 3) {
    const [x, y, z] = [pos[i], pos[i + 1], pos[i + 2]];
    const gx = sdf(x + e, y, z) - sdf(x - e, y, z), gy = sdf(x, y + e, z) - sdf(x, y - e, z), gz = sdf(x, y, z + e) - sdf(x, y, z - e);
    const l = Math.hypot(gx, gy, gz) || 1; N[i] = gx / l; N[i + 1] = gy / l; N[i + 2] = gz / l;
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  g.setIndex(idx);
  return g;
}

/** SDF helpers (Inigo Quilez formulations). */
export const SDF = {
  smin(a, b, k) { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; },
  capsule(px, py, pz, a, b, r, r2 = r) {
    const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], qx = px - a[0], qy = py - a[1], qz = pz - a[2];
    const h = Math.min(1, Math.max(0, (qx * bx + qy * by + qz * bz) / (bx * bx + by * by + bz * bz)));
    return Math.hypot(qx - bx * h, qy - by * h, qz - bz * h) - (r + (r2 - r) * h);
  },
  ellipsoid(px, py, pz, c, r) {
    const x = (px - c[0]) / r[0], y = (py - c[1]) / r[1], z = (pz - c[2]) / r[2];
    const k0 = Math.hypot(x, y, z), k1 = Math.hypot(x / r[0], y / r[1], z / r[2]);
    return k0 < 1e-6 ? -Math.min(...r) : (k0 * (k0 - 1)) / k1;
  },
  box(px, py, pz, c, h, r = 0) {
    const x = Math.abs(px - c[0]) - h[0] + r, y = Math.abs(py - c[1]) - h[1] + r, z = Math.abs(pz - c[2]) - h[2] + r;
    return Math.hypot(Math.max(x, 0), Math.max(y, 0), Math.max(z, 0)) + Math.min(Math.max(x, y, z), 0) - r;
  },
};
