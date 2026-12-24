// Rugby union match simulation: laws, phases, ball flight and scoring. No rendering, no DOM; deterministic for a given seed.
import { HALF_W, GOAL, DEAD, POST, BAR, clamp, dist, lerp, makeRng } from './field.js';
import { attackShape, defenceShape, setPieceShape, aiCarrier, aiHalfback, pursue, bestDefender } from './ai.js';

export const STEP = 1 / 60;
export const DIFFICULTY = {
  easy: { speed: .93, tackle: -.12, userTackle: .1, rush: .82, pass: .9 },
  normal: { speed: .985, tackle: .03, userTackle: 0, rush: .97, pass: 1 },
  hard: { speed: 1.02, tackle: .09, userTackle: -.03, rush: 1.06, pass: 1.1 },
};
export const NO_INPUT = Object.freeze({ run: false, left: false, right: false, passL: false, passR: false });
const G = 9.81, TACKLE = .575, REACH = 1.02;

export class Match {
  /** opts: teams [user, opponent] from data/teams.js, halfSeconds (real), difficulty, seed, auto (AI plays both sides) */
  constructor({ teams, halfSeconds = 150, difficulty = 'normal', seed = 1, auto = false, kickoff }) {
    this.teams = teams; this.rng = makeRng(seed); this.halfSeconds = halfSeconds; this.diff = DIFFICULTY[difficulty]; this.auto = auto;
    this.score = [0, 0]; this.stats = [0, 1].map(() => ({ tries: 0, tackles: 0, missed: 0, passes: 0, metres: 0, turnovers: 0, conversions: 0, penalties: 0, possession: 0, scrums: 0, lineouts: 0 }));
    this.tryScorers = []; this.half = 1; this.clock = 0; this.time = 0; this.events = []; this.banner = null;
    this.players = teams.flatMap((t, ti) => t.players.map((p, i) => ({
      id: ti * 15 + i, team: ti, no: p.no, info: p, x: 0, z: 0, vx: 0, vz: 0, h: ti ? Math.PI : 0, goal: null, busy: 0, action: null, at: 0, dur: 1,
      max: (4.9 + 4.65 * p.speed) * (ti === 1 && !auto ? this.diff.speed : 1), acc: 11 + 6 * p.speed, str: p.strength, skill: p.skill, stam: 1, immune: {}, slot: -1, ready: false, side: 0 })));
    this.ball = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, held: null, mode: 'ground', spin: 0, to: null };
    this.control = null; this.prev = NO_INPUT; this.kickTeam = kickoff ?? (this.rng() < .5 ? 0 : 1); this.firstKick = this.kickTeam;
    this.startKickoff(this.kickTeam);
  }

  // ------------------------------------------------------------ helpers
  dir(t) { return t === 0 ? 1 : -1; }
  side(t) { return this.players.slice(t * 15, t * 15 + 15); }
  man(t, no) { return this.players[t * 15 + no - 1]; }
  get carrier() { return this.ball.held; }
  isAI(t) { return t === 1 || this.auto; }
  emit(type, data = {}) { this.events.push({ type, t: this.time, ...data }); }
  say(text, sub = '', secs = 2) { this.banner = { text, sub, until: this.time + secs }; }
  act(p, name, dur) { p.action = name; p.at = 0; p.dur = dur; }
  free(p) { return p.busy <= 0; }
  give(p) { const b = this.ball; b.held = p; b.mode = 'held'; b.looseFor = 0; b.to = null; b.vx = b.vy = b.vz = 0; p.gotAt = this.time; p.lane = null; if (this.poss !== p.team) { this.poss = p.team; this.phases = 0; } }
  place(p, x, z, h = this.dir(p.team) > 0 ? 0 : Math.PI) { p.goal = { x, z, face: h }; }
  setPhase(name, dur = 0) { this.phase = name; this.pt = 0; this.pdur = dur; }
  clearActions() { for (const p of this.players) { p.action = null; p.busy = 0; p.immune = {}; p.bind = false; } }
  get minute() { return Math.min(40, this.clock / this.halfSeconds * 40) + (this.half - 1) * 40; }
  timeUp() { return this.clock >= this.halfSeconds; }
  shotFor(t, x, z) { // distance and angle quality of a kick at goal
    const d = this.dir(t), dz = GOAL - z * d, dst = Math.hypot(x, dz), open = Math.abs(Math.atan2(x + POST, dz) - Math.atan2(x - POST, dz));
    return { dist: dst, open, chance: clamp(1.08 - dst / 78 - Math.abs(x) / 110, .2, .97) };
  }

  // ------------------------------------------------------------ restarts
  startKickoff(team) {
    this.clearActions(); this.kickTeam = team; this.poss = 1 - team; this.phases = 0; this.setPhase('kickoff', 2.6);
    const b = this.ball; Object.assign(b, { x: 0, y: .14, z: 0, held: null, mode: 'tee', vx: 0, vy: 0, vz: 0, to: null });
    const d = this.dir(team), k = this.man(team, 10); this.kicker = k;
    const line = [[-26, 1], [-20, 2], [-14, 4], [-8, 6], [8, 7], [14, 8], [20, 5], [26, 3], [-31, 11], [31, 14], [-4, 12], [12, 13], [3, 9], [0, 15]];
    for (const [x, no] of line) this.place(this.man(team, no), x, d * (no === 15 ? -22 : no === 9 ? -9 : -1.6));
    this.place(k, .9 * d, d * -4.5);
    const rec = [[-9, 11, 1], [9, 11, 3], [0, 13, 2], [-15, 18, 4], [15, 18, 5], [-7, 23, 6], [7, 23, 7], [0, 28, 8], [-2, 19, 9], [6, 33, 10], [-26, 26, 11], [-14, 32, 12], [16, 32, 13], [26, 26, 14], [0, 42, 15]];
    for (const [x, z, no] of rec) this.place(this.man(1 - team, no), x, d * z);
    this.teleport = this.time === 0;
    if (this.teleport) for (const p of this.players) { p.x = p.goal.x; p.z = p.goal.z; }
    this.control = null;
  }

  kickTo(p, x, z, hang) {
    const b = this.ball; b.held = null; b.to = null; b.mode = 'kick'; b.from = p.team; b.y = Math.max(b.y, .4);
    b.vx = (x - b.x) / hang; b.vz = (z - b.z) / hang; b.vy = (G * hang * hang / 2 - b.y + .9) / hang; b.land = { x, z, t: hang }; this.emit('kick');
  }

  /* The picture cuts to a set piece, so nobody has to jog 40 m to reach it. */
  gather(near) {
    for (const p of this.players) {
      const dx = p.x - p.goal.x, dz = p.z - p.goal.z, l = Math.hypot(dx, dz);
      if (l > near) { p.x = p.goal.x + dx / l * near; p.z = p.goal.z + dz / l * near; p.vx = p.vz = 0; }
    }
  }

  startScrum(team, x, z, why) {
    this.clearActions(); this.poss = team; this.phases = 0; this.stats[team].scrums++;
    const s = this.spot = { x: clamp(x, -HALF_W + 9, HALF_W - 9), z: clamp(z, -GOAL + 6, GOAL - 6) };
    this.setPhase('scrum', 6.2); this.push = 0; this.say(why || 'Scrum', `${this.teams[team].name} feed`, 2.4); this.emit('whistle', { short: true });
    Object.assign(this.ball, { held: this.man(team, 9), mode: 'held', to: null }); setPieceShape(this, 'scrum', s, team); this.gather(5); this.control = null;
  }
  startLineout(team, x, z) {
    this.clearActions(); this.poss = team; this.phases = 0; this.stats[team].lineouts++;
    const s = this.spot = { x: Math.sign(x) * HALF_W, z: clamp(z, -GOAL + 5, GOAL - 5) };
    this.setPhase('lineout', 5.6); this.say('Lineout', `${this.teams[team].name} throw`, 2); this.emit('whistle', { short: true });
    Object.assign(this.ball, { held: this.man(team, 2), mode: 'held', to: null }); setPieceShape(this, 'lineout', s, team); this.gather(4); this.control = null; this.thrown = false;
  }
  penalty(team, x, z, why) {
    this.stats[1 - team].penalties++; this.emit('whistle', {}); const d = this.dir(team), px = clamp(x, -30, 30), pz = clamp(z, -46, 44);
    const s = this.shotFor(team, px, pz);
    if (s.dist < 46) { this.startGoalKick(team, px, Math.min(pz * d, 45) * d, 3, why); return; }
    this.clearActions(); this.poss = team; this.setPhase('touchkick', 3.4); this.say('Penalty ' + this.teams[team].short, why + ' · kick to touch', 2.6);
    const k = this.man(team, 10); this.kicker = k; this.place(k, px, pz - d * .6); this.spot = { x: px, z: pz }; Object.assign(this.ball, { held: k, mode: 'held' }); this.done = false;
    for (const p of this.players) if (p !== k) this.place(p, clamp(p.x, -30, 30), pz + (p.team === team ? -d * (3 + p.no * .8) : d * (11 + (p.no % 5) * 2)));
  }
  startGoalKick(team, x, z, points, why) {
    this.clearActions(); this.poss = team; const d = this.dir(team), k = this.man(team, 10); this.kicker = k; this.setPhase('goalkick', 99);
    this.kick = { team, x, z, points, aim: 0, dir: 1, locked: false, t: 0, shot: this.shotFor(team, x, z), speed: 0, res: null };
    this.kick.speed = lerp(1.15, 2.1, clamp((this.kick.shot.dist - 15) / 35 + Math.abs(x) / 60, 0, 1));
    Object.assign(this.ball, { x, y: .2, z, held: null, mode: 'tee', vx: 0, vy: 0, vz: 0, to: null });
    const a = Math.atan2(-x, d * GOAL - z); this.kick.face = a;
    this.place(k, x - Math.sin(a) * 3.2 + Math.cos(a) * 1.5 * 1, z - Math.cos(a) * 3.2 - Math.sin(a) * 1.5, a);
    for (const p of this.players) if (p !== k) {
      const i = p.no - 1;
      if (p.team === team) this.place(p, clamp(x * .6 + ((i * 7) % 15 - 7) * 3.2, -32, 32), z - d * (9 + (i % 4) * 2.4)); else this.place(p, ((i % 8) - 3.5) * 1.6 * (i > 7 ? 1.4 : 1), d * (GOAL + (points === 2 ? .6 : 1) + Math.floor(i / 8) * 1.4), d > 0 ? Math.PI : 0);
    }
    this.say(points === 2 ? 'Conversion' : 'Penalty ' + this.teams[team].short, points === 2 ? k.info.name : `${why} · ${k.info.name} kicks at goal`, 2.6); this.control = team === 0 && !this.auto ? k : null;
  }

  lockKick(err) { // err: signed aim error, 0 = middle of the posts
    const k = this.kick; k.locked = true; k.t = 0; k.err = err; this.act(this.kicker, 'kick', 1.0); this.kicker.busy = 1.3; k.runup = .55;
  }

  addPoints(team, pts, kind) { this.score[team] += pts; this.emit('score', { team, pts, kind }); }

  scoreTry(p) {
    const t = p.team, d = this.dir(t); this.stats[t].tries++; this.addPoints(t, 5, 'try'); this.tryScorers.push({ team: t, name: p.info.last, min: Math.max(1, Math.ceil(this.minute)) });
    this.tryAt = { x: clamp(p.x, -HALF_W + 2, HALF_W - 2), team: t }; this.scorer = p; this.setPhase('try', 5.4); this.say('TRY!', `${p.info.name} · ${this.teams[t].name}`, 4.6); this.emit('try', { team: t });
    this.act(p, 'dive', .75); p.busy = 1.7; this.control = null;
    const b = this.ball; b.held = p;
    for (const q of this.players) if (q !== p) { q.action = null; q.busy = 0; if (q.team === t && dist(p, q) < 45) q.goal = { x: p.x + Math.cos(q.no * 2.4) * (1.4 + q.no * .13), z: p.z - d * (1 + Math.abs(Math.sin(q.no * 2.4)) * 1.6), pace: .8, look: p }; else { const near = dist(q, p) < 9, sx = Math.sign(q.x - p.x) || 1; q.goal = { x: clamp(near ? p.x + sx * 9 : q.x, -33, 33), z: near ? d * (GOAL - 5) : q.z - d * 2, pace: near ? .5 : .2 }; } }
  }

  // ------------------------------------------------------------ passing
  /** nearest onside team-mate on one side; s = +1 towards +x */
  receiver(p, s) {
    const d = this.dir(p.team); let best = null, bs = 1e9;
    for (const q of this.side(p.team)) {
      if (q === p || !this.free(q) || q.bind) continue;
      const dx = (q.x - p.x) * s, back = (p.z - q.z) * d; if (dx < 1.6 || dx > 24 || back < -.6 || back > 16) continue;
      const sc = dx + back * .55 + (q.no <= 5 ? 3 : 0) + (dx < 3 ? 4 : 0) + (this.nearestFoe(q) < 1.6 ? 5 : 0); if (sc < bs) { bs = sc; best = q; }
    }
    return best;
  }
  nearestFoe(p) { let m = 1e9; for (const q of this.side(1 - p.team)) if (this.free(q)) m = Math.min(m, dist(p, q)); return m; }

  pass(p, s, fast = 1) {
    const q = this.receiver(p, s); if (!q) { if (p.team === 0) this.emit('nopass'); return false; }
    const d = this.dir(p.team), b = this.ball, sp = 17.5 * fast; let t = dist(p, q) / sp;
    for (let i = 0; i < 3; i++) { const tx = q.x + q.vx * t, tz = q.z + q.vz * t; t = Math.hypot(tx - p.x, tz - p.z) / sp; }
    t = clamp(t, .22, 1.3);
    // lead him: he takes the ball at pace, as far upfield as he can legally get
    const tx = clamp(q.x + q.vx * t, -HALF_W + .8, HALF_W - .8); let tz = q.z + q.vz * t + d * clamp(t * 5.5, 1.2, 4.5); if ((p.z - tz) * d < .15) tz = p.z - d * .15; // never forward
    Object.assign(b, { x: p.x + s * .35, y: p.action === 'crouch' ? .35 : 1.05, z: p.z, held: null, mode: 'pass', to: q, from: p.team, passer: p, tl: t });
    b.vx = (tx - b.x) / t; b.vz = (tz - b.z) / t; b.vy = (1.15 - b.y + G * t * t / 2) / t; b.target = { x: tx, z: tz };
    // screen left is +x for a player facing +z, i.e. his own left
    this.act(p, s * d > 0 ? 'passL' : 'passR', .5); p.busy = .22; this.stats[p.team].passes++; this.hands = (this.hands || 0) + 1; this.emit('pass'); if (p.team === 0 && !this.auto) this.control = q; q.goal = { x: tx, z: tz, pace: 1 }; return true;
  }

  // ------------------------------------------------------------ contact
  tryTackle(d, c) {
    const u = !this.auto && d.team === 0, now = this.time, step = now - (c.stepAt ?? -9) < .38;
    const cs = Math.hypot(c.vx, c.vz), rel = ((d.x - c.x) * c.vx + (d.z - c.z) * c.vz) / (dist(d, c) * cs + .01); // 1 = in front of the runner
    let p = TACKLE + (d.str - c.str) * .5 + (d === this.control ? .1 : 0) + (u ? this.diff.userTackle : d.team === 1 && !this.auto ? this.diff.tackle : 0) - (step ? .30 : 0) - (rel < -.3 ? .12 : 0) - Math.max(0, cs - 7.5) * .05 + (rel > .8 && !step && this.hands <= 1 ? .2 : 0); // one-out and straight is easy to read
    const help = this.side(d.team).filter(q => q !== d && this.free(q) && dist(q, c) < 2).length; p = clamp(p + help * .14, .15, .97);
    if (this.rng.chance(p)) return this.completeTackle(d, c);
    this.stats[d.team].missed++; this.act(d, 'tackle', .7); d.busy = 1.5; d.vx *= .4; d.vz *= .4; c.immune[d.id] = now + 1.6; c.immune.any = now + 1; c.vx *= .95; c.vz *= .95; c.fendUntil = now + .45; this.emit('missed', { p: c }); return false;
  }
  completeTackle(d, c) {
    this.stats[d.team].tackles++; const s = Math.sign(d.x - c.x) || 1;
    this.act(c, s * this.dir(c.team) > 0 ? 'fall' : 'fallL', .62); this.act(d, 'tackle', .62); c.busy = 3.2; d.busy = 2.6; d.h = Math.atan2(c.x - d.x, c.z - d.z);
    const m = .34 + .25 * c.str; c.vx *= m; c.vz *= m; d.vx = c.vx * .9 + (c.x - d.x) * 1.2; d.vz = c.vz * .9 + (c.z - d.z) * 1.2; this.emit('tackle', { x: c.x, z: c.z });
    this.tackle = { c, d, t: 0 }; this.setPhase('tackled', .7); return true;
  }

  startRuck(x, z) {
    const { c, d } = this.tackle, t = c.team, dr = this.dir(t); this.phases++; this.spot = { x: clamp(x, -HALF_W + 1.5, HALF_W - 1.5), z };
    const near = tm => this.side(tm).filter(p => p !== c && p !== d && this.free(p) && p.no !== 9 && p.no !== 15 && p.no !== 10).sort((a, b) => dist(a, this.spot) - (a.no <= 8 ? 5 : 0) - dist(b, this.spot) + (b.no <= 8 ? 5 : 0));
    this.crash = this.hands <= 1 ? Math.min((this.crash || 0) + 1, 6) : 0; const at = near(t).slice(0, 3), df = near(1 - t).slice(0, 2); this.ruckers = [...at, ...df];
    at.forEach((p, i) => { p.bind = true; p.goal = { x: this.spot.x + (i - 1) * .75, z: z - dr * (i === 1 ? .55 : .8), face: dr > 0 ? 0 : Math.PI, pace: 1 }; });
    df.forEach((p, i) => { p.bind = true; p.goal = { x: this.spot.x + (i - .5) * .8, z: z + dr * .75, face: dr > 0 ? Math.PI : 0, pace: 1 }; });
    const eta = l => l.length ? dist(l[0], this.spot) / l[0].max : 3, adv = eta(at) - eta(df);
    this.ruckWon = !this.rng.chance(clamp(.045 + adv * .16 + Math.max(0, this.crash - 1) * .035, .02, .42)); this.ruckPen = this.rng.chance(.045);
    Object.assign(this.ball, { held: null, mode: 'ground', x: this.spot.x, y: .12, z: z - dr * .7, vx: 0, vy: 0, vz: 0, to: null });
    this.setPhase('ruck', this.rng.range(1.1, 1.7) + clamp(eta(at), 0, 1.4) * .5); this.control = null;
  }

  /** Ball is available at the base: the scrum-half (or nearest man) waits for a pass or a snipe. */
  halfback(team, x, z) {
    const n = this.man(team, 9); let h = n; if (!this.free(n) || dist(n, { x, z }) > 14) h = this.side(team).filter(p => this.free(p) && !p.bind).sort((a, b) => dist(a, { x, z }) - dist(b, { x, z }))[0] || n;
    this.poss = team; this.half9 = h; h.busy = 0; h.action = null; this.base = { x, z }; h.goal = { x, z, pace: 1 }; this.setPhase('base', 7); this.hands = 0; this.decide = this.time + this.rng.range(.35, 1.0); if (team === 0 && !this.auto) this.control = h; return h;
  }

  turnover(team, x, z, text) { this.stats[team].turnovers++; this.say('Turnover!', text || this.teams[team].name, 1.8); this.emit('turnover', { team }); this.halfback(team, x, z); }

  // ------------------------------------------------------------ main step
  step(input = NO_INPUT) {
    const dt = STEP; this.time += dt; this.pt += dt; const edge = k => input[k] && !this.prev[k];
    const live = ['open', 'tackled', 'ruck', 'base', 'scrum', 'lineout'].includes(this.phase); if (live) { this.clock += dt; if (this.poss != null) this.stats[this.poss].possession += dt; }
    if (this.banner && this.time > this.banner.until) this.banner = null;
    for (const p of this.players) { if (p.busy > 0) p.busy -= dt; if (p.action) { p.at += dt / p.dur; } }
    this['on_' + this.phase](dt, input, edge); if (this.phase !== 'fulltime') { this.moveAll(dt); this.moveBall(dt); }
    this.prev = { ...input };
  }

  on_kickoff(dt) {
    if (this.pt < 1.2) return; const k = this.kicker, d = this.dir(this.kickTeam);
    if (!this.runup && this.pt > 1.6) { this.runup = true; k.goal = { x: this.ball.x, z: this.ball.z - d * .3, pace: .6 }; this.emit('whistle', {}); }
    if (this.pt > 2.1 && k.action !== 'kick') this.act(k, 'kick', .9);
    if (this.pt > 2.6) { this.runup = false; k.busy = .6; this.kickTo(k, this.rng.range(-17, 17), d * this.rng.range(24, 34), 3.1); this.setPhase('open'); this.poss = 1 - this.kickTeam; this.openShapes(); }
  }
  openShapes() { this.shapeAt = 0; }

  on_open(dt, input, edge) {
    const b = this.ball, c = b.held;
    if (c) {
      const t = c.team, d = this.dir(t), foe = this.side(1 - t);
      if (!this.isAI(t)) this.userCarrier(c, input, edge); else aiCarrier(this, c, dt);
      if (b.held !== c) return;
      this.stats[t].metres += Math.max(0, c.vz * d * dt);
      // in goal / over the line
      const over = c.z * d - GOAL;
      if (over > .4) { const near = this.nearestFoe(c), steer = !this.isAI(t) && (input.left || input.right); if (over > 5.5 || near < 1.8 || (over > .9 && !(steer && over < 5.5)) ) return this.scoreTry(c); }
      if (Math.abs(c.x) > HALF_W - .15) return this.intoTouch(1 - t, c.x, c.z);
      if (-c.z * d > DEAD - .3) return this.startScrum(1 - t, c.x, -d * (GOAL - 5), 'Five-metre scrum');
      for (const q of foe) if (this.free(q) && !(c.immune[q.id] > this.time) && this.time - (c.gotAt || 0) > .12) { const r = dist(q, c); if (r < REACH) { if (this.tryTackle(q, c)) return; } }
    }
    const att = b.held ? b.held.team : b.mode === 'pass' ? b.from : this.poss; attackShape(this, att, dt); defenceShape(this, 1 - att, dt, input, edge);
    if (b.mode === 'kick' || b.mode === 'loose') this.chase(input);
  }

  userCarrier(c, input, edge) {
    const lx = (input.left ? 1 : 0) - (input.right ? 1 : 0), run = input.run, s = input.stick; // screen left = +x
    if (edge('passL') && this.pass(c, 1)) return; if (edge('passR') && this.pass(c, -1)) return;
    if (lx && lx !== c.lastLx && Math.hypot(c.vx, c.vz) > 3.5 && this.time - (c.stepAt ?? -9) > 1.4) { c.stepAt = this.time; this.emit('step'); } c.lastLx = lx;
    if (s) { const v = c.max * s.m * (1 - .15 * s.x * s.x - .18 * Math.max(0, -s.z)); c.steer = { x: s.x * v, z: s.z * v * this.dir(c.team) }; c.goal = null; return; }
    const v = run ? 1 : lx ? .94 : 0, a = run ? (lx ? .66 : 0) : lx ? 1.15 : 0; c.steer = { x: Math.sin(a) * lx * c.max * v, z: Math.cos(a) * c.max * v }; c.goal = null;
  }

  intoTouch(team, x, z) { this.emit('touch'); if (this.checkTime()) return; this.startLineout(team, x, z); }

  chase() { // loose ball or kick in the air
    const b = this.ball, L = b.mode === 'kick' ? b.land : b, team = b.mode === 'kick' ? 1 - b.from : null;
    const pick = t => this.side(t).filter(p => this.free(p)).sort((a, c) => dist(a, L) / a.max - dist(c, L) / c.max)[0];
    if (team != null) { const p = pick(team); if (p) { p.goal = { x: L.x, z: L.z, pace: 1, exact: true }; this.catcher = p; if (team === 0 && !this.auto) this.control = p; }
      const q = pick(b.from); if (q) q.goal = { x: L.x, z: L.z - this.dir(b.from) * 2.2, pace: 1 }; } else for (const t of [0, 1]) { const p = pick(t); if (p) { p.goal = { x: b.x, z: b.z, pace: 1, exact: true }; if (t === 0 && !this.auto) this.control = p; } }
  }

  on_tackled(dt, input, edge) {
    const { c } = this.tackle, t = c.team; attackShape(this, t, dt); defenceShape(this, 1 - t, dt, NO_INPUT, () => false);
    if (this.pt < .34 && t === 0 && !this.auto) for (const [k, s] of [['passL', 1], ['passR', -1]]) if (edge(k)) { // offload in the tackle
      const a = [c.action, c.at, c.dur, c.busy]; if (this.pass(c, s, .85)) { [c.action, c.at, c.dur, c.busy] = a; this.emit('offload'); this.say('Offload!', c.info.name, 1.2); return this.setPhase('open'); } }
    if (this.pt >= this.pdur) { const d = this.dir(t); if (-c.z * d > GOAL) return this.startScrum(1 - t, c.x, -d * (GOAL - 5), 'Five-metre scrum');
      if (c.z * d > GOAL - .3) return this.scoreTry(c);
      if (Math.abs(c.x) > HALF_W - .3) return this.intoTouch(1 - t, c.x, c.z);
      this.startRuck(c.x, c.z); }
  }

  on_ruck(dt) {
    const t = this.tackle.c.team, d = this.dir(t); attackShape(this, t, dt); defenceShape(this, 1 - t, dt, NO_INPUT, () => false);
    for (const p of this.ruckers) if (p.goal && dist(p, p.goal) < .8 && p.action !== 'ruck') { this.act(p, 'ruck', 1); this.emit('thud', { soft: true }); }
    if (this.pt < this.pdur) return;
    if (this.checkTime(true)) return;
    for (const p of this.ruckers) { p.busy = .7; p.bind = false; }
    const { x, z } = this.spot;
    if (this.ruckPen) { const w = this.rng.chance(.6) ? t : 1 - t; return this.penalty(w, x, z, w === t ? 'Not rolling away' : 'Holding on'); }
    if (!this.ruckWon) return this.turnover(1 - t, x, z + d * .9);
    this.halfback(t, x, z - d * .95);
  }

  on_base(dt, input, edge) {
    const h = this.half9, t = h.team, b = this.ball, d = this.dir(t); attackShape(this, t, dt, h); defenceShape(this, 1 - t, dt, input, edge);
    h.goal = { x: this.base.x, z: this.base.z, pace: 1, face: d > 0 ? 0 : Math.PI };
    if (b.held !== h && dist(h, this.base) > .7 && this.pt < 4) { /* after 4 s play goes on, whatever was in his way */ if (b.held !== h) { b.x = lerp(b.x, this.base.x, .2); b.z = lerp(b.z, this.base.z + d * .35, .2); } return; }
    if (b.held !== h) { this.give(h); this.act(h, 'crouch', 99); this.readyAt = this.time; this.fresh = false; }
    const out = () => { h.action = null; this.setPhase('open'); this.shapeAt = 0; };
    if (this.isAI(t)) { if (this.time > this.decide && this.time - this.readyAt > .25) aiHalfback(this, h, out); return; }
    if (edge('passL') || edge('passR')) { const s = edge('passL') ? 1 : -1; if (this.pass(h, s, 1.08)) { this.setPhase('open'); this.shapeAt = 0; } return; }
    if (input.stick && !this.prev.stick) this.fresh = true; // a thumb still resting on the joystick should not run before you can pass
    if (input.stick ? this.time - this.readyAt > (this.fresh ? .3 : 1.2) : (input.run || input.left || input.right) && this.time - this.readyAt > .3) { out(); h.gotAt = this.time; return; }
    if (this.time - this.readyAt > 5) { const s = h.x > 0 ? -1 : 1; if (this.pass(h, s) || this.pass(h, -s)) this.setPhase('open'); else out(); }
  }

  on_scrum(dt, input, edge) {
    const t = this.poss, s = this.spot, d = this.dir(t), eng = 2.6; if (this.pt < eng) setPieceShape(this, 'scrum', s, t);
    if (this.pt > eng && !this.engaged) { this.engaged = true; this.emit('thud', {}); for (const p of this.players) if (p.no <= 8) this.act(p, 'scrum', 99); const b = this.ball; b.held = null; b.mode = 'ground'; b.y = .13; b.x = s.x; b.z = s.z; }
    if (this.pt > eng) { if (edge('run') || edge('act')) this.push++;
      const pow = [0, 1].map(k => this.side(k).filter(p => p.no <= 8).reduce((a, p) => a + p.str, 0)), u = this.dir(0) * (this.auto ? 0 : Math.min(this.push, 12) * .018 - (this.pt > eng + .4 ? .05 : 0)), v = (pow[0] - pow[1]) * .12 + u; this.drive = (this.drive || 0) + v * dt * 2.2; const z = s.z + clamp(this.drive, -2.4, 2.4);
      for (const p of this.players) if (p.no <= 8) { const o = p.scrumSlot; if (o) { p.goal = null; p.x = lerp(p.x, s.x + o.x, .2); p.z = lerp(p.z, z + o.z, .2); p.vx = p.vz = 0; p.h = this.dir(p.team) > 0 ? 0 : Math.PI; } } this.ball.z = z - d * clamp((this.pt - eng) * 1.5, 0, 2.6); this.ball.x = s.x; }
    if (this.pt >= this.pdur) {
      const own = clamp(.93 + (this.drive || 0) * d * .06, .7, .99), z = s.z + clamp(this.drive || 0, -2.4, 2.4), won = this.rng.chance(own), pen = this.rng.chance(.05); this.engaged = false; this.drive = 0;
      for (const p of this.players) if (p.no <= 8) { p.busy = p.no === 8 || p.no === 7 || p.no === 6 ? .35 : 1; p.action = 'getup'; p.at = .55; p.dur = 1.2; p.bind = false; }
      if (pen) return this.penalty(this.rng.chance(own) ? t : 1 - t, s.x, z, 'Scrum collapsed');
      if (won) this.halfback(t, s.x, z - d * 3.6); else this.turnover(1 - t, s.x, z + d * 3.6, 'Scrum against the head'); }
  }

  on_lineout() {
    const t = this.poss, s = this.spot, d = this.dir(t), b = this.ball, th = this.man(t, 2), jump = this.man(t, 5), foe = this.man(1 - t, 4), T = 3.0; if (this.pt < T - .8) setPieceShape(this, 'lineout', s, t);
    if (this.pt > T - .8 && th.action !== 'throw' && !this.thrown) this.act(th, 'throw', 1.1);
    if (this.pt > T && !this.thrown) { this.thrown = true; this.act(jump, 'jump', 1.5); if (this.rng.chance(.6)) this.act(foe, 'jump', 1.5); for (const p of [this.man(t, 1), this.man(t, 3)]) this.act(p, 'lift', 1.5); this.emit('pass');
      const hang = .62; Object.assign(b, { held: null, mode: 'throw', x: th.x, y: 2.2, z: th.z }); b.vx = (jump.x - b.x) / hang; b.vz = (jump.z - b.z) / hang; b.vy = (3.05 - b.y + G * hang * hang / 2) / hang; this.won = !this.rng.chance(.11); }
    if (this.thrown && this.pt > T + .62 && b.mode === 'throw') { const w = this.won ? jump : foe; if (w.action !== 'jump') this.act(w, 'jump', 1.5); this.give(w); this.emit('catch'); }
    if (this.pt >= T + 1.55) { const w = this.won ? t : 1 - t, z = s.z - this.dir(w) * 2.2, x = (this.won ? jump : foe).x - Math.sign(s.x) * 1; for (const p of this.players) { p.action = null; } if (this.won) this.halfback(w, x, z); else this.turnover(w, x, z, 'Lineout stolen'); }
  }

  on_touchkick() {
    const t = this.poss, k = this.kicker, d = this.dir(t); if (this.pt > 1.5 && !this.done) { this.done = true; this.act(k, 'punt', .9); k.busy = 1.2; }
    if (this.done && this.pt > 2.0 && this.ball.held === k) { const s = k.x >= 0 ? 1 : -1, z = clamp(k.z * d + this.rng.range(24, 36), -40, GOAL - 5) * d; Object.assign(this.ball, { x: k.x, z: k.z + d * .5, y: .8 }); this.kickTo(k, s * (HALF_W + 4), z, 2.3); this.touchAt = { x: s * HALF_W, z }; this.pdur = this.pt + 2.0; }
    if (this.done && this.ball.held !== k && this.pt > this.pdur) this.startLineout(t, this.touchAt.x, this.touchAt.z);
  }

  on_try() {
    if (this.pt > 1.9 && this.scorer.action === 'dive') { this.act(this.scorer, 'getup', 1); this.scorer.busy = 1; const b = this.ball; b.held = null; b.mode = 'ground'; b.y = .13; }
    if (this.pt > 2.2) for (const p of this.side(this.tryAt.team)) if (!p.action && dist(p, this.scorer) < 9 && p.no % 3 !== 1) this.act(p, p.no % 2 ? 'cheer' : 'fist', 1.1);
    for (const p of this.side(this.tryAt.team)) if ((p.action === 'cheer' || p.action === 'fist') && p.at > 1) p.at = 0;
    if (this.pt >= this.pdur) { const t = this.tryAt.team, d = this.dir(t), x = this.tryAt.x; this.startGoalKick(t, x, d * (GOAL - clamp(17 + Math.abs(x) * .55, 17, 32)), 2); }
  }

  on_goalkick(dt, input, edge) {
    const k = this.kick, kr = this.kicker, b = this.ball, d = this.dir(k.team); k.t += dt;
    if (!k.locked) {
      if (!k.set) { if (dist(kr, kr.goal) < .5 || k.t > 5) { k.set = true; k.t = 0; } return; }
      k.aim += k.dir * k.speed * dt; if (Math.abs(k.aim) > 1) { k.aim = Math.sign(k.aim); k.dir *= -1; }
      if (this.isAI(k.team)) { if (k.t > 1.4) { const ok = this.rng.chance(k.shot.chance); this.lockKick(ok ? this.rng.range(-.7, .7) : (this.rng.chance(.5) ? 1 : -1) * this.rng.range(1.1, 1.8)); } }
      else if (edge('act') || (edge('run') && !input.stick) || edge('passL') || edge('passR')) this.lockKick(k.aim * this.kickSpread(k)); else if (k.t > 14) this.lockKick(k.aim * this.kickSpread(k));
      return;
    }
    if (b.mode === 'tee' && k.t > .12) kr.goal = { x: k.x - Math.sin(k.face) * .45, z: k.z - Math.cos(k.face) * .45, pace: .62, face: k.face };
    if (b.mode === 'tee' && k.t > k.runup) { // fly so the ball crosses the bar at the chosen offset
      const T = clamp(.9 + k.shot.dist / 26, 1.2, 2.9), gz = d * GOAL, tx = k.err * POST; k.res = Math.abs(k.err) < .97; b.mode = 'goal'; b.vx = (tx - b.x) / T; b.vz = (gz - b.z) / T; const h = BAR + 2.6 + (45 - Math.min(k.shot.dist, 45)) * .06; b.vy = (h - b.y + G * T * T / 2) / T; k.cross = k.t + T; this.emit('kick'); }
    if (k.cross && k.t > k.cross && !k.done) { k.done = true; const good = k.res; if (good) { this.addPoints(k.team, k.points, 'goal'); if (k.points === 2) this.stats[k.team].conversions++; } this.say(good ? "It's good!" : 'Missed', `${this.teams[0].short} ${this.score[0]} – ${this.score[1]} ${this.teams[1].short}`, 2); this.emit(good ? 'goal' : 'miss', { team: k.team }); }
    if (k.done && k.t > k.cross + 2) { if (this.checkTime()) return; if (k.res || k.points === 2) this.startKickoff(1 - k.team); else this.startScrumOrDrop(1 - k.team); }
  }
  /** wider, longer kicks punish a poor stop more */
  kickSpread(k) { return lerp(1.45, 2.6, clamp((k.shot.dist - 15) / 35 + Math.abs(k.x) / 70, 0, 1)); }
  startScrumOrDrop(team) { // 22 drop-out, taken as a long restart
    const d = this.dir(team); this.clearActions(); this.kickTeam = team; const k = this.man(team, 10); this.kicker = k; this.setPhase('dropout', 2.6); this.poss = 1 - team; Object.assign(this.ball, { held: k, mode: 'held' }); this.say('22 drop-out', this.teams[team].name, 2);
    this.place(k, 0, -d * 28); for (const p of this.players) if (p !== k) this.place(p, ((p.no * 5) % 15 - 7) * 4.3, p.team === team ? -d * (30 + (p.no % 4) * 2) : d * (-8 + (p.no % 5) * 6)); this.control = null; this.done = false;
  }
  on_dropout() { const k = this.kicker, d = this.dir(this.kickTeam); if (this.pt > 2 && !this.done) { this.done = true; this.act(k, 'punt', .9); } if (this.pt > 2.5) { Object.assign(this.ball, { x: k.x, z: k.z, y: .6 }); k.busy = .5; this.kickTo(k, this.rng.range(-18, 18), d * this.rng.range(8, 18), 3); this.setPhase('open'); this.shapeAt = 0; } }

  checkTime(ruck = false) {
    if (!this.timeUp() || (ruck && this.clock < this.halfSeconds + 12)) return false;
    this.emit('whistle', { long: true }); this.clearActions(); this.control = null; Object.assign(this.ball, { mode: 'ground', held: null, y: .13, vx: 0, vy: 0, vz: 0 });
    for (const p of this.players) p.goal = { x: p.x * .9, z: p.z * .9, pace: .2 };
    if (this.half === 1) { this.setPhase('halftime', 1e9); this.say('Half-time', `${this.teams[0].short} ${this.score[0]} – ${this.score[1]} ${this.teams[1].short}`, 1e9); } else { this.setPhase('fulltime', 1e9); this.say('Full-time', `${this.teams[0].short} ${this.score[0]} – ${this.score[1]} ${this.teams[1].short}`, 1e9); this.over = true; }
    this.emit(this.half === 1 ? 'half' : 'full'); return true;
  }
  on_halftime() { if (this.auto && this.pt > 1) this.secondHalf(); }
  on_fulltime() {}
  secondHalf() { if (this.phase !== 'halftime') return; this.half = 2; this.clock = 0; this.banner = null; this.startKickoff(1 - this.firstKick); for (const p of this.players) { p.x = p.goal.x; p.z = p.goal.z; p.vx = p.vz = 0; } }

  // ------------------------------------------------------------ motion
  moveAll(dt) {
    for (const p of this.players) {
      let tx = 0, tz = 0, A = p.acc; const g = p.goal, c = this.ball.held === p;
      if (p.busy > 0 && p.action !== 'passL' && p.action !== 'passR') { const f = Math.exp(-dt * 3.2); p.vx *= f; p.vz *= f; p.x += p.vx * dt; p.z += p.vz * dt; continue; }
      const b0 = this.ball; if (b0.mode === 'pass' && b0.to === p && b0.tl > 0) { // run on to the pass and arrive with it, at pace
        const T = Math.max(b0.tl, .07), vx = (b0.target.x - p.x) / T, vz = (b0.target.z - p.z) / T, v = Math.hypot(vx, vz), k = Math.min(1, p.max * 1.05 / (v || 1)); tx = vx * k; tz = vz * k; A *= 1.6;
      } else if (p.steer && c && this.phase === 'open') { tx = p.steer.x; tz = p.steer.z; A *= 1.5; } else if (g) {
        const dx = g.x - p.x, dz = g.z - p.z, r = Math.hypot(dx, dz), v = Math.min(p.max * (g.pace ?? .8), r * (g.exact ? 5 : 2.6)); if (r > .06) { tx = dx / r * v; tz = dz / r * v; } }
      if (p.steer && !c) p.steer = null;
      const st = lerp(.93, 1, p.stam); tx *= st; tz *= st; const ax = tx - p.vx, az = tz - p.vz, a = Math.hypot(ax, az), m = Math.min(a, A * dt); if (a > 1e-4) { p.vx += ax / a * m; p.vz += az / a * m; }
      p.x += p.vx * dt; p.z += p.vz * dt; const v = Math.hypot(p.vx, p.vz); p.stam = clamp(p.stam + (v > 6.5 ? -.02 : .03) * dt, .25, 1);
      const b = this.ball; let th = p.h; if (v > (this.poss === p.team || c ? 1.2 : 4.4)) th = Math.atan2(p.vx, p.vz); else if (g && g.face != null && v < 1.2) th = g.face; else if (g && g.look) th = Math.atan2(g.look.x - p.x, g.look.z - p.z); else if (!c) th = Math.atan2(b.x - p.x, b.z - p.z);
      let dh = th - p.h; dh -= Math.round(dh / (2 * Math.PI)) * 2 * Math.PI; p.h += dh * (1 - Math.exp(-dt * (c ? 11 : 8))); p.turn = dh;
      if (p.action === 'passL' || p.action === 'passR' || p.action === 'catch' || p.action === 'getup' || p.action === 'punt' || p.action === 'kick' || p.action === 'jump' || p.action === 'lift' || p.action === 'throw') { if (p.at >= 1) p.action = null; }
    }
    for (const p of this.players) if (p.busy <= 0 && ['tackle', 'fall', 'fallL', 'ruck', 'dive', 'prone'].includes(p.action) && !(p.action === 'ruck' && this.phase === 'ruck')) { this.act(p, 'getup', p.action === 'ruck' ? .5 : .85); if (p.action === 'getup') p.busy = p.dur * .7; }
    // keep bodies apart
    const P = this.players; for (let i = 0; i < 30; i++) for (let j = i + 1; j < 30; j++) { const a = P[i], b = P[j]; if (a.busy > 0 || b.busy > 0 || a.bind || b.bind || (this.phase === 'base' && (a === this.half9 || b === this.half9)) || (this.phase === 'scrum' && a.no <= 8 && b.no <= 8)) continue; const dx = b.x - a.x, dz = b.z - a.z, r2 = dx * dx + dz * dz, R = a.team === b.team ? .95 : .7; if (r2 < R * R && r2 > 1e-6) { const r = Math.sqrt(r2), k = (R - r) / r * .25; a.x -= dx * k; a.z -= dz * k; b.x += dx * k; b.z += dz * k; } }
  }

  moveBall(dt) {
    const b = this.ball; if (b.mode === 'held') { const c = b.held; b.x = c.x; b.z = c.z; b.y = 1; return; }
    if (b.mode === 'ground' || b.mode === 'tee') return;
    b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.vy -= G * dt; b.spin += dt * (b.mode === 'pass' ? 18 : 11);
    if (b.mode === 'pass') {
      b.tl -= dt; const q = b.to;
      if (this.phase === 'open') for (const f of this.side(1 - b.from)) if (this.free(f) && dist(f, b) < .75 && b.tl > .06 && !(f.tried === b.passer.gotAt)) { f.tried = b.passer.gotAt; if (this.rng.chance(.22)) { this.give(f); this.say('Intercepted!', f.info.name, 1.8); this.emit('turnover', { team: f.team }); this.stats[f.team].turnovers++; if (f.team === 0 && !this.auto) this.control = f; return; } }
      if (b.tl <= .16 && q.action !== 'catch' && !['fall', 'fallL'].includes(q.action)) this.act(q, 'catch', .4);
      if (b.tl <= 0) { if (dist(q, b) < 1.7 && this.free(q)) { const press = this.nearestFoe(q) < 1.3, drop = (press ? .085 : .014) * (q.team === 0 && !this.auto ? .75 : 1); if (this.rng.chance(drop)) return this.knockOn(q); this.give(q); this.emit('catch'); if (q.team === 0 && !this.auto) this.control = q; } else { b.mode = 'loose'; b.to = null; } }
      return;
    }
    if (b.mode === 'kick') {
      const p = this.catcher; if (this.phase === 'open' && p && this.free(p) && b.vy < 0 && b.y < 2.1 && dist(p, b) < 1.3) { this.act(p, 'catch', .45); if (this.rng.chance(.02)) return this.knockOn(p); this.give(p); this.emit('catch'); this.catcher = null; if (p.team === 0 && !this.auto) this.control = p; return; }
      if (b.y < .14 && b.vy < 0) { b.y = .14; b.mode = 'loose'; b.vy = 3.2; b.vx *= .5; b.vz *= .5; }
      return;
    }
    if (b.mode === 'goal') { if (b.y < .14) { b.y = .14; b.vy *= -.4; b.vx *= .6; b.vz *= .6; } return; }
    if (b.mode === 'loose') {
      if (b.y < .14 && b.vy < 0) { b.y = .14; b.vy = Math.abs(b.vy) > 1 ? -b.vy * .42 : 0; b.vx = b.vx * .7 + (Math.abs(b.vy) > .5 ? this.rng.range(-1, 1) : 0); b.vz *= .7; }
      if (this.phase !== 'open') return;
      if (Math.abs(b.x) > HALF_W) return this.intoTouch(1 - (b.from ?? 0), b.x, b.z);
      if (Math.abs(b.z) > DEAD - .5) return this.startScrum(b.z > 0 ? 1 : 0, b.x, Math.sign(b.z) * (GOAL - 5), 'Ball dead');
      if ((b.looseFor = (b.looseFor || 0) + dt) > 8) { b.looseFor = 0; return this.startScrum(this.poss ?? 0, b.x, b.z, 'Scrum'); }
      const near = this.players.filter(p => this.free(p)).sort((x, y) => dist(x, b) - dist(y, b))[0];
      if (near && dist(near, b) < .85 && b.y < 1.6) { this.give(near); this.emit('catch'); if (near.team === 0 && !this.auto) this.control = near; }
    }
  }
  knockOn(q) { this.emit('knock'); const b = this.ball; b.held = null; b.to = null; if (this.checkTime()) return; this.startScrum(1 - q.team, q.x, q.z, 'Knock-on'); }

  /** which team-mates the user can hit right now, for the on-screen markers */
  targets() { const c = this.ball.held; if (!c || c.team !== 0 || this.auto || !['open', 'base', 'tackled'].includes(this.phase)) return [null, null]; return [this.receiver(c, 1), this.receiver(c, -1)]; }
}
export { pursue, bestDefender };
