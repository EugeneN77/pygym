import { anim, blend } from '../config/anim';
import { clamp, qApply, qAxis, qBetween, qBlend, qHalfTwist, qMul, smooth } from '../core/math';
import { createRng } from '../core/rng';
import { sampleClip, type ClipSet } from './clips';
import { FootLock, type FootWish } from './footlock';
import { Inertia } from './inertia';
import { gaitFor, newGait, type Gait } from './locomotion';
import type { PlayerPack } from './playerPack';
import { BONE, BONES, LEVEL_BONES } from './skeleton';

/** What the game tells the animator about one player each frame. */
export interface AgentState {
  x: number; z: number;
  /** Radians. 0 faces -Z, positive turns to the right. */
  heading: number;
  /** Metres per second. */
  speed: number;
  /** Radians per second, positive to the right. */
  turnRate: number;
  /** Metres per second squared, negative when braking. */
  accel: number;
  /** Detail: 0 near, 1 middle, 2 far. */
  level: 0 | 1 | 2;
  build: number;
}

/** Longest single step, seconds. Longer frames are split. */
export const MAX_STEP = 1 / 15;
/** Most time simulated for one frame, seconds, however long it took. */
const MAX_FRAME = 0.25;
/** A bone set stays in use this long after a player drops to a lower level, while the two meshes cross-fade. */
const LEVEL_HOLD = 0.35;
/** A change of speed this sudden, m/s in one frame, is a new movement rather than an acceleration. */
const SUDDEN = 1;

/** Ball of the foot to the tip of the boot, metres. */
const TOE_LENGTH = 0.07;
/** Furthest a heel lifts beyond the animation to keep the toes planted, radians. */
const MAX_PEEL = 0.7;
/** Fastest a heel lifts or settles that way, radians per second. */
const PEEL_SPEED = 9;

const N = BONES.length, REFERENCE_BUILD = 3, RAD = Math.PI / 180;
const KIT = ['hemFront', 'hemBack', 'hemL', 'hemR', 'shortsFrontL', 'shortsBackL', 'shortsFrontR', 'shortsBackR'].map(n => BONE[n]);
/** Twist bone, the bone whose spin it shares, the far end of that limb, and whether it adds half the spin or takes half away. */
const TWISTS: [twist: number, from: number, end: number, sign: 1 | -1][] = ['L', 'R'].flatMap(s => [
  [BONE[`thighTwist${s}`], BONE[`thigh${s}`], BONE[`calf${s}`], -1],
  [BONE[`upperArmTwist${s}`], BONE[`upperArm${s}`], BONE[`foreArm${s}`], -1],
  [BONE[`foreArmTwist${s}`], BONE[`hand${s}`], BONE[`hand${s}`], 1],
] as [number, number, number, 1 | -1][]);
const LEGS = ['L', 'R'].map(s => ({ thigh: BONE[`thigh${s}`], calf: BONE[`calf${s}`], foot: BONE[`foot${s}`], toe: BONE[`toe${s}`] }));

const isExtra = (i: number) => KIT.includes(i) || BONES[i].name.includes('Twist') || i === BONE.ballSocket;
/** Bones to work out at each level, parents included. Extras follow the limbs once the feet are placed. */
const SETS = LEVEL_BONES.map(list => {
  const all = new Set<number>();
  for (let i of list) for (; i >= 0; i = BONES[i].parent) all.add(i);
  const bones = [...all].sort((a, b) => a - b);
  return { bones, body: bones.filter(i => !isExtra(i)), clip: bones.filter(i => !isExtra(i) && i > 0), extra: bones.filter(isExtra) };
});

interface Body {
  legs: number;
  /** Joint positions in the bind pose. */
  bind: Float64Array;
  /** Resting height of the ball of the foot. */
  ground: number;
  thigh: number; calf: number;
}

function measure(pack: PlayerPack, build: number): Body {
  const bind = new Float64Array(N * 3);
  BONES.forEach((b, i) => {
    for (let c = 0; c < 3; c++) bind[i * 3 + c] = pack.bindLocal[(build * N + i) * 3 + c] + (b.parent < 0 ? 0 : bind[b.parent * 3 + c]);
  });
  const gap = (a: number, b: number) => Math.hypot(...[0, 1, 2].map(c => bind[a * 3 + c] - bind[b * 3 + c]));
  const { thigh, calf, foot, toe } = LEGS[0];
  return { bind, legs: 1, ground: bind[toe * 3 + 1], thigh: gap(thigh, calf), calf: gap(calf, foot) };
}

export class Animator {
  /** Count × 71 × 12: world × inverse bind, as row-major 3×4. */
  readonly pose: Float32Array;
  /** Two per player, left then right: 1 while that foot is held on the turf. */
  readonly planted: Uint8Array;

  private readonly bodies: Body[];
  private readonly joints: Float32Array;
  private readonly feet: FootLock;
  private readonly inertia: Inertia;

  // Per player.
  private readonly phases: Float64Array;
  private readonly idle: Float64Array;
  private readonly rhythm: Float32Array;
  private readonly carriage: Float32Array; // elbow left, elbow right, shoulders, back
  private readonly tilt: Float32Array; // sideways, forwards
  private readonly drop: Float32Array;
  private readonly heel: Float32Array;
  private readonly cloth: Float32Array; // angle and speed for each kit bone
  private readonly detail: Uint8Array;
  private readonly detailTime: Float32Array;
  private readonly last: Float64Array; // x, z, speed, hip height; NaN before the first frame
  private readonly shown: Float32Array;
  private readonly before: Float32Array;
  private readonly rootShown: Float32Array;
  private readonly rootLeft: Float32Array; // x, y, z, time
  private lastDt = 1 / 60;

  // Scratch, reused for every player.
  private readonly q = new Float64Array(N * 4);
  private readonly local = new Float64Array(N * 4);
  private readonly mix = new Float64Array(N * 4);
  private readonly then = new Float64Array(N * 4);
  private readonly p = new Float64Array(N * 3);
  private readonly root = new Float64Array(3);
  private readonly mixRoot = new Float64Array(3);
  private readonly t = new Float64Array(16);
  private readonly peel = new Float64Array(2);
  private readonly gait: Gait = newGait();
  private readonly wish: FootWish = { contact: false, x: 0, y: 0, z: 0, heading: 0, ground: 0, standing: false };

  constructor(private readonly clips: ClipSet, pack: PlayerPack, private readonly count: number, seed: number) {
    this.bodies = pack.builds.map((_, b) => measure(pack, b));
    const ref = this.bodies[REFERENCE_BUILD], full = ref.thigh + ref.calf;
    for (const b of this.bodies) b.legs = (b.thigh + b.calf) / full;

    this.pose = new Float32Array(count * N * 12);
    this.joints = new Float32Array(count * N * 3);
    this.feet = new FootLock(count); this.planted = this.feet.planted;
    this.inertia = new Inertia(count);
    this.phases = new Float64Array(count); this.idle = new Float64Array(count);
    this.rhythm = new Float32Array(count); this.carriage = new Float32Array(count * 4);
    this.tilt = new Float32Array(count * 2); this.drop = new Float32Array(count); this.heel = new Float32Array(count * 2);
    this.cloth = new Float32Array(count * KIT.length * 2);
    this.detail = new Uint8Array(count); this.detailTime = new Float32Array(count);
    this.last = new Float64Array(count * 4).fill(NaN);
    this.shown = new Float32Array(count * N * 4); this.before = new Float32Array(count * N * 4);
    this.rootShown = new Float32Array(count * 3); this.rootLeft = new Float32Array(count * 4).fill(9);

    const spread = anim.armSpreadDeg * RAD;
    for (let i = 0; i < count; i++) {
      const rng = createRng(seed).fork(`stride ${i}`);
      this.phases[i] = rng.next(); this.idle[i] = rng.next();
      this.rhythm[i] = 1 + rng.range(-anim.rhythmSpread, anim.rhythmSpread);
      const bend = rng.range(0, 1.5 * spread);
      this.carriage.set([bend + rng.range(0, spread / 2), bend + rng.range(0, spread / 2), rng.range(0, spread), rng.range(-2, 2) * RAD], i * 4);
    }
  }

  /** Strides taken so far, plus where the player started in the loop. */
  phase(agent: number): number { return this.phases[agent]; }

  /** World position of a joint in the last pose. Only for bones drawn at the player's level. */
  jointWorld(agent: number, bone: number, out: Float32Array): void {
    for (let c = 0; c < 3; c++) out[c] = this.joints[(agent * N + bone) * 3 + c];
  }

  update(dt: number, agents: readonly AgentState[]): void {
    const time = Math.min(dt, MAX_FRAME);
    if (!(time > 0)) return;
    for (let i = 0; i < this.count; i++) this.animate(i, agents[i], time);
    this.lastDt = time;
  }

  private animate(i: number, a: AgentState, dt: number): void {
    const { local, last, root } = this, body = this.bodies[a.build], l = i * 4;
    // Keep the finer bone set alive while the renderer still fades it out.
    if (a.level <= this.detail[i]) { this.detail[i] = a.level; this.detailTime[i] = 0; }
    else if ((this.detailTime[i] += dt) > LEVEL_HOLD) { this.detail[i] = a.level; this.detailTime[i] = 0; }
    const set = SETS[this.detail[i]], fresh = Number.isNaN(last[l]);

    const gait = gaitFor(this.clips, a.speed, body.legs, this.rhythm[i], this.gait);
    const phaseBefore = this.phases[i], idleBefore = this.idle[i];
    this.phases[i] += gait.rate * dt;
    this.idle[i] += dt * this.clips.fps / this.clips.loops[0].frames;

    this.sample(set.clip, gait, this.phases[i], this.idle[i], local, root);
    if (!fresh && Math.abs(a.speed - last[l + 2]) > SUDDEN) {
      this.sample(set.clip, gait, phaseBefore, idleBefore, this.then, this.mixRoot);
      this.inertia.start(i, blend.run, set.clip, this.shown, i * N * 4, this.before, i * N * 4, this.then, local, this.lastDt);
      for (let c = 0; c < 3; c++) this.rootLeft[l + c] = this.rootShown[i * 3 + c] - this.mixRoot[c];
      this.rootLeft[l + 3] = 0;
    }
    this.inertia.apply(i, dt, set.clip, local);
    const left = 1 - smooth((this.rootLeft[l + 3] += dt) / blend.run);
    if (left > 0) for (let c = 0; c < 3; c++) root[c] += this.rootLeft[l + c] * left;
    this.remember(i, set.clip);

    const moved = Math.hypot(a.x - last[l], a.z - last[l + 1]);
    if (fresh || dt > 2 * MAX_STEP || moved > a.speed * dt * 1.5 + 0.5) this.feet.reset(i);

    this.lean(i, a, dt);
    this.stand(i, a, body, set.body);
    if (this.detail[i] < 2 && anim.footLock) this.plant(i, a, body, gait, dt); else this.feet.reset(i);
    this.finish(i, a, body, set.extra, dt, fresh);
    last[l] = a.x; last[l + 1] = a.z; last[l + 2] = a.speed; last[l + 3] = this.p[BONE.pelvis * 3 + 1];
    this.write(i, body, set.bones);
  }

  /** Mixes the two loops around the current speed. Standing keeps its own clock. */
  private sample(bones: readonly number[], g: Gait, phase: number, idle: number, rot: Float64Array, root: Float64Array): void {
    const { loops } = this.clips;
    if (g.mix < 1) sampleClip(loops[g.a], g.a === 0 ? idle : phase, bones, rot, root);
    if (g.mix <= 0) return;
    if (g.mix >= 1) { sampleClip(loops[g.b], phase, bones, rot, root); return; }
    sampleClip(loops[g.b], phase, bones, this.mix, this.t);
    for (let k = 0; k < bones.length; k++) qBlend(rot, bones[k] * 4, rot, bones[k] * 4, this.mix, bones[k] * 4, g.mix);
    for (let c = 0; c < 3; c++) root[c] += (this.t[c] - root[c]) * g.mix;
  }

  private remember(i: number, bones: readonly number[]): void {
    const at = i * N * 4, { shown, before, local } = this;
    for (let k = 0; k < bones.length; k++) for (let c = 0; c < 4; c++) {
      const b = bones[k] * 4 + c;
      before[at + b] = shown[at + b]; shown[at + b] = local[b];
    }
    for (let c = 0; c < 3; c++) this.rootShown[i * 3 + c] = this.root[c];
  }

  /** Leans into turns and accelerations, a moment after they begin. */
  private lean(i: number, a: AgentState, dt: number): void {
    const most = anim.maxLeanDeg * RAD, side = Math.atan(a.speed * a.turnRate / 9.81);
    const ahead = Math.max(-anim.maxBrakeLeanDeg * RAD, Math.atan(a.accel / 9.81) * 0.8);
    const size = Math.hypot(side, ahead), fit = size > most ? most / size : 1, follow = 1 - Math.exp(-dt / anim.leanTime);
    this.tilt[i * 2] += (side * fit - this.tilt[i * 2]) * follow;
    this.tilt[i * 2 + 1] += (ahead * fit - this.tilt[i * 2 + 1]) * follow;
  }

  /** Turns local rotations into world rotations and positions. */
  private stand(i: number, a: AgentState, body: Body, bones: readonly number[]): void {
    const { q, p, local, t, root } = this, { bind, legs } = body, c = i * 4;
    // Small differences in how each player carries arms and back.
    qAxis(t, 0, 0, 0, 1, -this.carriage[c + 2]); qMul(local, BONE.upperArmL * 4, t, 0, local, BONE.upperArmL * 4);
    qAxis(t, 0, 0, 0, 1, this.carriage[c + 2]); qMul(local, BONE.upperArmR * 4, t, 0, local, BONE.upperArmR * 4);
    this.bendElbow(BONE.upperArmL, BONE.foreArmL, bind, this.carriage[c]);
    this.bendElbow(BONE.upperArmR, BONE.foreArmR, bind, this.carriage[c + 1]);
    qAxis(t, 0, 1, 0, 0, this.carriage[c + 3]); qMul(local, BONE.spine1 * 4, t, 0, local, BONE.spine1 * 4);

    // t[4..7] is the heading, t[8..11] undoes part of the lean at the neck and again at the head.
    const side = this.tilt[i * 2], ahead = this.tilt[i * 2 + 1], size = Math.hypot(side, ahead);
    const ax = size > 1e-5 ? -ahead / size : 1, az = size > 1e-5 ? -side / size : 0; // tips the body towards the lean
    qAxis(t, 4, 0, 1, 0, -a.heading);
    qAxis(t, 0, ax, 0, az, size); qMul(q, 0, t, 4, t, 0);
    qApply(t, 12, t, 4, ax, 0, az);
    qAxis(t, 8, t[12], 0, t[14], -size * anim.headLevel / 2);
    p[0] = a.x; p[1] = 0; p[2] = a.z;

    for (let k = 1; k < bones.length; k++) {
      const b = bones[k], parent = BONES[b].parent;
      qMul(q, b * 4, q, parent * 4, local, b * 4);
      if (b === BONE.neck1 || b === BONE.head) qMul(q, b * 4, t, 8, q, b * 4);
      if (b === BONE.pelvis) qApply(p, b * 3, q, 0, root[0] * legs, root[1] * legs, root[2] * legs);
      else qApply(p, b * 3, q, parent * 4, bind[b * 3] - bind[parent * 3], bind[b * 3 + 1] - bind[parent * 3 + 1], bind[b * 3 + 2] - bind[parent * 3 + 2]);
      for (let n = 0; n < 3; n++) p[b * 3 + n] += p[parent * 3 + n];
    }
  }

  private bendElbow(upper: number, lower: number, bind: Float64Array, angle: number): void {
    // The hinge is square to the arm and to straight ahead.
    const x = bind[lower * 3] - bind[upper * 3], y = bind[lower * 3 + 1] - bind[upper * 3 + 1], n = Math.hypot(x, y);
    qAxis(this.t, 0, -y / n, x / n, 0, angle);
    qMul(this.local, lower * 4, this.t, 0, this.local, lower * 4);
  }

  /** Holds planted feet, reaches the others to match the ground, and bends the legs to suit. */
  private plant(i: number, a: AgentState, body: Body, gait: Gait, dt: number): void {
    const { q, p, t, wish, feet, local, mix } = this, { bind } = body;
    const fx = Math.sin(a.heading), fz = -Math.cos(a.heading);
    const side = this.tilt[i * 2], ahead = this.tilt[i * 2 + 1], size = Math.hypot(side, ahead);
    qAxis(t, 4, 0, 1, 0, -a.heading);
    if (size > 1e-5) qApply(t, 12, t, 4, -ahead / size, 0, -side / size); else { t[12] = 1; t[14] = 0; }
    qAxis(t, 0, t[12], 0, t[14], -size); // feet stay flat however far the body leans

    let sink = 0;
    for (let f = 0; f < 2; f++) {
      const { thigh, foot, toe } = LEGS[f], along = (p[toe * 3] - a.x) * fx + (p[toe * 3 + 2] - a.z) * fz, more = along * (gait.reach - 1);
      const at = this.phases[i] + f * 0.5;
      wish.contact = at - Math.floor(at) < gait.stance;
      wish.x = p[toe * 3] + fx * more; wish.y = p[toe * 3 + 1]; wish.z = p[toe * 3 + 2] + fz * more;
      wish.heading = a.heading; wish.ground = body.ground; wish.standing = gait.a === 0 && gait.mix < 0.35;
      let to = feet.place(i, f, wish, dt);
      for (let again = 0; ; again++) {
        // Foot direction first, then the ankle that puts the ball of the foot on its spot.
        qAxis(t, 8, 0, 1, 0, -to[3]);
        qMul(mix, f * 4, t, 0, q, foot * 4); qMul(mix, f * 4, t, 8, mix, f * 4);
        const flat = Math.max(0, this.heel[i * 2 + f] - PEEL_SPEED * dt), most = Math.min(MAX_PEEL, this.heel[i * 2 + f] + PEEL_SPEED * dt);
        this.peel[f] = flat;
        let need = this.ankle(f, to, body, flat);
        if (!feet.planted[i * 2 + f]) break;
        // Too far behind to reach flat-footed: lift the heel, as a real push-off does.
        if (need > 0 && (this.then[f * 3] - p[thigh * 3]) * fx + (this.then[f * 3 + 2] - p[thigh * 3 + 2]) * fz < 0) {
          let low = flat, high = most;
          for (let n = 0; n < 7; n++) { const half = (low + high) / 2; if (this.ankle(f, to, body, half) > 0) low = half; else high = half; }
          this.peel[f] = high; need = this.ankle(f, to, body, high);
        }
        // Sink the hips a little if that lets the leg reach. If not, let the foot go.
        if (need < 0.09 || again) { if (need < 9) sink = Math.max(sink, need); break; }
        feet.letGo(i, f, wish); to = feet.place(i, f, wish, 0);
      }
      this.heel[i * 2 + f] = this.peel[f];
    }
    this.drop[i] = Math.max(sink, this.drop[i] * Math.exp(-dt / 0.08));
    const drop = this.drop[i];
    if (drop > 1e-5) for (let b = 1; b < N; b++) p[b * 3 + 1] -= drop;

    for (let f = 0; f < 2; f++) {
      const { foot, toe } = LEGS[f];
      this.bendLeg(LEGS[f], body, this.then[f * 3], this.then[f * 3 + 1], this.then[f * 3 + 2]);
      for (let c = 0; c < 4; c++) q[foot * 4 + c] = mix[f * 4 + c];
      qMul(q, toe * 4, q, foot * 4, local, toe * 4); // toes stay flat while the heel peels
      this.liftHeel(f, a.heading); qMul(q, foot * 4, t, 0, q, foot * 4);
      qApply(p, toe * 3, q, foot * 4, bind[toe * 3] - bind[foot * 3], bind[toe * 3 + 1] - bind[foot * 3 + 1], bind[toe * 3 + 2] - bind[foot * 3 + 2]);
      for (let c = 0; c < 3; c++) p[toe * 3 + c] += p[foot * 3 + c];
      // Toes bend back rather than dig in.
      qApply(t, 12, q, toe * 4, 0, 0.005 - body.ground, -TOE_LENGTH);
      const dig = -(p[toe * 3 + 1] + t[13]) / TOE_LENGTH;
      if (dig > 0) { qAxis(t, 0, Math.cos(a.heading), 0, Math.sin(a.heading), Math.min(1, dig * 1.15)); qMul(q, toe * 4, t, 0, q, toe * 4); }
    }
  }

  /** Turn that raises the heel of a foot about the ball, into t[0..3]. */
  private liftHeel(f: number, heading: number): void {
    qAxis(this.t, 0, Math.cos(heading), 0, Math.sin(heading), -this.peel[f]);
  }

  /** Works out the ankle for a heel lifted by `peel`, and how much too far away it is, straight down. 9 means hopeless. */
  private ankle(f: number, to: Float64Array, body: Body, peel: number): number {
    const { t, p, mix, then } = this, { bind } = body, { thigh, foot, toe } = LEGS[f], reachable = (body.thigh + body.calf) * 0.999;
    qApply(t, 12, mix, f * 4, bind[toe * 3] - bind[foot * 3], bind[toe * 3 + 1] - bind[foot * 3 + 1], bind[toe * 3 + 2] - bind[foot * 3 + 2]);
    if (peel > 0) {
      const h = this.wish.heading;
      qAxis(t, 8, Math.cos(h), 0, Math.sin(h), -peel); qApply(t, 12, t, 8, t[12], t[13], t[14]);
    }
    for (let c = 0; c < 3; c++) then[f * 3 + c] = to[c] - t[12 + c];
    const flat = Math.hypot(then[f * 3] - p[thigh * 3], then[f * 3 + 2] - p[thigh * 3 + 2]);
    return flat < reachable ? p[thigh * 3 + 1] - then[f * 3 + 1] - Math.sqrt(reachable * reachable - flat * flat) : 9;
  }

  /** Two-bone solve: sets the knee for the distance, then swings the whole leg onto the target. */
  private bendLeg({ thigh, calf, foot }: (typeof LEGS)[0], body: Body, x: number, y: number, z: number): void {
    const { q, p, t } = this, h = thigh * 3, k = calf * 3, n = foot * 3, { bind } = body;
    const dx = x - p[h], dy = y - p[h + 1], dz = z - p[h + 2];
    const far = (body.thigh + body.calf) * 0.9995, near = Math.abs(body.thigh - body.calf) + 0.02;
    const d = clamp(Math.sqrt(dx * dx + dy * dy + dz * dz), near, far);

    qApply(t, 0, q, thigh * 4, -1, 0, 0); // the way the knee hinges
    const ux = p[k] - p[h], uy = p[k + 1] - p[h + 1], uz = p[k + 2] - p[h + 2];
    let wx = p[n] - p[k], wy = p[n + 1] - p[k + 1], wz = p[n + 2] - p[k + 2];
    const wn = wx * t[0] + wy * t[1] + wz * t[2], un = ux * t[0] + uy * t[1] + uz * t[2];
    // Parts of thigh and shin square to the hinge, and the angle between them now and as needed.
    const cx = uy * wz - uz * wy, cy = uz * wx - ux * wz, cz = ux * wy - uy * wx;
    const now = Math.atan2(cx * t[0] + cy * t[1] + cz * t[2], ux * wx + uy * wy + uz * wz - un * wn);
    const flatU = Math.sqrt(Math.max(1e-9, body.thigh * body.thigh - un * un)), flatW = Math.sqrt(Math.max(1e-9, body.calf * body.calf - wn * wn));
    const dot = (d * d - body.thigh * body.thigh - body.calf * body.calf) / 2 - un * wn;
    const wanted = Math.acos(clamp(dot / (flatU * flatW), -1, 0.99999));

    qAxis(t, 4, t[0], t[1], t[2], wanted - now);
    qMul(q, calf * 4, t, 4, q, calf * 4);
    qApply(t, 8, q, calf * 4, bind[n] - bind[k], bind[n + 1] - bind[k + 1], bind[n + 2] - bind[k + 2]);
    wx = ux + t[8]; wy = uy + t[9]; wz = uz + t[10];
    qBetween(t, 4, wx, wy, wz, dx, dy, dz);
    qMul(q, thigh * 4, t, 4, q, thigh * 4); qMul(q, calf * 4, t, 4, q, calf * 4);
    qApply(p, k, q, thigh * 4, bind[k] - bind[h], bind[k + 1] - bind[h + 1], bind[k + 2] - bind[h + 2]);
    qApply(p, n, q, calf * 4, bind[n] - bind[k], bind[n + 1] - bind[k + 1], bind[n + 2] - bind[k + 2]);
    for (let c = 0; c < 3; c++) { p[k + c] += p[h + c]; p[n + c] += p[k + c]; }
  }

  /** Twist bones, swinging kit and the ball socket follow the finished limbs. */
  private finish(i: number, a: AgentState, body: Body, bones: readonly number[], dt: number, fresh: boolean): void {
    if (bones.length === 0) return;
    const { q, p, t, local } = this, { bind } = body;
    for (let k = 0; k < bones.length; k++) for (let c = 0; c < 4; c++) local[bones[k] * 4 + c] = c === 3 ? 1 : 0;
    for (let k = 0; k < TWISTS.length; k++) {
      const [twist, from, end, sign] = TWISTS[k], parent = BONES[from].parent, start = BONES[end].parent;
      const x = bind[end * 3] - bind[start * 3], y = bind[end * 3 + 1] - bind[start * 3 + 1], z = bind[end * 3 + 2] - bind[start * 3 + 2], n = Math.hypot(x, y, z);
      // The bone's turn relative to its parent, after the feet were placed.
      t[0] = -q[parent * 4]; t[1] = -q[parent * 4 + 1]; t[2] = -q[parent * 4 + 2]; t[3] = q[parent * 4 + 3];
      qMul(t, 0, t, 0, q, from * 4);
      qHalfTwist(local, twist * 4, t, 0, x / n, y / n, z / n);
      for (let c = 0; c < 3; c++) local[twist * 4 + c] *= sign;
    }
    if (bones.includes(KIT[0])) this.swing(i, a, dt, fresh);
    for (let k = 0; k < bones.length; k++) {
      const b = bones[k], parent = BONES[b].parent;
      qMul(q, b * 4, q, parent * 4, local, b * 4);
      qApply(p, b * 3, q, parent * 4, bind[b * 3] - bind[parent * 3], bind[b * 3 + 1] - bind[parent * 3 + 1], bind[b * 3 + 2] - bind[parent * 3 + 2]);
      for (let c = 0; c < 3; c++) p[b * 3 + c] += p[parent * 3 + c];
    }
  }

  /** Kit bones are damped pendulums: cloth hangs down, but the body pushes it out of the way. */
  private swing(i: number, a: AgentState, dt: number, fresh: boolean): void {
    const { p, local, cloth } = this, fx = Math.sin(a.heading), fz = -Math.cos(a.heading), hip = BONE.pelvis * 3 + 1;
    const pitch = (from: number, to: number) => {
      const y = p[from * 3 + 1] - p[to * 3 + 1];
      return Math.atan2((p[to * 3] - p[from * 3]) * fx + (p[to * 3 + 2] - p[from * 3 + 2]) * fz, y);
    };
    const falling = fresh ? 0 : clamp((this.last[i * 4 + 3] - p[hip]) / dt, -1.5, 1.5);
    const flare = Math.max(0, falling) * 0.3 + Math.min(0.12, a.speed * 0.012), left = pitch(LEGS[0].thigh, LEGS[0].calf), right = pitch(LEGS[1].thigh, LEGS[1].calf);
    const steps = Math.ceil(dt / MAX_STEP - 1e-6), h = dt / steps;
    for (let k = 0; k < KIT.length; k++) {
      const leg = k < 6 ? left : right;
      // Positive swings forward (or right). The front panel cannot go back into the thigh, nor the back panel forward.
      const rest = k === 0 ? flare : k === 1 ? -flare : k === 2 ? -flare : k === 3 ? flare
        : k % 2 === 0 ? Math.max(0, -leg * 0.7) : Math.min(0, -leg * 0.7);
      const s = (i * KIT.length + k) * 2, target = rest * anim.clothSwing;
      if (fresh) { cloth[s] = target; cloth[s + 1] = 0; }
      for (let n = 0; n < steps; n++) {
        cloth[s + 1] += (260 * (target - cloth[s]) - 11 * cloth[s + 1]) * h;
        cloth[s] = clamp(cloth[s] + cloth[s + 1] * h, k % 2 === 0 && k !== 2 ? -0.04 : -1, k % 2 === 0 || k === 3 ? 1 : 0.04);
      }
      if (k === 2 || k === 3) qAxis(local, KIT[k] * 4, 0, 0, 1, cloth[s]); else qAxis(local, KIT[k] * 4, 1, 0, 0, cloth[s]);
    }
  }

  private write(i: number, body: Body, bones: readonly number[]): void {
    const { q, p, pose, joints } = this, { bind } = body;
    for (let k = 0; k < bones.length; k++) {
      const b = bones[k], m = (i * N + b) * 12, j = (i * N + b) * 3;
      const x = q[b * 4], y = q[b * 4 + 1], z = q[b * 4 + 2], w = q[b * 4 + 3], bx = bind[b * 3], by = bind[b * 3 + 1], bz = bind[b * 3 + 2];
      const r0 = 1 - 2 * (y * y + z * z), r1 = 2 * (x * y - w * z), r2 = 2 * (x * z + w * y);
      const r3 = 2 * (x * y + w * z), r4 = 1 - 2 * (x * x + z * z), r5 = 2 * (y * z - w * x);
      const r6 = 2 * (x * z - w * y), r7 = 2 * (y * z + w * x), r8 = 1 - 2 * (x * x + y * y);
      pose[m] = r0; pose[m + 1] = r1; pose[m + 2] = r2; pose[m + 3] = p[b * 3] - (r0 * bx + r1 * by + r2 * bz);
      pose[m + 4] = r3; pose[m + 5] = r4; pose[m + 6] = r5; pose[m + 7] = p[b * 3 + 1] - (r3 * bx + r4 * by + r5 * bz);
      pose[m + 8] = r6; pose[m + 9] = r7; pose[m + 10] = r8; pose[m + 11] = p[b * 3 + 2] - (r6 * bx + r7 * by + r8 * bz);
      joints[j] = p[b * 3]; joints[j + 1] = p[b * 3 + 1]; joints[j + 2] = p[b * 3 + 2];
    }
  }
}
