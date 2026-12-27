/** Brings two bodies together: the tackler to the carrier, a shoulder onto the skin, hands round it, and nobody inside anybody. */
import { timing } from '../config/timing';
import { HITS, type Hit } from '../core/hits';
import { clamp, hypot, qApply, qAxis, qBetween, qBlend, qMul, qMulInv, smooth, wrapAngle, type Floats } from '../core/math';
import { closest, COUNT, PART, PART_BONE, placeShape, type BodyShape, type BodyShapes } from './bodyShape';
import { MOVE_IDS, type Move, type MoveId, type MoveSet } from './moves';
import { bendLimb, LEG_LIMBS, rejoin, swingLimb, type Limb } from './reach';
import { BONE, BONES } from './skeleton';

/** Moves for two. Each has a line in `MoveSet.holds`. */
export const PAIRED = MOVE_IDS.tackling.filter(id => id !== 'tackleMiss');
/**
 * What `MoveSet.holds` says about the second player of each: the part of them that presses, the part it presses on, then for
 * each hand the part it holds, how far along that is (0–1), which way out of it the palm lies as the partner's trunk sees it
 * (three numbers), and when it lets go, seconds.
 */
export const HOLD_SIZE = 14;

const N = BONES.length;
/** Parts that move with the hips and must stay out of the partner. Arms and lower legs are placed afterwards. */
const CORE = [PART.head, PART.chest, PART.pelvis, PART.upperArmL, PART.upperArmR, PART.thighL, PART.thighR];
const HANDS = [0, 1] as const;
const SHOULDERS = [PART.upperArmL, PART.upperArmR];
/** Bodies touch this deep, metres, which is about what clothes and flesh give. */
const GIVE = 0.012;
/** Furthest a body is moved to meet the other, metres, how quickly, and how long it takes to go back afterwards, seconds. */
const MOST = 0.3, FOLLOW = 0.02, BACK = 0.3, PUSH_SPEED = 3;
/** Seconds a hand takes to let go, and how fast an elbow gets out of the way, radians a second. */
const LET_GO = 0.15, ELBOW_SPEED = 14;
/** Furthest a hand turns about its forearm, radians. */
const WRIST = 1.3;
/** Furthest an upper arm turns about itself without strain, radians. */
const EASY = 1.7;
/** How far it crosses the chest: the sine of the angle past straight ahead. */
const ACROSS = 0.4;
/** Fastest that any part of an arm turns while it gets hold of somebody, radians a second. */
const ARM_SPEED = 21;
/** How deep an arm or leg may lie in the other player before it gives way, metres, how fast it then swings, radians a second, and how far. */
const LIMB_GIVE = 0.02, TURF_GIVE = 0.004, SWING_SPEED = 9, SWING_MOST = 0.9;
/** Whole arms and legs, left and right, by the bones that swing with them. */
const LIMBS: readonly (readonly number[])[] = ['upperArmL', 'upperArmR', 'thighL', 'thighR'].map(top => BONES.map((_, b) => b).filter(b => { while (b > 0 && BONES[b].name !== top) b = BONES[b].parent; return b > 0; }));
const LIMB_PARTS = [[PART.upperArmL, PART.foreArmL, -1], [PART.upperArmR, PART.foreArmR, -1], [PART.thighL, PART.calfL, PART.footL], [PART.thighR, PART.calfR, PART.footR]] as const;
const TOES = [BONE.toeL, BONE.toeR];
/** What `giveWay` may move. */
const ARMS_GIVE = 3;
export const LEG_GIVES = [4, 8] as const;
/** Trunk bone in whose axes a hold on each part is given. */
const FRAME: readonly number[] = PART_BONE.map((_, k) => (k === PART.pelvis || k >= PART.thighL ? BONE.pelvis : BONE.spine4));

export class Pairs {
  /** Whom each player is attached to, −1 for nobody. */
  readonly partner: Int16Array;
  /** Who got hold of each player first, −1 for nobody. */
  readonly holder: Int16Array;
  /** How far each arm and leg is swung out of the way, as a turn about its root: count × 4 × 3. */
  private readonly swung: Float64Array;
  private readonly move: (Move | null)[];
  private readonly place: (Hit | null)[];
  private readonly line: Int16Array;
  /** How far each is drawn from where the game has them: x, z, heading. */
  private readonly shift: Float64Array;
  /** How far the body is pushed or pulled to touch its partner: x, y, z. */
  private readonly push: Float64Array;
  private readonly lift: Float64Array;
  /** Which way each elbow points from its shoulder, as the chest sees it, and whether that still has to be found out. */
  private readonly elbow: Float64Array;
  private readonly fresh: Uint8Array;
  /** What holding on did to upper arm, forearm and hand, and seconds since it ended. */
  private readonly undo: Float64Array;
  private readonly last: Float64Array;
  /** How far each hand is turned about its forearm, radians. */
  private readonly wrist: Float64Array;
  private readonly since: Float64Array;
  /** How far each free hand is moved out of the partner, metres. */
  private readonly aside: Float64Array;
  private readonly mine = new Float64Array(COUNT * 6);
  private readonly theirs = new Float64Array(COUNT * 6);
  private readonly near = new Float64Array(6);
  private readonly t = new Float64Array(16);
  private readonly out = new Float64Array(3);
  private readonly way = new Float64Array(3);
  private readonly turned = new Float64Array(8);
  /** How far `press` has moved the body so far. */
  private readonly moved = new Float64Array(3);
  /** The circle that an elbow can go round, for `clearElbow`: middle (3), out to the elbow (3), across that (3), the way to the other shoulder (3), length of the upper arm, how much `way` counts. */
  private readonly ring = new Float64Array(14);

  constructor(count: number, private readonly shapes: BodyShapes, private readonly moves: MoveSet) {
    this.partner = new Int16Array(count).fill(-1); this.holder = new Int16Array(count).fill(-1); this.swung = new Float64Array(count * 12); this.move = Array<Move | null>(count).fill(null); this.place = Array<Hit | null>(count).fill(null);
    this.line = new Int16Array(count); this.shift = new Float64Array(count * 3); this.push = new Float64Array(count * 3); this.lift = new Float64Array(count);
    this.elbow = new Float64Array(count * 6); this.fresh = new Uint8Array(count * 2); this.undo = new Float64Array(count * 24); this.last = new Float64Array(count * 24); this.wrist = new Float64Array(count * 2); this.since = new Float64Array(count).fill(BACK); this.aside = new Float64Array(count * 6);
  }

  join(i: number, partner: number, move: Move, place: Hit | null): void {
    this.fresh.fill(1, i * 2, i * 2 + 2); this.aside.fill(0, i * 6, i * 6 + 6);
    if (this.holder[partner] < 0 || this.partner[this.holder[partner]] !== partner) this.holder[partner] = i;
    this.partner[i] = partner; this.move[i] = move; this.place[i] = place; this.line[i] = PAIRED.indexOf(move.id as (typeof PAIRED)[number]);
  }

  /** Lets go of everybody at once, without a fade. */
  release(i: number): void {
    this.partner[i] = -1; this.since[i] = BACK; this.lift[i] = 0;
    this.shift.fill(0, i * 3, i * 3 + 3); this.push.fill(0, i * 3, i * 3 + 3); this.swung.fill(0, i * 12, i * 12 + 12);
  }

  /** Works out where to draw a player. `out` has the place the game gives and receives the place to use. True when they differ. */
  settle(i: number, move: Move | null, time: number, dt: number, scale: number, drawn: Float64Array, out: { x: number; z: number; heading: number }): boolean {
    const { shift, push } = this, k = i * 3, place = this.place[i];
    if (this.partner[i] >= 0 && this.move[i] !== move) this.partner[i] = -1;
    const other = this.partner[i];
    if (other >= 0 && place) {
      // Told in the carrier's frame, so that the two stay together however the game moves them.
      const c = Math.cos(drawn[other * 3 + 2]), s = Math.sin(drawn[other * 3 + 2]), x = place.x * scale, z = place.z * scale, w = smooth(time / timing.align);
      shift[k] = (drawn[other * 3] + x * c - z * s - out.x) * w; shift[k + 1] = (drawn[other * 3 + 1] + x * s + z * c - out.z) * w;
      shift[k + 2] = wrapAngle(drawn[other * 3 + 2] + place.turn - out.heading) * w;
    } else if (shift[k] !== 0 || shift[k + 1] !== 0 || shift[k + 2] !== 0 || push[k] !== 0) {
      const less = Math.exp(-dt / (BACK / 3));
      for (let c = 0; c < 3; c++) { shift[k + c] *= less; push[k + c] *= less; if (Math.abs(shift[k + c]) < 1e-5) shift[k + c] = 0; if (Math.abs(push[k + c]) < 1e-5) push[k + c] = 0; }
    } else return false;
    out.x += shift[k]; out.z += shift[k + 1]; out.heading += shift[k + 2];
    return true;
  }

  /**
   * Puts the shoulder on the partner and the rest of the body outside them. It carries on from where it was a moment ago, so
   * that a body between two limbs does not hop from one side to the other. `q` and `p` are this player's bones, `turns` and
   * `joints` everybody's.
   */
  press(i: number, build: number, otherBuild: number, time: number, dt: number, q: Floats, p: Floats, turns: Floats, joints: Floats): void {
    const { mine, theirs, near, push, shapes, t, moves: { holds } } = this, k = i * 3, other = this.partner[i];
    if (other >= 0) {
      const own = shapes[build], their = shapes[otherBuild], line = this.line[i] * HOLD_SIZE, w = smooth(time / timing.align);
      placeShape(own, q, p, 0, mine); placeShape(their, turns, joints, other * N, theirs);
      // Arms are laid round the partner afterwards, so the elbows are taken where that put them a moment ago.
      for (const h of HANDS) if (!this.fresh[i * 2 + h]) {
        const arm = SHOULDERS[h] * 6, e = (i * 2 + h) * 3;
        qApply(t, 0, q, BONE.spine4 * 4, this.elbow[e], this.elbow[e + 1], this.elbow[e + 2]);
        for (let c = 0; c < 3; c++) mine[arm + 3 + c] = mine[arm + c] + t[c];
      }
      // The turf holds the body up afterwards, about as far as a moment ago.
      for (let e = 1; e < COUNT * 6; e += 3) mine[e] += this.lift[i];
      let low = Infinity;
      for (const part of CORE) low = Math.min(low, mine[part * 6 + 1] - own.radius[part], mine[part * 6 + 4] - own.radius[part]);
      const less = Math.exp(-dt / BACK), { moved } = this;
      moved.fill(0); this.shove(push[k] * less, push[k + 1] * less, push[k + 2] * less);
      // The shoulder first: towards the partner if it falls short, until they go to ground.
      const hold = w * (1 - smooth((time - timing.fallAfter) / 0.15)), a = holds[line];
      if (hold > 0) {
        let b = holds[line + 1];
        closest(mine, a * 6, theirs, b * 6, near);
        if (b === PART.thighL || b === PART.thighR) {
          const first = near[3]; b = PART.thighL + PART.thighR - b;
          closest(mine, a * 6, theirs, b * 6, near);
          if (near[3] > first) { b = PART.thighL + PART.thighR - b; closest(mine, a * 6, theirs, b * 6, near); }
        }
        const gap = near[3] - own.radius[a] - their.radius[b] + GIVE;
        if (gap > 0) { const by = -gap * hold * (1 - Math.exp(-dt / FOLLOW)); this.shove(near[0] * by, 0, near[2] * by); }
      }
      const give = GIVE + (1 - w) * 0.25;
      for (let n = 0; n < 12; n++) {
        let worst = give, wx = 0, wy = 0, wz = 0;
        for (const part of CORE) for (let b = 0; b < COUNT; b++) {
          closest(mine, part * 6, theirs, b * 6, near);
          const depth = own.radius[part] + their.radius[b] - near[3];
          if (depth > worst) { worst = depth; wx = near[0]; wy = near[1]; wz = near[2]; }
        }
        if (worst <= give) break;
        let by = worst - give + 0.001;
        // Nobody is pushed into the turf: then it has to be sideways.
        if (low + moved[1] + wy * by < 0 && wy < 0) { const flat = hypot(wx, wz); if (flat > 0.05) { wx /= flat; wz /= flat; by = Math.min(0.05, by / flat); } wy = 0; }
        this.shove(wx * by, wy * by, wz * by);
      }
      const x = moved[0], y = moved[1], z = moved[2], size = hypot(x, y, z), fit = size > MOST ? MOST / size : 1;
      const dx = x * fit - push[k], dy = y * fit - push[k + 1], dz = z * fit - push[k + 2], step = hypot(dx, dy, dz), go = Math.min(1, PUSH_SPEED * dt / Math.max(1e-9, step));
      push[k] += dx * go; push[k + 1] += dy * go; push[k + 2] += dz * go;
    }
    if (push[k] === 0 && push[k + 1] === 0 && push[k + 2] === 0) return;
    for (let b = 1; b < N; b++) for (let c = 0; c < 3; c++) p[b * 3 + c] += push[k + c];
  }

  /** Moves trunk, head and upper limbs, as `press` sees them. */
  private shove(x: number, y: number, z: number): void {
    const { mine, moved } = this;
    moved[0] += x; moved[1] += y; moved[2] += z;
    for (const part of CORE) for (let c = part * 6; c < part * 6 + 6; c += 3) { mine[c] += x; mine[c + 1] += y; mine[c + 2] += z; }
  }

  /** Which arms `giveWay` may move: both of someone who is held, and those that have let go of whoever holds on. */
  loose(i: number, time: number): number {
    if (this.partner[i] < 0) return ARMS_GIVE;
    const { holds } = this.moves, line = this.line[i] * HOLD_SIZE + 2;
    return (time > holds[line + 5] + LET_GO / 2 ? 1 : 0) | (time > holds[line + 11] + LET_GO / 2 ? 2 : 0);
  }

  /** Keeps a body that goes to ground on top of the turf, however wide it is. */
  rest(i: number, build: number, down: boolean, dt: number, q: Floats, p: Floats): void {
    const { mine, lift } = this, { radius } = this.shapes[build];
    let low = 0;
    if (down) {
      placeShape(this.shapes[build], q, p, 0, mine);
      for (let k = 0; k < PART.thighL + 4; k++) low = Math.max(low, radius[k] - Math.min(mine[k * 6 + 1], mine[k * 6 + 4]) - GIVE);
    } else if (lift[i] === 0) return;
    lift[i] += (low - lift[i]) * (1 - Math.exp(-dt / (low > lift[i] ? FOLLOW / 2 : BACK / 3)));
    if (lift[i] < 1e-5) { lift[i] = 0; return; }
    for (let b = 1; b < N; b++) p[b * 3 + 1] += lift[i];
  }

  /**
   * Lays both palms on the partner's skin and keeps the arms outside them. An elbow stays about where it was a moment ago, so it
   * never jumps from one side of a body to the other: from there it looks for the place that cuts least and is most comfortable.
   */
  hands(i: number, build: number, otherBuild: number, time: number, dt: number, q: Floats, p: Floats, bind: Floats, arms: readonly [Limb, Limb], turns: Floats, joints: Floats, hang: (hand: 0 | 1) => void): void {
    const { theirs, t, elbow, undo, out, way, moves: { holds } } = this, other = this.partner[i], chest = BONE.spine4 * 4;
    if (other < 0) { if ((this.since[i] += dt) < BACK) this.letGo(i, q, p, bind, arms, hang); return; }
    const { palm } = this.shapes[build], { radius } = this.shapes[otherBuild], line = this.line[i] * HOLD_SIZE + 2;
    placeShape(this.shapes[otherBuild], turns, joints, other * N, theirs);
    for (const h of HANDS) {
      const o = line + h * 6, part = holds[o], share = smooth(time / (timing.align * 0.9)) * (1 - smooth((time - holds[o + 5]) / LET_GO)), e = part * 6, k = (i * 2 + h) * 3;
      const limb = arms[h], { upper, lower, end } = limb, w = end * 3, u4 = i * 24 + h * 12;
      // The arm as the move has it.
      for (let c = 0; c < 4; c++) { undo[u4 + c] = q[upper * 4 + c]; undo[u4 + 4 + c] = q[lower * 4 + c]; undo[u4 + 8 + c] = q[end * 4 + c]; }
      for (let c = 0; c < 3; c++) t[c] = p[lower * 3 + c] - p[upper * 3 + c];
      for (let c = 0; c < 3; c++) way[c] = t[c];
      into(t, 0, q, chest, t[0], t[1], t[2]);
      const first = this.fresh[i * 2 + h] === 1;
      if (first) { this.fresh[i * 2 + h] = 0; this.wrist[i * 2 + h] = 0; for (let c = 0; c < 3; c++) elbow[k + c] = t[c]; }
      let x = 0, y = 0, z = 0;
      if (share > 0) {
        // Straight out of the partner's skin.
        qApply(t, 0, turns, (other * N + FRAME[part]) * 4, holds[o + 2], holds[o + 3], holds[o + 4]);
        const u = holds[o + 1], ax = theirs[e + 3] - theirs[e], ay = theirs[e + 4] - theirs[e + 1], az = theirs[e + 5] - theirs[e + 2], long = Math.max(1e-9, ax * ax + ay * ay + az * az);
        const along = part <= PART.pelvis ? 0 : (t[0] * ax + t[1] * ay + t[2] * az) / long;
        let nx = t[0] - ax * along, ny = t[1] - ay * along, nz = t[2] - az * along;
        const n = Math.max(1e-6, hypot(nx, ny, nz)); nx /= n; ny /= n; nz /= n;
        const r = radius[part] + 0.003;
        x = theirs[e] + ax * u + nx * r; y = theirs[e + 1] + ay * u + ny * r; z = theirs[e + 2] + az * u + nz * r; out[0] = -nx; out[1] = -ny; out[2] = -nz;
      }
      const mx = p[w], my = p[w + 1], mz = p[w + 2];
      // The hand's own turn depends on the arm and the other way round, so they are worked out twice.
      for (let n = 0; n < 2; n++) {
        let gx = mx, gy = my, gz = mz;
        if (share > 0) {
          // The hand follows the forearm, bent so that the palm faces the skin.
          for (let c = 0; c < 4; c++) q[end * 4 + c] = q[lower * 4 + c];
          qApply(t, 4, q, end * 4, palm[h * 6 + 3], palm[h * 6 + 4], palm[h * 6 + 5]);
          qBetween(t, 8, t[4], t[5], t[6], out[0], out[1], out[2]); qMul(q, end * 4, t, 8, q, end * 4);
          this.easeWrist(i * 2 + h, dt, q, bind, limb);
          // Straight from the move's own turn to that.
          qMulInv(t, 8, undo, u4 + 8, undo, u4 + 4); qMul(t, 8, q, lower * 4, t, 8); qBlend(q, end * 4, t, 8, q, end * 4, share);
          qApply(t, 0, q, end * 4, palm[h * 6], palm[h * 6 + 1], palm[h * 6 + 2]);
          gx += (x - t[0] - gx) * share; gy += (y - t[1] - gy) * share; gz += (z - t[2] - gz) * share;
        }
        if (share < 1) { if (!n) this.clearWrist(i, h, build, dt, 1 - share, p, lower * 3, gx, gy, gz, radius); gx += this.aside[k]; gy += this.aside[k + 1]; gz += this.aside[k + 2]; }
        bendLimb(q, p, bind, limb, gx, gy, gz, 0.995);
        qApply(t, 0, q, chest, elbow[k], elbow[k + 1], elbow[k + 2]);
        swingLimb(q, p, bind, limb, t[0], t[1], t[2]);
        if (n) break;
        this.clearElbow(build, dt, q, p, bind, limb, radius, share);
        into(elbow, k, q, chest, p[lower * 3] - p[upper * 3], p[lower * 3 + 1] - p[upper * 3 + 1], p[lower * 3 + 2] - p[upper * 3 + 2]);
      }
      this.slow(i, h, time, dt, q, p, bind, limb, first);
      into(elbow, k, q, chest, p[lower * 3] - p[upper * 3], p[lower * 3 + 1] - p[upper * 3 + 1], p[lower * 3 + 2] - p[upper * 3 + 2]);
      hang(h);
      // What was done to the arm, for when somebody breaks it up.
      qMulInv(undo, u4, q, upper * 4, undo, u4); qMulInv(undo, u4 + 4, q, lower * 4, undo, u4 + 4); qMulInv(undo, u4 + 8, q, end * 4, undo, u4 + 8);
    }
    this.since[i] = 0;
  }

  /**
   * Swings whole arms and legs out of the other player and the turf, from the shoulder or the hip. `mask` says which may move;
   * the others go back. `dx`, `dz` is how far the pair has come since the other player's bones were worked out.
   */
  giveWay(i: number, other: number, build: number, otherBuild: number, mask: number, dt: number, dx: number, dz: number, q: Floats, p: Floats, bind: Floats, turns: Floats, joints: Floats): void {
    const { swung, mine, theirs, near, t, shapes } = this, own = shapes[build], their = shapes[otherBuild], less = Math.exp(-dt / (BACK / 2)), most = SWING_SPEED * dt;
    let placed = false;
    for (let n = 0; n < 4; n++) {
      const k = i * 12 + n * 3, parts = LIMB_PARTS[n], may = other >= 0 && (mask & (1 << n)) !== 0;
      if (!may && swung[k] === 0 && swung[k + 1] === 0 && swung[k + 2] === 0) continue;
      let x = swung[k] * less, y = swung[k + 1] * less, z = swung[k + 2] * less;
      if (!may) x = y = z = 0;
      else {
        if (!placed) { placed = true; placeShape(their, turns, joints, other * N, theirs); for (let e = 0; e < COUNT * 6; e += 3) { theirs[e] += dx; theirs[e + 2] += dz; } }
        const [upper, , foot] = parts, top = PART_BONE[upper] * 3, count = foot < 0 ? 2 : 3;
        for (let again = 0; again < 8; again++) {
          const size = hypot(x, y, z);
          if (size > 1e-9) qAxis(t, 0, x / size, y / size, z / size, size); else { t[0] = t[1] = t[2] = 0; t[3] = 1; }
          let worst = LIMB_GIVE, rx = 0, ry = 0, rz = 0, nx = 0, ny = 0, nz = 0;
          for (let s = 0; s < count; s++) {
            const part = parts[s], b = PART_BONE[part], r = own.radius[part];
            for (let e = 0; e < 6; e += 3) {
              qApply(t, 4, q, b * 4, own.ends[part * 6 + e], own.ends[part * 6 + e + 1], own.ends[part * 6 + e + 2]);
              qApply(mine, e, t, 0, p[b * 3] + t[4] - p[top], p[b * 3 + 1] + t[5] - p[top + 1], p[b * 3 + 2] + t[6] - p[top + 2]);
              for (let c = 0; c < 3; c++) mine[e + c] += p[top + c];
            }
            // The turf has the last word.
            for (let o = again < 6 ? 0 : COUNT; o <= COUNT; o++) {
              let depth: number;
              if (o < COUNT) { closest(mine, 0, theirs, o * 6, near); depth = r + their.radius[o] - near[3]; }
              else { near[0] = near[2] = 0; near[1] = 1; near[4] = mine[1] < mine[4] ? 0 : 1; depth = r + LIMB_GIVE - TURF_GIVE - Math.min(mine[1], mine[4]); }
              if (depth <= worst) continue;
              const u = near[4], ax = mine[0] + (mine[3] - mine[0]) * u - p[top], ay = mine[1] + (mine[4] - mine[1]) * u - p[top + 1], az = mine[2] + (mine[5] - mine[2]) * u - p[top + 2];
              // Close to its root a limb gets nowhere by turning.
              if (ax * ax + ay * ay + az * az < 0.02) continue;
              worst = depth; rx = ax; ry = ay; rz = az; nx = near[0]; ny = near[1]; nz = near[2];
            }
          }
          if (worst <= LIMB_GIVE) { if (again < 6) again = 5; continue; }
          const by = (worst - LIMB_GIVE + 0.002) / Math.max(0.02, rx * rx + ry * ry + rz * rz - (rx * nx + ry * ny + rz * nz) ** 2);
          x += (ry * nz - rz * ny) * by; y += (rz * nx - rx * nz) * by; z += (rx * ny - ry * nx) * by;
        }
      }
      const size = hypot(x, y, z), fit = size > SWING_MOST ? SWING_MOST / size : 1, ox = x * fit - swung[k], oy = y * fit - swung[k + 1], oz = z * fit - swung[k + 2], step = hypot(ox, oy, oz), go = step > most ? most / step : 1;
      swung[k] += ox * go; swung[k + 1] += oy * go; swung[k + 2] += oz * go;
      const turn = hypot(swung[k], swung[k + 1], swung[k + 2]);
      if (turn < 1e-5) { swung[k] = swung[k + 1] = swung[k + 2] = 0; continue; }
      qAxis(t, 0, swung[k] / turn, swung[k + 1] / turn, swung[k + 2] / turn, turn);
      const bones = LIMBS[n], root = bones[0] * 3;
      for (let b = 0; b < bones.length; b++) {
        const o = bones[b];
        qMul(q, o * 4, t, 0, q, o * 4);
        if (!b) continue;
        qApply(t, 4, t, 0, p[o * 3] - p[root], p[o * 3 + 1] - p[root + 1], p[o * 3 + 2] - p[root + 2]);
        for (let c = 0; c < 3; c++) p[o * 3 + c] = p[root + c] + t[4 + c];
      }
      if (parts[2] >= 0) this.liftFoot(own, parts[2], LEG_LIMBS[n - 2], q, p, bind);
    }
  }

  /** Bends the knee as far as it takes to have the foot on top of the turf. */
  private liftFoot(own: BodyShape, foot: number, limb: Limb, q: Floats, p: Floats, bind: Floats): void {
    const { t } = this, b = PART_BONE[foot], at = b * 3;
    let low = Infinity;
    for (let e = foot * 6; e < foot * 6 + 6; e += 3) { qApply(t, 4, q, b * 4, own.ends[e], own.ends[e + 1], own.ends[e + 2]); low = Math.min(low, p[at + 1] + t[5]); }
    const deep = own.radius[foot] - TURF_GIVE - low;
    if (deep <= 0) return;
    const x = p[at], y = p[at + 1], z = p[at + 2], toe = TOES[foot - PART.footL] * 3;
    bendLimb(q, p, bind, limb, x, y + deep, z);
    p[toe] += p[at] - x; p[toe + 1] += p[at + 1] - y; p[toe + 2] += p[at + 2] - z;
  }

  /** Takes back whatever a wrist cannot turn. It keeps to the side it was twisted to a moment ago. */
  private easeWrist(k: number, dt: number, q: Floats, bind: Floats, { lower, end }: Limb): void {
    const { t, wrist } = this, a = end * 3, b = lower * 3, x = bind[a] - bind[b], y = bind[a + 1] - bind[b + 1], z = bind[a + 2] - bind[b + 2], long = hypot(x, y, z);
    t[8] = -q[lower * 4]; t[9] = -q[lower * 4 + 1]; t[10] = -q[lower * 4 + 2]; t[11] = q[lower * 4 + 3];
    qMul(t, 8, t, 8, q, end * 4);
    const twist = 2 * Math.atan2((t[8] * x + t[9] * y + t[10] * z) / long, t[11]), wanted = clamp(wrist[k] + wrapAngle(twist - wrist[k]), -WRIST, WRIST);
    if (dt > 0) wrist[k] += clamp(wanted - wrist[k], -ELBOW_SPEED * dt, ELBOW_SPEED * dt); else wrist[k] = wanted;
    qAxis(t, 12, x / long, y / long, z / long, wrist[k] - twist); qMul(t, 8, t, 12, t, 8); qMul(q, end * 4, q, lower * 4, t, 8);
  }

  /** Arms move no faster than arms can. `last` keeps where each of the three bones was, as the chest sees it. */
  private slow(i: number, h: 0 | 1, time: number, dt: number, q: Floats, p: Floats, bind: Floats, limb: Limb, first: boolean): void {
    const { t, last } = this, most = ARM_SPEED * dt * (0.55 + 0.45 * smooth(time / 0.1)), chest = BONE.spine4 * 4;
    t[0] = -q[chest]; t[1] = -q[chest + 1]; t[2] = -q[chest + 2]; t[3] = q[chest + 3];
    let late = false;
    for (let n = 0; n < 3; n++) {
      const o = i * 24 + h * 12 + n * 4, b = (n === 0 ? limb.upper : n === 1 ? limb.lower : limb.end) * 4;
      qMul(t, 4, t, 0, q, b);
      const angle = 2 * Math.acos(Math.min(1, Math.abs(last[o] * t[4] + last[o + 1] * t[5] + last[o + 2] * t[6] + last[o + 3] * t[7])));
      if (first || angle <= most) { for (let c = 0; c < 4; c++) last[o + c] = t[4 + c]; continue; }
      qBlend(last, o, last, o, t, 4, most / angle); qMul(q, b, q, chest, last, o); late = true;
    }
    if (!late) return;
    // The hand may have fallen behind the forearm further than a wrist turns.
    this.easeWrist(i * 2 + h, 0, q, bind, limb);
    qMul(last, i * 24 + h * 12 + 8, t, 0, q, limb.end * 4);
    rejoin(q, p, bind, limb);
  }

  /** Lets the arms sink back into the movement after the two have parted. */
  private letGo(i: number, q: Floats, p: Floats, bind: Floats, arms: readonly [Limb, Limb], hang: (hand: 0 | 1) => void): void {
    const { t, undo } = this, rest = 1 - smooth(this.since[i] / BACK);
    for (const h of HANDS) {
      for (let n = 0; n < 3; n++) {
        const b = n === 0 ? arms[h].upper : n === 1 ? arms[h].lower : arms[h].end;
        t[0] = t[1] = t[2] = 0; t[3] = 1;
        qBlend(t, 0, t, 0, undo, i * 24 + h * 12 + n * 4, rest); qMul(q, b * 4, t, 0, q, b * 4);
      }
      rejoin(q, p, bind, arms[h]); hang(h);
    }
  }

  /** Works out how far a hand that holds nothing has to move to be outside the partner. `e` is where its elbow is in `p`. */
  private clearWrist(i: number, h: 0 | 1, build: number, dt: number, free: number, p: Floats, e: number, gx: number, gy: number, gz: number, radius: Float64Array): void {
    const { mine, theirs, near, aside } = this, k = (i * 2 + h) * 3, r = this.shapes[build].radius[PART.foreArmL];
    let x = 0, y = 0, z = 0;
    for (let n = 0; n < 5; n++) {
      // The last third of the forearm, and the hand.
      const dx = gx - p[e], dy = gy - p[e + 1], dz = gz - p[e + 2];
      mine[0] = gx + x - dx * 0.33; mine[1] = gy + y - dy * 0.33; mine[2] = gz + z - dz * 0.33; mine[3] = gx + x + dx * 0.4; mine[4] = gy + y + dy * 0.4; mine[5] = gz + z + dz * 0.4;
      let worst = GIVE, wx = 0, wy = 0, wz = 0;
      for (let b = 0; b < COUNT; b++) { closest(mine, 0, theirs, b * 6, near); const depth = r + radius[b] - near[3]; if (depth > worst) { worst = depth; wx = near[0]; wy = near[1]; wz = near[2]; } }
      const deep = r - Math.min(mine[1], mine[4]);
      if (deep > worst) { worst = deep; wx = 0; wy = 1; wz = 0; }
      if (worst <= GIVE) break;
      const by = worst - GIVE + 0.002; x += wx * by; y += wy * by; z += wz * by;
    }
    const follow = 1 - Math.exp(-dt / FOLLOW);
    aside[k] += (x * free - aside[k]) * follow; aside[k + 1] += (y * free - aside[k + 1]) * follow; aside[k + 2] += (z * free - aside[k + 2]) * follow;
  }

  /** Turns the elbow about the line from shoulder to wrist, as far as it can go in `dt`, to where it is best off. */
  private clearElbow(build: number, dt: number, q: Floats, p: Floats, bind: Floats, limb: Limb, radius: Float64Array, share: number): void {
    const { t, way, ring } = this, s = limb.upper * 3, e = limb.lower * 3, w = limb.end * 3, own = this.shapes[build].radius;
    const ax = p[w] - p[s], ay = p[w + 1] - p[s + 1], az = p[w + 2] - p[s + 2], long = hypot(ax, ay, az);
    if (long < 0.05) return;
    const ux = ax / long, uy = ay / long, uz = az / long, ex = p[e] - p[s], ey = p[e + 1] - p[s + 1], ez = p[e + 2] - p[s + 2], along = ex * ux + ey * uy + ez * uz;
    const rx = ex - ux * along, ry = ey - uy * along, rz = ez - uz * along;
    ring[0] = p[s] + ux * along; ring[1] = p[s + 1] + uy * along; ring[2] = p[s + 2] + uz * along; ring[3] = rx; ring[4] = ry; ring[5] = rz;
    ring[6] = uy * rz - uz * ry; ring[7] = uz * rx - ux * rz; ring[8] = ux * ry - uy * rx;
    // Towards the other shoulder: an upper arm hardly crosses the chest.
    qApply(ring, 9, q, BONE.spine4 * 4, limb.upper === BONE.upperArmL ? 1 : -1, 0, 0);
    ring[12] = hypot(ex, ey, ez); ring[13] = Math.max(1e-6, hypot(rx, ry, rz) * hypot(way[0], way[1], way[2]));
    // The arm as it hangs from the shoulder at rest: which way it points, and its elbow's axis.
    const shoulder = (limb.upper - 1) * 4, b3 = limb.upper * 3, l3 = limb.lower * 3, most = ELBOW_SPEED * dt;
    qApply(t, 4, q, shoulder, bind[l3] - bind[b3], bind[l3 + 1] - bind[b3 + 1], bind[l3 + 2] - bind[b3 + 2]);
    qApply(t, 8, q, shoulder, limb.hinge[0], limb.hinge[1], limb.hinge[2]);
    let at = 0, best = this.strain(0, p, s, w, own, radius, share);
    for (let step = most; step > most / 10; step /= 2) {
      const from = at;
      for (let way = -1; way < 2; way += 2) {
        const to = from + way * step;
        if (Math.abs(to) > most) continue;
        const c = this.strain(to, p, s, w, own, radius, share);
        if (c < best) { best = c; at = to; }
      }
    }
    if (at === 0) return;
    this.elbowAt(at);
    swingLimb(q, p, bind, limb, t[0] - p[s], t[1] - p[s + 1], t[2] - p[s + 2]);
  }

  /** Puts the elbow in t[0..2], turned this far round its circle. */
  private elbowAt(angle: number): void {
    const { t, ring } = this, c = Math.cos(angle), n = Math.sin(angle);
    for (let k = 0; k < 3; k++) t[k] = ring[k] + ring[3 + k] * c + ring[6 + k] * n;
  }

  /** How bad a place for the elbow is, for someone whose arm is `share` busy holding on. */
  private strain(angle: number, p: Floats, s: number, w: number, own: Float64Array, radius: Float64Array, share: number): number {
    this.elbowAt(angle);
    const { t, ring, way } = this, across = ((t[0] - p[s]) * ring[9] + (t[1] - p[s + 1]) * ring[10] + (t[2] - p[s + 2]) * ring[11]) / ring[12];
    // Someone holding on keeps the shoulder easy. Otherwise the elbow goes back to where the move has it.
    const twist = this.twist(p, s, w), same = ((t[0] - ring[0]) * way[0] + (t[1] - ring[1]) * way[1] + (t[2] - ring[2]) * way[2]) / ring[13];
    return this.cut(p, s, w, own[PART.upperArmL], own[PART.foreArmL], radius) + (0.0002 + 0.0004 * share) * twist * twist + 0.02 * Math.max(0, Math.abs(twist) - EASY) ** 2
      + 0.05 * Math.max(0, across - ACROSS) ** 2 - 0.0015 * (1 - share) * same;
  }

  /** How far the shoulder is twisted, radians, with the elbow at t[0..2]. Its rest is in t[4..6], t[8..10]. */
  private twist(p: Floats, s: number, w: number): number {
    const { t, turned } = this, ax = t[0] - p[s], ay = t[1] - p[s + 1], az = t[2] - p[s + 2], bx = p[w] - t[0], by = p[w + 1] - t[1], bz = p[w + 2] - t[2];
    const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, long = hypot(ax, ay, az);
    qBetween(turned, 0, t[4], t[5], t[6], ax, ay, az); qApply(turned, 4, turned, 0, t[8], t[9], t[10]);
    const hx = turned[4], hy = turned[5], hz = turned[6];
    return Math.atan2(((hy * z - hz * y) * ax + (hz * x - hx * z) * ay + (hx * y - hy * x) * az) / long, hx * x + hy * y + hz * z);
  }

  /** How badly an arm with its elbow at t[0..2] cuts into the partner and the turf. */
  private cut(p: Floats, s: number, w: number, upper: number, lower: number, radius: Float64Array): number {
    const { mine, theirs, near, t } = this;
    for (let c = 0; c < 3; c++) { mine[c] = p[s + c]; mine[3 + c] = mine[6 + c] = t[c]; mine[9 + c] = p[w + c]; }
    let sum = Math.max(0, upper - t[1]) ** 2;
    for (let a = 0; a < 2; a++) for (let b = 0; b < COUNT; b++) {
      closest(mine, a * 6, theirs, b * 6, near);
      const depth = (a ? lower : upper) + radius[b] - near[3];
      if (depth > 0) sum += depth * depth;
    }
    return sum;
  }
}

/** A direction in the world, as a bone sees it. */
function into(out: Floats, o: number, q: Floats, i: number, x: number, y: number, z: number): void {
  back[0] = -q[i]; back[1] = -q[i + 1]; back[2] = -q[i + 2]; back[3] = q[i + 3];
  qApply(out, o, back, 0, x, y, z);
}
const back = new Float64Array(4);

/** Whether a move is one that two players share. */
export const isPaired = (id: string): id is MoveId => (PAIRED as readonly string[]).includes(id);
export const placeOf = (id: string): Hit | null => (HITS as Record<string, Hit>)[id] ?? null;
