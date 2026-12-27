import * as THREE from 'three';

type V3 = readonly [number, number, number];

/** Collects flat-shaded triangles so that a whole stand becomes one draw call. */
export class MeshBuilder {
  private readonly position: number[] = [];
  private readonly normal: number[] = [];
  private readonly colour: number[] = [];
  private readonly uv: number[] = [];
  private readonly index: number[] = [];
  private readonly tint = new THREE.Color();

  /** Four corners, anticlockwise when seen from the front. `uv` gives u0, v0, u1, v1 from corner a to corner c. */
  quad(a: V3, b: V3, c: V3, d: V3, colour = 0xffffff, uv: readonly [number, number, number, number] = [0, 0, 1, 1]): void {
    const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    const n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], len = Math.hypot(...n) || 1;
    const first = this.position.length / 3;
    this.tint.set(colour);
    for (const p of [a, b, c, d]) {
      this.position.push(...p); this.normal.push(n[0] / len, n[1] / len, n[2] / len);
      this.colour.push(this.tint.r, this.tint.g, this.tint.b);
    }
    this.uv.push(uv[0], uv[1], uv[2], uv[1], uv[2], uv[3], uv[0], uv[3]);
    this.index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }

  /** The same quad seen from both sides. */
  both(a: V3, b: V3, c: V3, d: V3, colour?: number): void { this.quad(a, b, c, d, colour); this.quad(d, c, b, a, colour); }

  /** Box with sides of `size`, moved and turned by `m`. */
  box(m: THREE.Matrix4, size: V3, colour?: number): void {
    const p = (x: number, y: number, z: number): V3 => {
      const v = new THREE.Vector3(x * size[0] / 2, y * size[1] / 2, z * size[2] / 2).applyMatrix4(m);
      return [v.x, v.y, v.z];
    };
    this.quad(p(-1, -1, 1), p(1, -1, 1), p(1, 1, 1), p(-1, 1, 1), colour);
    this.quad(p(1, -1, -1), p(-1, -1, -1), p(-1, 1, -1), p(1, 1, -1), colour);
    this.quad(p(1, -1, 1), p(1, -1, -1), p(1, 1, -1), p(1, 1, 1), colour);
    this.quad(p(-1, -1, -1), p(-1, -1, 1), p(-1, 1, 1), p(-1, 1, -1), colour);
    this.quad(p(-1, 1, 1), p(1, 1, 1), p(1, 1, -1), p(-1, 1, -1), colour);
    this.quad(p(-1, -1, -1), p(1, -1, -1), p(1, -1, 1), p(-1, -1, 1), colour);
  }

  /** Straight bar of square section between two points. */
  bar(from: V3, to: V3, thick: number, colour?: number): void {
    const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to), along = b.clone().sub(a), length = along.length();
    const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), along.divideScalar(length || 1));
    this.box(new THREE.Matrix4().compose(a.add(b).multiplyScalar(0.5), turn, new THREE.Vector3(1, 1, 1)), [thick, length, thick], colour);
  }

  /** Upright tube. */
  post(x: number, z: number, y0: number, y1: number, radius: number, colour?: number, sides = 10): void {
    const first = this.position.length / 3;
    this.tint.set(colour ?? 0xffffff);
    for (let i = 0; i <= sides; i++) {
      const a = (i / sides) * Math.PI * 2, nx = Math.cos(a), nz = Math.sin(a);
      for (const y of [y0, y1]) {
        this.position.push(x + nx * radius, y, z + nz * radius); this.normal.push(nx, 0, nz);
        this.colour.push(this.tint.r, this.tint.g, this.tint.b); this.uv.push(i / sides, y === y1 ? 1 : 0);
      }
      if (i < sides) { const k = first + i * 2; this.index.push(k, k + 1, k + 3, k, k + 3, k + 2); }
    }
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.normal, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.colour, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.index);
    return g;
  }
}
