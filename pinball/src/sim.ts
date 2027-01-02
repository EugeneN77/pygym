import RAPIER from '@dimforge/rapier2d-compat';
import { BALL_R, BUMPERS, DRAIN_Y, FLIPPER, GATE, HOLES, PLUNGER, RAMP, ROLLS, SLINGS, SOLIDS, TARGETS, WALLS, WALL_R, type Bank, type HoleId, type Layer, type P, type RollId } from './table';

export type SimEvent =
  | { t: 'bumper'; i: number } | { t: 'sling'; i: number } | { t: 'target'; i: number; bank: Bank }
  | { t: 'roll'; id: RollId } | { t: 'hole'; id: HoleId } | { t: 'eject'; id: HoleId }
  | { t: 'launch'; power: number } | { t: 'field' } | { t: 'drop' } | { t: 'drain'; left: number }
  | { t: 'flip'; side: 0 | 1 } | { t: 'wall'; v: number };

export interface Ball { id: number; body: RAPIER.RigidBody; col: RAPIER.Collider; layer: Layer; lane: boolean; z: number; inside: Set<string>; hole: { id: HoleId; t: number } | null; cool: number; still: number; deck: boolean; deckTime: number }

const F = 1, R = 2, G = 4, B0 = 8, B1 = 16;
const groups = (member: number, filter: number) => ((member << 16) | filter) >>> 0;
export const STEP = 1 / 480;
const GRAVITY = 38;
const RAMP_PULL = 90;
const MAX_V = 95;
const smooth = (t: number) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
const rampAngle = (x: number, y: number) => {
  const a = (Math.atan2(y - RAMP.c[1], x - RAMP.c[0]) * 180) / Math.PI;
  return a < -90 ? a + 360 : a;
};
/** Height of the raised layer under a point. */
export function deckHeight(x: number, y: number): number {
  if (y < RAMP.c[1] && x < -5.7) return RAMP.h;
  return RAMP.h * smooth((rampAngle(x, y) - RAMP.a0) / (RAMP.top - RAMP.a0));
}

export class Sim {
  balls: Ball[] = [];
  events: SimEvent[] = [];
  left = false;
  right = false;
  dead = false; // tilted: flippers and kickers off
  angles = [FLIPPER.rest, FLIPPER.rest];
  spin = [0, 0];
  time = 0;
  private world: RAPIER.World;
  private queue: RAPIER.EventQueue;
  private tags = new Map<number, { t: 'bumper' | 'sling' | 'target' | 'ball' | 'wall'; i: number }>();
  private flippers: RAPIER.RigidBody[] = [];
  private acc = 0;
  private nextId = 1;
  private hitCool = new Map<string, number>();

  static async create() { await RAPIER.init(); return new Sim(); }

  private constructor() {
    this.world = new RAPIER.World({ x: 0, y: -GRAVITY });
    this.world.timestep = STEP;
    this.queue = new RAPIER.EventQueue(true);
    for (const w of WALLS) this.chain(w.pts, w.layer, w.style === 'rubber' ? 0.5 : 0.3);
    for (const s of SOLIDS) this.chain([...s.pts, s.pts[0]], 0, 0.4);
    this.segment(GATE[0], GATE[1], 0.3, groups(G, B0), 'wall', 0);
    BUMPERS.forEach((b, i) => this.add(RAPIER.ColliderDesc.ball(b.r).setTranslation(b.p[0], b.p[1]), 0.6, b.layer ? groups(R, B1) : groups(F, B0), 'bumper', i));
    SLINGS.forEach((s, i) => {
      const o = 0.06;
      this.segment([s.a[0] + s.n[0] * o, s.a[1] + s.n[1] * o], [s.b[0] + s.n[0] * o, s.b[1] + s.n[1] * o], 0.5, groups(F, B0), 'sling', i);
    });
    TARGETS.forEach((t, i) => this.segment(t.a, t.b, 0.45, groups(F, B0), 'target', i));
    for (const side of [0, 1]) {
      const s = side ? -1 : 1;
      const pts: number[] = [];
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2, tip = Math.cos(a) * s > 0;
        pts.push(Math.cos(a) * (tip ? FLIPPER.r1 : FLIPPER.r0) + (tip ? s * FLIPPER.len : 0), Math.sin(a) * (tip ? FLIPPER.r1 : FLIPPER.r0));
      }
      const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(-s * FLIPPER.px, FLIPPER.py).setRotation(s * FLIPPER.rest));
      const col = this.world.createCollider(RAPIER.ColliderDesc.convexHull(new Float32Array(pts))!.setRestitution(0.25).setFriction(0.3).setCollisionGroups(groups(F, B0)), body);
      this.tags.set(col.handle, { t: 'wall', i: -1 });
      this.flippers.push(body);
    }
  }

  private add(d: RAPIER.ColliderDesc, rest: number, g: number, t: 'bumper' | 'sling' | 'target' | 'wall', i: number) {
    const c = this.world.createCollider(d.setRestitution(rest).setFriction(0.08).setCollisionGroups(g));
    this.tags.set(c.handle, { t, i });
  }
  private segment(a: P, b: P, rest: number, g: number, t: 'sling' | 'target' | 'wall', i: number) {
    const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
    if (len < 1e-4) return;
    this.add(RAPIER.ColliderDesc.capsule(len / 2, WALL_R).setTranslation((a[0] + b[0]) / 2, (a[1] + b[1]) / 2).setRotation(Math.atan2(dy, dx) - Math.PI / 2), rest, g, t, i);
  }
  private chain(pts: P[], layer: Layer, rest: number) {
    for (let i = 1; i < pts.length; i++) this.segment(pts[i - 1], pts[i], rest, layer ? groups(R, B1) : groups(F, B0), 'wall', 0);
  }

  addBall(at: P = PLUNGER, lane = true, v: P = [0, 0]): Ball {
    const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(at[0], at[1]).setLinvel(v[0], v[1]).setCcdEnabled(true).setLinearDamping(0.06).setCanSleep(false));
    const col = this.world.createCollider(RAPIER.ColliderDesc.ball(BALL_R).setRestitution(0.3).setFriction(0.08).setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS), body);
    const b: Ball = { id: this.nextId++, body, col, layer: 0, lane, z: 0, inside: new Set(), hole: null, cool: 0, still: 0, deck: false, deckTime: 0 };
    this.tags.set(col.handle, { t: 'ball', i: b.id });
    this.regroup(b);
    this.balls.push(b);
    return b;
  }
  private regroup(b: Ball) {
    b.col.setCollisionGroups(b.layer ? groups(B1, R | B1) : groups(B0, F | B0 | (b.lane ? 0 : G)));
  }
  removeBall(b: Ball) {
    this.tags.delete(b.col.handle);
    this.world.removeRigidBody(b.body);
    this.balls = this.balls.filter((x) => x !== b);
  }
  clear() { for (const b of [...this.balls]) this.removeBall(b); }

  get ready() { return this.balls.find((b) => b.lane && b.body.translation().y < PLUNGER[1] + 0.3 && Math.abs(b.body.linvel().y) < 3); }
  launch(power: number) {
    const b = this.ready;
    if (!b) return false;
    b.body.setLinvel({ x: 0, y: 30 + 42 * Math.min(1, Math.max(0, power)) }, true);
    this.events.push({ t: 'launch', power });
    return true;
  }
  nudge(dx: number, dy: number) {
    for (const b of this.balls) if (!b.hole && !b.lane) { const v = b.body.linvel(); b.body.setLinvel({ x: v.x + dx, y: v.y + dy }, true); }
  }

  /** Advance by real time; returns the events since the last call. */
  update(dt: number): SimEvent[] {
    this.acc += Math.min(dt, 0.05);
    while (this.acc >= STEP) { this.acc -= STEP; this.tick(); }
    const e = this.events;
    this.events = [];
    return e;
  }

  private tick() {
    this.time += STEP;
    [this.left, this.right].forEach((held, side) => {
      const on = held && !this.dead, s = side ? -1 : 1, prev = this.angles[side];
      const next = on ? Math.min(FLIPPER.up, prev + FLIPPER.speedUp * STEP) : Math.max(FLIPPER.rest, prev - FLIPPER.speedDown * STEP);
      if (on && prev === FLIPPER.rest) this.events.push({ t: 'flip', side: side as 0 | 1 });
      this.angles[side] = next;
      this.flippers[side].setNextKinematicRotation(s * next);
    });
    for (const b of this.balls) if (b.layer && !b.hole) {
      const p = b.body.translation(), a = rampAngle(p.x, p.y);
      if (p.y > RAMP.c[1] || p.x > -5.7) {
        const e = 0.5, slope = (RAMP.h * (smooth((a + e - RAMP.a0) / (RAMP.top - RAMP.a0)) - smooth((a - e - RAMP.a0) / (RAMP.top - RAMP.a0)))) / (((2 * e * Math.PI) / 180) * 3.2);
        const t = (a * Math.PI) / 180, k = RAMP_PULL * slope * STEP, v = b.body.linvel();
        let x = v.x + Math.sin(t) * k, y = v.y - Math.cos(t) * k;
        if (a > 135 && !b.deck) { b.deck = true; this.events.push({ t: 'roll', id: 'ramp' }); }
        if (b.deck && a < 135) { // one-way flap at the top of the ramp
          const vt = -Math.sin(t) * x + Math.cos(t) * y;
          if (vt < 4) { x += -Math.sin(t) * (4 - vt); y += Math.cos(t) * (4 - vt); }
        }
        b.body.setLinvel({ x, y }, true);
      }
    }
    this.world.step(this.queue);
    this.queue.drainCollisionEvents((h1, h2, started) => { if (started) this.hit(h1, h2); });
    for (const b of [...this.balls]) this.after(b);
  }

  private hit(h1: number, h2: number) {
    let a = this.tags.get(h1), o = this.tags.get(h2);
    if (!a || !o) return;
    if (a.t !== 'ball') [a, o] = [o, a];
    const b = this.balls.find((x) => x.id === a!.i);
    if (!b || a.t !== 'ball') return;
    const v = b.body.linvel(), p = b.body.translation();
    const kick = (nx: number, ny: number, out: number) => {
      const vn = v.x * nx + v.y * ny, add = Math.max(out, vn) - vn;
      b.body.setLinvel({ x: v.x + nx * add, y: v.y + ny * add }, true);
    };
    const key = `${o.t}${o.i}`, fresh = this.time - (this.hitCool.get(key) ?? -9) > 0.09;
    if (o.t === 'bumper') {
      const c = BUMPERS[o.i], dx = p.x - c.p[0], dy = p.y - c.p[1], l = Math.hypot(dx, dy) || 1;
      // Deck bumpers go quiet after a while so that a ball can never be trapped up there.
      if (!this.dead && b.deckTime < 8) kick(dx / l, dy / l, c.layer ? 14 : 27);
      if (fresh) this.events.push({ t: 'bumper', i: o.i });
    } else if (o.t === 'sling') {
      const n = SLINGS[o.i].n;
      if (!this.dead) kick(n[0], n[1], 27);
      if (fresh) this.events.push({ t: 'sling', i: o.i });
    } else if (o.t === 'target') {
      if (fresh) this.events.push({ t: 'target', i: o.i, bank: TARGETS[o.i].bank });
    } else { const s = Math.hypot(v.x, v.y); if (s > 8) this.events.push({ t: 'wall', v: s }); return; }
    this.hitCool.set(key, this.time);
  }

  private after(b: Ball) {
    const body = b.body;
    b.cool = Math.max(0, b.cool - STEP);
    if (b.hole) {
      b.hole.t -= STEP;
      b.z = -0.7;
      if (b.hole.t <= 0) {
        const from = b.hole.id, id: HoleId = from === 'wormA' ? 'wormB' : from === 'wormB' ? 'wormA' : 'hyper';
        const h = HOLES.find((x) => x.id === id)!;
        body.setEnabled(true);
        body.setTranslation({ x: h.p[0], y: h.p[1] }, true);
        body.setLinvel({ x: h.out[0], y: h.out[1] }, true);
        b.hole = null; b.cool = 0.8; b.z = 0;
        this.events.push({ t: 'eject', id });
      }
      return;
    }
    const p = body.translation(), v = body.linvel();
    const speed = Math.hypot(v.x, v.y);
    if (speed > MAX_V) body.setLinvel({ x: (v.x * MAX_V) / speed, y: (v.y * MAX_V) / speed }, true);
    if (b.lane) {
      if (p.y < PLUNGER[1]) { body.setTranslation({ x: PLUNGER[0], y: PLUNGER[1] }, true); if (v.y < 0) body.setLinvel({ x: 0, y: v.y < -6 ? -v.y * 0.25 : 0 }, true); }
      const [g0, g1] = GATE, side = (g1[0] - g0[0]) * (p.y - g0[1]) - (g1[1] - g0[1]) * (p.x - g0[0]);
      if (p.x < 0 && side / Math.hypot(g1[0] - g0[0], g1[1] - g0[1]) > BALL_R + WALL_R + 0.05) { b.lane = false; this.regroup(b); this.events.push({ t: 'field' }); }
      return;
    }
    // Ramp mouth: change layer when crossing its lower edge.
    const a = rampAngle(p.x, p.y), rr = Math.hypot(p.x - RAMP.c[0], p.y - RAMP.c[1]);
    if (b.layer === 0 && p.x > -3.9 && rr > RAMP.r0 && rr < RAMP.r1 && a > RAMP.a0 && a < 40) { b.layer = 1; this.regroup(b); }
    else if (b.layer === 1 && p.x > -4.2 && a < RAMP.a0) { b.layer = 0; b.deck = false; this.regroup(b); }
    else if (b.layer === 1 && p.y < 7.5) {
      b.layer = 0; b.deck = false; this.regroup(b);
      body.setLinvel({ x: v.x * 0.3, y: Math.max(v.y, -8) }, true);
      this.events.push({ t: 'drop' });
    }
    b.deckTime = b.layer ? b.deckTime + STEP : 0;
    const goal = b.layer ? deckHeight(p.x, p.y) : 0;
    b.z = goal >= b.z ? goal : Math.max(goal, b.z - 9 * STEP);
    for (const r of ROLLS) if (r.layer === b.layer) {
      const inside = Math.hypot(p.x - r.p[0], p.y - r.p[1]) < r.r;
      if (inside && !b.inside.has(r.id)) { b.inside.add(r.id); this.events.push({ t: 'roll', id: r.id }); }
      else if (!inside) b.inside.delete(r.id);
    }
    if (b.layer === 0 && !b.cool && speed < 48) for (const h of HOLES) if (Math.hypot(p.x - h.p[0], p.y - h.p[1]) < 0.55) {
      b.hole = { id: h.id, t: h.id === 'hyper' ? 1.1 : 0.7 };
      body.setLinvel({ x: 0, y: 0 }, true);
      body.setEnabled(false);
      body.setTranslation({ x: h.p[0], y: h.p[1] }, false);
      this.events.push({ t: 'hole', id: h.id });
      return;
    }
    // Free a ball that has come to rest anywhere except on a raised flipper.
    const cradled = p.y < 4.5 && (this.left || this.right);
    b.still = speed < 1.2 && !cradled ? b.still + STEP : 0;
    if (b.still > 2) { b.still = 0; body.setLinvel({ x: (Math.random() - 0.5) * 24, y: 14 + Math.random() * 10 }, true); }
    if (p.y < DRAIN_Y || !Number.isFinite(p.x)) { this.removeBall(b); this.events.push({ t: 'drain', left: this.balls.length }); }
  }
}
