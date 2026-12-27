import { clamp } from '../core/rng.js';

/** 2.5D collision: circles and oriented boxes with a top height, in a hash grid. */
export class Colliders {
  constructor() { this.cells = new Map(); this.items = []; this.floors = []; this.ground = () => 0; this.cell = 4; }
  circle(x, z, r, top = 99, bottom = -9) { this.insert({ t: 0, x, z, r, top, bottom }, r); }
  box(x, z, hx, hz, ang = 0, top = 99, bottom = -9) { this.insert({ t: 1, x, z, hx, hz, c: Math.cos(ang), s: Math.sin(ang), top, bottom }, Math.hypot(hx, hz)); }
  insert(o, r) {
    this.items.push(o); const C = this.cell; r += 1;
    for (let i = Math.floor((o.x - r) / C); i <= Math.floor((o.x + r) / C); i++) for (let j = Math.floor((o.z - r) / C); j <= Math.floor((o.z + r) / C); j++) {
      const k = i * 4096 + j; if (!this.cells.has(k)) this.cells.set(k, []); this.cells.get(k).push(o);
    }
  }
  near(x, z) { return this.cells.get(Math.floor(x / this.cell) * 4096 + Math.floor(z / this.cell)) ?? []; }
  /** Walkable height: terrain, overridden by registered floor functions (steps, slabs). */
  height(x, z) { let h = this.ground(x, z); for (const f of this.floors) { const v = f(x, z); if (v !== null && v > h) h = v; } return h; }
  /** Signed distance from a point to one collider in plan. */
  dist(o, x, z, out) {
    const dx = x - o.x, dz = z - o.z;
    if (o.t === 0) { const l = Math.hypot(dx, dz) || 1e-5; if (out) { out[0] = dx / l; out[1] = dz / l; } return l - o.r; }
    const lx = dx * o.c - dz * o.s, lz = dx * o.s + dz * o.c, qx = Math.abs(lx) - o.hx, qz = Math.abs(lz) - o.hz;
    let nx, nz, d;
    if (qx > 0 && qz > 0) { d = Math.hypot(qx, qz); nx = (qx / d) * Math.sign(lx); nz = (qz / d) * Math.sign(lz); }
    else if (qx > qz) { d = qx; nx = Math.sign(lx) || 1; nz = 0; } else { d = qz; nx = 0; nz = Math.sign(lz) || 1; }
    if (out) { out[0] = nx * o.c + nz * o.s; out[1] = -nx * o.s + nz * o.c; }
    return d;
  }
  /** Push a capsule of radius r out of everything it overlaps. */
  resolve(p, r) {
    const n = [0, 0];
    for (let k = 0; k < 3; k++) for (const o of this.near(p.x, p.z)) {
      if (p.y > o.top - 0.25 || p.y + 1.8 < o.bottom) continue;
      const d = this.dist(o, p.x, p.z, n); if (d < r) { p.x += n[0] * (r - d); p.z += n[1] * (r - d); }
    }
  }
  /** Furthest unobstructed fraction of the segment a -> b, for the camera boom. */
  sweep(a, b, r) {
    const L = a.distanceTo(b), n = Math.ceil(L / 0.18);
    for (let i = 1; i <= n; i++) {
      const t = i / n, x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t, z = a.z + (b.z - a.z) * t;
      let hit = y < this.height(x, z) + r;
      if (!hit) for (const o of this.near(x, z)) if (y < o.top + r && y > o.bottom && this.dist(o, x, z) < r) { hit = true; break; }
      if (hit) return clamp((i - 1) / n, 0.08, 1);
    }
    return 1;
  }
}
