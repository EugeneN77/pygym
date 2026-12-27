/**
 * Quaternion and vector helpers that work in place on flat arrays, so frame loops allocate nothing.
 * Quaternions are x, y, z, w. Offsets are positions in the array, not element numbers.
 */
export type Floats = Float32Array | Float64Array;

/** out = a × b. Safe when out is one of the inputs. */
export function qMul(out: Floats, o: number, a: Floats, i: number, b: Floats, j: number): void {
  const ax = a[i], ay = a[i + 1], az = a[i + 2], aw = a[i + 3], bx = b[j], by = b[j + 1], bz = b[j + 2], bw = b[j + 3];
  out[o] = aw * bx + ax * bw + ay * bz - az * by;
  out[o + 1] = aw * by - ax * bz + ay * bw + az * bx;
  out[o + 2] = aw * bz + ax * by - ay * bx + az * bw;
  out[o + 3] = aw * bw - ax * bx - ay * by - az * bz;
}

/** out = a × inverse(b). */
export function qMulInv(out: Floats, o: number, a: Floats, i: number, b: Floats, j: number): void {
  const ax = a[i], ay = a[i + 1], az = a[i + 2], aw = a[i + 3], bx = -b[j], by = -b[j + 1], bz = -b[j + 2], bw = b[j + 3];
  out[o] = aw * bx + ax * bw + ay * bz - az * by;
  out[o + 1] = aw * by - ax * bz + ay * bw + az * bx;
  out[o + 2] = aw * bz + ax * by - ay * bx + az * bw;
  out[o + 3] = aw * bw - ax * bx - ay * by - az * bz;
}

/** Turn of `angle` radians about a unit axis. */
export function qAxis(out: Floats, o: number, x: number, y: number, z: number, angle: number): void {
  const s = Math.sin(angle / 2);
  out[o] = x * s; out[o + 1] = y * s; out[o + 2] = z * s; out[o + 3] = Math.cos(angle / 2);
}

/** Straight blend from a to b, taking the short way round, then normalised. */
export function qBlend(out: Floats, o: number, a: Floats, i: number, b: Floats, j: number, t: number): void {
  const d = a[i] * b[j] + a[i + 1] * b[j + 1] + a[i + 2] * b[j + 2] + a[i + 3] * b[j + 3];
  const p = 1 - t, q = d < 0 ? -t : t;
  const x = a[i] * p + b[j] * q, y = a[i + 1] * p + b[j + 1] * q, z = a[i + 2] * p + b[j + 2] * q, w = a[i + 3] * p + b[j + 3] * q;
  const n = 1 / Math.sqrt(x * x + y * y + z * z + w * w);
  out[o] = x * n; out[o + 1] = y * n; out[o + 2] = z * n; out[o + 3] = w * n;
}

/** out = q applied to the vector (x, y, z). */
export function qApply(out: Floats, o: number, q: Floats, i: number, x: number, y: number, z: number): void {
  const qx = q[i], qy = q[i + 1], qz = q[i + 2], qw = q[i + 3];
  const tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x);
  out[o] = x + qw * tx + qy * tz - qz * ty;
  out[o + 1] = y + qw * ty + qz * tx - qx * tz;
  out[o + 2] = z + qw * tz + qx * ty - qy * tx;
}

/** Smallest turn that takes direction a to direction b. */
export function qBetween(out: Floats, o: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number): void {
  const l = Math.sqrt((ax * ax + ay * ay + az * az) * (bx * bx + by * by + bz * bz)) || 1;
  let x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, w = l + ax * bx + ay * by + az * bz;
  const n = Math.sqrt(x * x + y * y + z * z + w * w);
  if (n < 1e-9) { x = 1; y = 0; z = 0; w = 0; } else { x /= n; y /= n; z /= n; w /= n; }
  out[o] = x; out[o + 1] = y; out[o + 2] = z; out[o + 3] = w;
}

/** The part of q that spins about a unit axis, halved. */
export function qHalfTwist(out: Floats, o: number, q: Floats, i: number, x: number, y: number, z: number): void {
  let along = q[i] * x + q[i + 1] * y + q[i + 2] * z, w = q[i + 3];
  if (w < 0) { along = -along; w = -w; }
  qAxis(out, o, x, y, z, Math.atan2(along, w)); // atan2 gives half the twist already
}

export const clamp = (x: number, min: number, max: number) => (x < min ? min : x > max ? max : x);
export const smooth = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
export const wrapAngle = (a: number) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));
