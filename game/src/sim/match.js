// Rugby union match simulation: laws, phases, ball flight and scoring. No rendering, no DOM; deterministic for a given seed.
import { HALF_W, GOAL, DEAD, POST, BAR, clamp, dist, lerp, makeRng } from './field.js';
import { KICKS, RUNUP, QUICK, THROUGH, ARRIVE, at, lineUp, runUp, falling } from './kick.js';
import { startLineout, stepLineout, lineoutAction } from './lineout.js';
import { attackShape, defenceShape, setPieceShape, aiCarrier, aiHalfback, pursue, bestDefender } from './ai.js';

export const STEP = 1 / 60;
/* tell: seconds of warning before they pass. pick: chance to hold an interception. counter: most a full counter-ruck can win.
   read: chance that they cut out a pass thrown past them. mates: how fast your own defensive line comes up. */
// line = lineouts. call: seconds before their throw that you see who it is for; win: your chance when you go up opposite him in time;
// offload: how often they keep the ball alive in the tackle, against 1 on medium
// watch: seconds they mark one man at your throw; guess: how often they read it; lose: their chance when they do go up against him
export const DIFFICULTY = {
  easy: { speed: .94, tackle: -.09, userTackle: .1, rush: .82, pass: .9, tell: .6, pick: .92, counter: .36, mates: 1, read: .1, offload: .6, line: { call: 1.1, win: .78, watch: 1.7, guess: 0, lose: .3 } },
  medium: { speed: .985, tackle: .03, userTackle: -.02, rush: .97, pass: 1, tell: .45, pick: .75, counter: .2, mates: 1, read: .2, offload: 1, line: { call: .8, win: .55, watch: 1.3, guess: .16, lose: .42 } },
  hard: { speed: 1.02, tackle: .09, userTackle: -.09, rush: 1.06, pass: 1.1, tell: .34, pick: .64, counter: .15, mates: .95, read: .25, offload: 1.15, line: { call: .6, win: .42, watch: 1.05, guess: .28, lose: .52 } },
  expert: { speed: 1.05, tackle: .14, userTackle: -.15, rush: 1.13, pass: 1.2, tell: .25, pick: .52, counter: .12, mates: .9, read: .3, offload: 1.3, line: { call: .42, win: .33, watch: .85, guess: .4, lose: .6 } },
};
export const GROUND = .68; // seconds from the hit until a tackled man is down: as long as that he can still move the ball on
const DOWN = .32, REACH_OUT = .09; // seconds from there to the ruck; from the press to the ball leaving his hands
const WALK = .22, SETTLE = 3; // the share of his top speed a man walks back at; seconds both sides stand ready before a restart
export const NO_INPUT = Object.freeze({ run: false, left: false, right: false, passL: false, passR: false, act: false });
const G = 9.81, TACKLE = .575, REACH = 1.02, PASS = 17.5, TAPS = 8; // TAPS: presses for a full counter-ruck

/** Real top speeds (km/h, measured with a clear run) brought to the pace of a match: 28 km/h -> 7.6 m/s, 34 -> 8.9, 40 -> 10.1. */
export const topSpeed = p => 1.9 + .205 * p.kmh;
/** metres a man can kick from his hands */
export const legRange = p => 26 + 25 * p.boot;

export class Match {
  /** opts: teams [user, opponent] from data/teams.js, halfSeconds (real), difficulty, seed, auto (AI plays both sides), decider (there must be a winner: extra time, next points win) */
  constructor({ teams, halfSeconds = 150, difficulty = 'medium', seed = 1, auto = false, kickoff, decider = false }) {
    this.decider = decider;
    this.teams = teams; this.rng = makeRng(seed); this.halfSeconds = halfSeconds; this.diff = DIFFICULTY[difficulty] || DIFFICULTY.medium; this.auto = auto;
    this.score = [0, 0]; this.stats = [0, 1].map(() => ({ tries: 0, tackles: 0, missed: 0, passes: 0, metres: 0, turnovers: 0, conversions: 0, penalties: 0, possession: 0, scrums: 0, lineouts: 0 }));
    this.tryScorers = []; this.half = 1; this.clock = 0; this.time = 0; this.events = []; this.banner = null;
    this.players = teams.flatMap((t, ti) => t.players.map((p, i) => ({
      id: ti * 15 + i, team: ti, no: p.no, info: p, x: 0, z: 0, vx: 0, vz: 0, h: ti ? Math.PI : 0, goal: null, busy: 0, action: null, at: 0, dur: 1,
      max: topSpeed(p) * (ti === 1 && !auto ? this.diff.speed : 1), acc: 9.5 + 8 * p.quick, str: p.strength, skill: p.skill, tkl: p.tackle, step: p.quick, foot: p.foot, stam: 1, kick: null, immune: {}, slot: -1, ready: false, side: 0 })));
    this.ball = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, held: null, mode: 'ground', spin: 0, to: null };
    this.charge = .8; // seconds of holding Kick for the longest one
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
  give(p) { const b = this.ball; b.held = p; b.mode = 'held'; b.looseFor = 0; b.to = b.kick = null; b.vx = b.vy = b.vz = 0; p.gotAt = this.time; this.tell = null; if (!this.auto && p.team === 0) this.leap = null; p.lane = null; if (this.poss !== p.team) { this.poss = p.team; this.phases = 0; } }
  place(p, x, z, h = this.dir(p.team) > 0 ? 0 : Math.PI) { p.goal = { x, z, face: h }; }
  /** Set kicks are a fresh start. The picture cuts to them with every man in his place, standing still ... */
  lineUpAll(except) { for (const p of this.players) if (p !== except && p.goal) { p.x = p.goal.x; p.z = p.goal.z; p.vx = p.vz = 0; p.h = p.goal.face; } }
  /** ... and nobody kicks before all of them are set. */
  allSet(k) { return this.players.every(p => p === k || !p.goal || (dist(p, p.goal) < .5 && Math.hypot(p.vx, p.vz) < .5)); }
  /** the kicker walks the last steps to his mark */
  walkIn(k, near) { k.goal.pace = WALK * 1.3; k.vx = k.vz = 0; this.bring(k, near); }
  /** fourteen places across the pitch that leave the kicker (and the picture behind him) clear */
  lanes(x, gap = 5) { const a = clamp(x - gap, -31, 31), b = clamp(x + gap, -31, 31), L = 62 - (b - a); return Array.from({ length: 14 }, (_, i) => { const u = (i + .5) / 14 * L - 31; return u < a ? u : u + b - a; }); }
  setPhase(name, dur = 0) { this.phase = name; this.pt = 0; this.pdur = dur; this.aim = null; if (name !== 'open' && name !== 'base') this.leap = this.tell = null; }
  clearActions() { for (const p of this.players) { p.action = null; p.kick = null; p.busy = 0; p.immune = {}; p.bind = false; } }
  /** the men who kick for this side: at goal, and from the hand */
  goalKicker(t) { return this.side(t).reduce((a, p) => p.info.goal > a.info.goal ? p : a); }
  puntKicker(t) { return this.side(t).slice(8).reduce((a, p) => p.info.boot > a.info.boot ? p : a); }
  get minute() { return Math.min(40, this.clock / this.halfSeconds * 40) + (this.half - 1) * 40; }
  timeUp() { return this.half === 3 ? this.score[0] !== this.score[1] : this.clock >= this.halfSeconds; }
  shotFor(t, x, z) { // distance and angle quality of a kick at goal
    const d = this.dir(t), dz = GOAL - z * d, dst = Math.hypot(x, dz), open = Math.abs(Math.atan2(x + POST, dz) - Math.atan2(x - POST, dz));
    return { dist: dst, open, chance: clamp(1.16 - dst / 95 - Math.abs(x) / 125, .2, .97) };
  }

  // ------------------------------------------------------------ restarts
  /** where the two sides stand for a kick-off */
  kickoffPlaces(team) {
    const d = this.dir(team); this.place(this.man(team, 10), 0, -d * 4);
    const line = [[-26, 1], [-20, 2], [-14, 4], [-8, 6], [8, 7], [14, 8], [20, 5], [26, 3], [-31, 11], [31, 14], [-4, 12], [12, 13], [3, 9], [0, 15]];
    for (const [x, no] of line) this.place(this.man(team, no), x, d * (no === 15 ? -22 : no === 9 ? -9 : -1.6));
    const rec = [[-9, 11, 1], [9, 11, 3], [0, 13, 2], [-15, 18, 4], [15, 18, 5], [-7, 23, 6], [7, 23, 7], [0, 28, 8], [-2, 19, 9], [6, 33, 10], [-26, 26, 11], [-14, 32, 12], [16, 32, 13], [26, 26, 14], [0, 42, 15]];
    for (const [x, z, no] of rec) this.place(this.man(1 - team, no), x, d * z);
  }
  startKickoff(team) {
    this.clearActions(); this.kickTeam = team; this.poss = 1 - team; this.phases = 0; this.setPhase('kickoff', SETTLE); this.kickoffPlaces(team);
    const b = this.ball, d = this.dir(team), k = this.man(team, 10); this.kicker = k; Object.assign(b, { x: 0, y: 1, z: 0, held: k, mode: 'held', vx: 0, vy: 0, vz: 0, to: null, kick: null });
    this.dropAim = { x: this.rng.range(-17, 17), z: d * this.rng.range(24, 34) }; const st = lineUp('drop', { x: 0, z: 0 }, Math.atan2(this.dropAim.x, this.dropAim.z), k.foot); this.place(k, st.start.x, st.start.z, st.run);
    this.lineUpAll(this.time > 0 ? k : null); if (this.time > 0) { this.walkIn(k, 2); this.say(this.clock || this.half === 1 ? 'Restart' : this.half === 2 ? 'Second half' : 'Extra time', `${this.teams[team].name} kick off`, 2.6); }
    this.control = null;
  }

  kickTo(p, x, z, hang) {
    const b = this.ball; b.held = null; b.to = b.kick = null; b.mode = 'kick'; b.from = p.team; b.style = p.kick?.kind;
    b.vx = (x - b.x) / hang; b.vz = (z - b.z) / hang; b.vy = (G * hang * hang / 2 - b.y + .9) / hang; b.land = { x, z, t: hang }; this.emit('kick');
  }

  /** Kick from hand in open play: the other side has the ball coming, the kicker's side chases. */
  punt(p, x, z, hang) {
    if (p.kick) return; const h = Math.atan2(x - p.x, z - p.z), v = Math.hypot(p.vx, p.vz), s = v > 6.5 ? 6.5 / v : 1, g = (1 - Math.exp(-1.3 * QUICK)) / 1.3, u = KICKS.punt; p.vx *= s; p.vz *= s; // steadies himself
    this.aim = this.tell = null; this.swing(p, 'punt', at({ x: p.x + p.vx * g, z: p.z + p.vz * g }, h, -u.hip[0] * p.foot, -u.hip[1]), x, z, false, () => this.punted(p, x, z, hang));
  }
  punted(p, x, z, hang) {
    const b = this.ball, d = this.dir(p.team), kick = { p, t: this.time, team: p.team, x: p.x, z: p.z, on: this.side(p.team).filter(q => q === p || (p.z - q.z) * this.dir(p.team) > -.5) }; const miss = (1 - p.info.boot) * dist(p, { x, z }) * .1; x += this.rng.range(-miss, miss); z += this.rng.range(-miss, miss) * .7;
    const f = this.side(1 - p.team).find(q => this.free(q) && dist(q, p) < 1.8 && (q.z - p.z) * d > 0);
    this.kickTo(p, x, z, hang); b.kick = kick; this.poss = 1 - p.team; this.phases = 0; this.chaser = this.catcher = null; this.shapeAt = 0;
    if (f && this.rng.chance(.4)) { b.mode = 'loose'; b.from = f.team; b.kick = null; b.vx = this.rng.range(-3, 3); b.vz = -d * 6; b.vy = 3; this.act(f, 'catch', .4); this.emit('thud', {}); this.emit('charged'); this.say('Charged down!', f.info.name, 1.6); }
  }
  /** a kick from hand has gone over the side line */
  kickedOut(bounced) {
    const b = this.ball, k = b.kick, t = k.team, d = this.dir(t), from = k.z * d, out = b.z * d, x = b.x, line = GOAL - 22;
    if (bounced && from < 0 && out > line) { this.intoTouch(t, x, b.z); if (this.phase === 'lineout') { this.say('50:22!', `${this.teams[t].name} throw`, 2.4); this.emit('fifty'); } return; }
    if (!bounced && from > -line && out > from) { this.intoTouch(1 - t, x, k.z); if (this.phase === 'lineout') { this.say('Out on the full', 'Lineout back where it was kicked', 2.4); this.emit('onfull'); } return; }
    this.intoTouch(1 - t, x, b.z);
  }

  bring(p, near) { const dx = p.x - p.goal.x, dz = p.z - p.goal.z, l = Math.hypot(dx, dz); if (l > near) { p.x = p.goal.x + dx / l * near; p.z = p.goal.z + dz / l * near; p.vx = p.vz = 0; } }
  /* The picture cuts to a set piece, so nobody has to jog 40 m to reach it. */
  gather(near) {
    for (const p of this.players) this.bring(p, near);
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
    Object.assign(this.ball, { held: this.man(team, 2), mode: 'held', to: null }); setPieceShape(this, 'lineout', s, team); this.gather(4); this.control = null; this.thrown = false; startLineout(this, team);
  }
  penalty(team, x, z, why) {
    this.stats[1 - team].penalties++; this.emit('whistle', {}); const d = this.dir(team), px = clamp(x, -30, 30), pz = clamp(z, -46, 44);
    const s = this.shotFor(team, px, pz);
    if (s.dist < 46) { this.startGoalKick(team, px, Math.min(pz * d, 45) * d, 3, why); return; }
    this.clearActions(); this.poss = team; this.setPhase('touchkick', 3.4); this.say('Penalty ' + this.teams[team].short, why + ' · kick to touch', 2.6);
    const k = this.puntKicker(team), sx = px >= 0 ? 1 : -1, tz = clamp(pz * d + legRange(k.info) * .8 + this.rng.range(-9, 2), -40, GOAL - 5) * d; this.kicker = k; this.touchAt = { x: sx * HALF_W, z: tz }; const L = lineUp('punt', { x: px, z: pz }, Math.atan2(sx * (HALF_W + 4) - px, tz - pz), k.foot); this.place(k, L.start.x, L.start.z, L.run); this.spot = { x: px, z: pz }; Object.assign(this.ball, { held: k, mode: 'held' }); this.done = false;
    const own = this.lanes(px); let n = 0; for (const p of this.side(team)) if (p !== k) { const i = n++ * 5 % 14; this.place(p, own[i], pz - d * (6 + (i % 3) * 2)); }
    for (const p of this.side(1 - team)) this.place(p, ((p.no * 7) % 15 - 7) * 4.2, pz + d * (11 + (p.no % 5) * 2)); this.lineUpAll(k); this.walkIn(k, 2);
  }
  startGoalKick(team, x, z, points, why) {
    this.clearActions(); this.poss = team; const d = this.dir(team), k = this.goalKicker(team), I = k.info; this.kicker = k; this.setPhase('goalkick', 99);
    this.kick = { team, x, z, points, aim: 0, dir: 1, locked: false, t: 0, shot: this.shotFor(team, x, z), speed: 0, res: null };
    // the poorer the kicker, the quicker and less steady the marker (and the narrower the green: kickSpread). Beyond his range it gets harder still
    const K = this.kick; K.nerve = clamp((.8 - I.goal) / .2, -.6, 2); K.far = clamp((K.shot.dist - (legRange(I) - 9)) / 12, 0, 1); K.speed = lerp(1.15, 2.1, clamp((K.shot.dist - 15) / 35 + Math.abs(x) / 60, 0, 1)) * (1 + .13 * K.nerve); K.shake = clamp((.86 - I.goal) * 2.1, 0, .6);
    K.shot.chance = clamp(K.shot.chance + (I.goal - .77) * 1.15 - K.far * .3, .1, .98);
    Object.assign(this.ball, { x, y: KICKS.place.y, z, held: null, mode: 'tee', vx: 0, vy: 0, vz: 0, to: null });
    const a = Math.atan2(-x, d * GOAL - z), L = lineUp('place', { x, z }, a, k.foot); K.face = a; this.place(k, L.start.x, L.start.z, L.run); const own = this.lanes(x - Math.sin(a) * 11, 5.5); let n = 0;
    for (const p of this.players) if (p !== k) {
      const i = p.no - 1;
      if (p.team === team) { const j = n++ * 5 % 14; this.place(p, own[j], z - d * (9 + (j % 3) * 2.4)); } else this.place(p, ((i % 8) - 3.5) * 1.6 * (i > 7 ? 1.4 : 1), d * (GOAL + (points === 2 ? .6 : 1) + Math.floor(i / 8) * 1.4), d > 0 ? Math.PI : 0);
    }
    this.lineUpAll(k); this.walkIn(k, 3);
    this.say(points === 2 ? 'Conversion' : 'Penalty ' + this.teams[team].short, points === 2 ? k.info.name : `${why} · ${k.info.name} kicks at goal`, 2.6); this.control = team === 0 && !this.auto ? k : null;
  }

  lockKick(err) { // err: signed aim error, 0 = middle of the posts
    const k = this.kick, a = k.face; k.locked = true; k.t = 0; k.err = err; k.runup = RUNUP; this.swing(this.kicker, 'place', { x: k.x, z: k.z }, k.x + Math.sin(a), k.z + Math.cos(a), true, () => this.struck());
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
  receiver(p, s, short = false) { // short = an offload, to somebody right beside him
    const d = this.dir(p.team); let best = null, bs = 1e9;
    for (const q of this.side(p.team)) {
      if (q === p || !this.free(q) || q.bind) continue;
      const dx = (q.x - p.x) * s, back = (p.z - q.z) * d; if (dx < (short ? 1 : 1.6) || dx > (short ? 7.5 : 24) || back < (short ? -.45 : -.6) || back > (short ? 6 : 16)) continue;
      const sc = dx + back * .55 + (q.no <= 5 ? 3 : 0) + (dx < 3 ? 4 : 0) + (this.nearestFoe(q) < 1.6 ? 5 : 0); if (sc < bs) { bs = sc; best = q; }
    }
    return best;
  }
  nearestFoe(p) { let m = 1e9; for (const q of this.side(1 - p.team)) if (this.free(q)) m = Math.min(m, dist(p, q)); return m; }

  pass(p, s, fast = 1, off = null) { // off = the man an offload goes to
    const q = off || this.receiver(p, s); if (!q) { if (p.team === 0) this.emit('nopass'); return false; }
    const d = this.dir(p.team), b = this.ball, sp = PASS * fast * (.9 + .125 * p.skill); let t = dist(p, q) / sp; this.tell = null; b.offload = off ? .07 + .22 * clamp(this.pt / GROUND, 0, 1) ** 2 : 0; // the nearer the ground, the wilder the ball
    for (let i = 0; i < 3; i++) { const tx = q.x + q.vx * t, tz = q.z + q.vz * t; t = Math.hypot(tx - p.x, tz - p.z) / sp; }
    t = clamp(t, .22, 1.3);
    // lead him: he takes the ball at pace, as far upfield as he can legally get
    const tx = clamp(q.x + q.vx * t, -HALF_W + .8, HALF_W - .8); let tz = q.z + q.vz * t + d * clamp(t * 5.5, 1.2, 4.5); if ((p.z - tz) * d < .15) tz = p.z - d * .15; // never forward
    Object.assign(b, { x: p.x + s * .35, y: off ? lerp(1.05, .55, clamp(this.pt / GROUND, 0, 1)) : p.action === 'crouch' ? .35 : 1.05, z: p.z, held: null, mode: 'pass', to: q, from: p.team, passer: p, tl: t });
    b.vx = (tx - b.x) / t; b.vz = (tz - b.z) / t; b.vy = (1.15 - b.y + G * t * t / 2) / t; b.target = { x: tx, z: tz };
    // screen left is +x for a player facing +z, i.e. his own left
    if (!off) { this.act(p, s * d > 0 ? 'passL' : 'passR', .5); p.busy = .22; } this.stats[p.team].passes++; this.hands = (this.hands || 0) + 1; this.emit('pass'); if (p.team === 0 && !this.auto) this.control = q; q.goal = { x: tx, z: tz, pace: 1 }; return true;
  }

  // ------------------------------------------------------------ contact
  tryTackle(d, c) {
    const u = !this.auto && d.team === 0, now = this.time, step = now - (c.stepAt ?? -9) < .38;
    const cs = Math.hypot(c.vx, c.vz), rel = ((d.x - c.x) * c.vx + (d.z - c.z) * c.vz) / (dist(d, c) * cs + .01); // 1 = in front of the runner
    let p = TACKLE + (d.tkl - .82) * .75 - (c.str - .78) * (step ? .19 : .38) + (d === this.control ? .1 : 0) + (u ? this.diff.userTackle : d.team === 1 && !this.auto ? this.diff.tackle : 0) - (step ? .06 + .29 * c.step : 0) - (rel < -.3 ? .12 : 0) - Math.max(0, cs - 7.5) * .05 + (rel > .8 && !step && this.hands <= 1 ? .2 : 0); // one-out and straight is easy to read
    const help = this.side(d.team).filter(q => q !== d && this.free(q) && dist(q, c) < 2).length; p = clamp(p + help * .14, .15, .97);
    if (this.rng.chance(p)) return this.completeTackle(d, c);
    this.stats[d.team].missed++; this.act(d, 'tackle', .7); d.busy = 1.5; d.vx *= .4; d.vz *= .4; c.immune[d.id] = now + 1.6; c.immune.any = now + 1; c.vx *= .95; c.vz *= .95; c.fendUntil = now + .45; this.emit('missed', { p: c }); return false;
  }
  completeTackle(d, c) {
    this.stats[d.team].tackles++; const s = Math.sign(d.x - c.x) || 1;
    c.kick = d.kick = null; this.act(c, s * this.dir(c.team) > 0 ? 'fall' : 'fallL', .62); this.act(d, 'tackle', .62); c.busy = 3.2; d.busy = 2.6; d.h = Math.atan2(c.x - d.x, c.z - d.z);
    const m = .34 + .25 * c.str, v = Math.hypot(c.vx, c.vz); c.vx *= m; c.vz *= m; d.vx = c.vx * .9 + (c.x - d.x) * 1.2; d.vz = c.vz * .9 + (c.z - d.z) * 1.2; this.emit('tackle', { x: c.x, z: c.z, v });
    this.tackle = { c, d, t: 0, off: null }; this.counter = 0; this.setPhase('tackled', GROUND + DOWN); return true;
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
    this.poss = team; this.half9 = h; this.snatchAt = this.time + (this.counter ? .7 : 0); h.busy = 0; h.action = null; this.base = { x, z }; h.goal = { x, z, pace: 1 }; this.setPhase('base', 7); this.hands = 0; this.decide = this.time + this.rng.range(.35, 1.0); if (team === 0 && !this.auto) this.control = h; return h;
  }

  turnover(team, x, z, text) { this.stats[team].turnovers++; this.say('Turnover!', text || this.teams[team].name, 1.8); this.emit('turnover', { team }); this.halfback(team, x, z); }

  // ------------------------------------------------------------ main step
  step(input = NO_INPUT) {
    const dt = STEP; this.time += dt; this.pt += dt; const edge = k => input[k] && !this.prev[k];
    if (this.leap && this.time > this.leap.until) this.beaten();
    const live = ['open', 'tackled', 'ruck', 'base', 'scrum', 'lineout'].includes(this.phase); if (live) { this.clock += dt; if (this.poss != null) this.stats[this.poss].possession += dt; }
    if (this.banner && this.time > this.banner.until) this.banner = null;
    for (const p of this.players) { if (p.busy > 0) p.busy -= dt; if (p.action) { p.at += dt / p.dur; } }
    this['on_' + this.phase](dt, input, edge); if (this.phase !== 'fulltime') { this.moveAll(dt); this.moveBall(dt); }
    this.prev = { ...input };
  }

  /** The kicker starts his run-up (run) or kicks on the move. The ball is struck at c, towards (x, z); done() is called at that moment. */
  swing(p, kind, c, x, z, run, done) {
    const h = Math.atan2(x - c.x, z - c.z), K = { kind, run, done, foot: p.foot, h, c: { x: c.x, y: KICKS[kind].y, z: c.z }, at: this.time + (run ? RUNUP : QUICK) }, L = lineUp(kind, c, h, p.foot); p.kick = K; K.hip = L.hip; K.plant = L.plant; K.way = L.run;
    if (run) { const s = runUp({ ...K, run: L.run }, -RUNUP); K.off = { x: p.x - s.x, z: p.z - s.z }; } else K.from0 = { x: p.x, z: p.z, vx: p.vx, vz: p.vz }; p.goal = p.steer = null; this.act(p, kind === 'punt' ? 'punt' : 'kick', (run ? RUNUP : QUICK) + THROUGH); p.busy = p.dur; return K;
  }
  /** one step of a kicker's swing: his path, the ball leaving his hands, the strike */
  swinging(p, dt) {
    const K = p.kick, t = this.time - K.at, b = this.ball, L = KICKS[K.kind].letGo;
    if (t > (K.run ? THROUGH : .32)) { p.kick = null; if (!K.run) { p.busy = 0; p.action = null; } return; } // kicking on the move, he runs on after the ball
    if (t <= 0 && K.run) { const q = runUp({ ...K, run: K.way }, t); p.vx = (q.x - p.x) / dt; p.vz = (q.z - p.z) / dt; p.x = q.x; p.z = q.z; p.h = q.h; p.turn = 0; }
    else { const o = K.from0, e0 = Math.exp(-1.3 * (t + QUICK)); if (o && t <= 0) { p.x = o.x + o.vx * (1 - e0) / 1.3; p.z = o.z + o.vz * (1 - e0) / 1.3; p.vx = o.vx * e0; p.vz = o.vz * e0; } else { const f = Math.exp(-dt * (K.run ? 3 : 1)); p.vx *= f; p.vz *= f; p.x += p.vx * dt; p.z += p.vz * dt; } let e = K.h - p.h; e -= Math.round(e / (2 * Math.PI)) * 2 * Math.PI; p.h += e * (1 - Math.exp(-dt * 11)); p.turn = e; }
    if (K.struck) return;
    if (L != null && t >= L && b.held === p) { const a = at(p, p.h, .04, .42); K.from = { ...a, y: K.kind === 'drop' ? .92 : .98 }; b.held = null; b.mode = 'drop'; b.to = null; b.vx = b.vy = b.vz = 0; b.from = p.team; }
    if (b.mode === 'drop' && K.from) Object.assign(b, falling(K, K.from, t));
    if (t >= -1e-6) { K.struck = true; if (b.mode === 'drop' || b.mode === 'tee') { Object.assign(b, K.c); if (K.run) { p.vx = Math.sin(K.way + .3) * ARRIVE; p.vz = Math.cos(K.way + .3) * ARRIVE; } K.done(); } }
  }

  /** time for both sides to be set: the referee blows when all are in place */
  ready(k) { return this.pt > this.pdur && (this.pt > 8 || (dist(k, k.goal) < .3 && this.allSet(k))); }
  on_kickoff() {
    const k = this.kicker; if (k.kick || !this.ready(k)) return;
    this.emit('whistle', {}); const a = this.dropAim; this.swing(k, 'drop', { x: 0, z: 0 }, a.x, a.z, true, () => { this.kickTo(k, a.x, a.z, 3.1); this.setPhase('open'); this.poss = 1 - this.kickTeam; this.shapeAt = 0; });
  }

  on_open(dt, input, edge) {
    const b = this.ball, c = b.held;
    if (c) {
      const t = c.team, d = this.dir(t), foe = this.side(1 - t);
      if (c.kick) c.steer = null; else if (!this.isAI(t)) this.userCarrier(c, input, edge); else if (this.script) this.script(this, c, dt); else aiCarrier(this, c, dt);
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
    if (this.windUp(c, input, edge, lx)) return; const pace = c.max * (this.aim ? .6 : 1); // steadies himself to kick
    if (edge('passL') && this.pass(c, 1)) return; if (edge('passR') && this.pass(c, -1)) return;
    if (lx && lx !== c.lastLx && Math.hypot(c.vx, c.vz) > 3.5 && this.time - (c.stepAt ?? -9) > 1.4) { c.stepAt = this.time; this.emit('step'); } c.lastLx = lx;
    if (s) { const v = pace * s.m * (1 - .15 * s.x * s.x - .18 * Math.max(0, -s.z)); c.steer = { x: s.x * v, z: s.z * v * this.dir(c.team) }; c.goal = null; return; }
    const v = run ? 1 : lx ? .94 : 0, a = run ? (lx ? .66 : 0) : lx ? 1.15 : 0; c.steer = { x: Math.sin(a) * lx * pace * v, z: Math.cos(a) * pace * v }; c.goal = null;
  }

  /** Kick button: hold for distance, let go to kick. The joystick or arrows aim it; this.aim is where it would land. */
  windUp(c, input, edge, lx) {
    // pressed too soon after the catch? It counts if he is still holding
    if (edge('act')) this.pressAt = this.time; if (input.act && !this.aim && this.pressAt >= c.gotAt && this.time - c.gotAt > .3) this.aim = { p: c, t: 0, a: 0 }; const k = this.aim; if (!k) return false; if (k.p !== c) { this.aim = null; return false; }
    const s = input.stick, want = clamp(s ? Math.atan2(s.x, Math.max(s.z, .2)) : lx * .5, -.95, .95); k.a = k.t ? lerp(k.a, want, .16) : want; k.t += STEP; k.power = clamp((k.t - .1) / this.charge, 0, 1);
    const D = lerp(13, legRange(c.info), k.power), d = this.dir(c.team); k.x = clamp(c.x + Math.sin(k.a) * D, -HALF_W - 5, HALF_W + 5); k.z = Math.min(c.z * d + Math.cos(k.a) * D, GOAL + 6) * d;
    if (input.act && k.t < 2.2) return false;
    this.punt(c, k.x, k.z, lerp(1.45, 3.2, k.power)); return true;
  }

  intoTouch(team, x, z) { this.emit('touch'); if (this.checkTime()) return; this.startLineout(team, x, z); }

  chase(input) { // loose ball or kick in the air
    const b = this.ball, user = t => t === 0 && !this.auto, near = (l, o) => l.sort((a, c) => dist(a, o) / a.max - dist(c, o) / c.max)[0];
    if (b.mode === 'kick') {
      const L = b.land, f = b.from, d = this.dir(f), up = b.kick ? this.time - b.kick.t : 9, turn = q => up < .55 && (L.z - q.z) * d > 1.5; // men the ball has just gone over must first turn round
      for (const q of this.side(1 - f)) if (turn(q)) q.goal = null;
      const p = near(this.side(1 - f).filter(p => this.free(p) && !turn(p)), L); if (p) { p.goal = { x: L.x, z: L.z, pace: 1, exact: true }; this.catcher = p; if (user(1 - f)) this.control = p; }
      const ok = q => q && !q.bind && (this.free(q) || q.action === 'punt') && (!b.kick || b.kick.on.includes(q)) /* onside when it was kicked */, q = ok(this.chaser) ? this.chaser : near(this.side(f).filter(ok), L); this.chaser = q; if (!q) return;
      const first = dist(q, L) / q.max < (p ? dist(p, L) / p.max : 9) + .35; q.goal = { x: L.x, z: L.z - (first ? 0 : d * 2.2), pace: 1, exact: first }; // win the race and he goes for the ball, else for the catcher
      if (user(f) && b.kick) { this.control = q; const s = input.stick, dx = L.x - q.x, dz = L.z - q.z; if (s && (dx * s.x + dz * s.z) / (Math.hypot(dx, dz) || 1) < .4) q.goal = { x: q.x + s.x * 6, z: q.z + s.z * 6, pace: s.m }; }
    } else for (const t of [0, 1]) { const p = near(this.side(t).filter(p => this.free(p)), b); if (p) { p.goal = { x: b.x, z: b.z, pace: 1, exact: true }; if (user(t)) this.control = p; } }
  }

  // ------------------------------------------------------------ defending with the action button
  /** Best man to cut out the pass they are about to throw, or have thrown: { p, x, z, t } with t = seconds until the ball is there. */
  lane() {
    const b = this.ball, T0 = this.tell; let A, B, t0, T;
    if (b.mode === 'pass' && b.from === 1) { A = b; B = b.target; t0 = 0; T = b.tl; }
    else if (T0 && T0.to && b.held === T0.from) { const c = T0.from, q = T0.to, d = this.dir(1); t0 = Math.max(0, T0.at - this.time); A = { x: c.x + c.vx * t0, z: c.z + c.vz * t0 }; T = clamp(dist(c, q) / PASS, .22, 1.3); const k = t0 + T, z = q.z + q.vz * k + d * clamp(T * 5.5, 1.2, 4.5); B = { x: q.x + q.vx * k, z: Math.max(z * d, -99) > A.z * d ? A.z : z }; }
    else return null;
    let best = null; for (const p of this.side(0)) { if (!this.free(p) || p.bind) continue; for (let u = .2; u <= 1; u += .16) { const x = lerp(A.x, B.x, u), z = lerp(A.z, B.z, u), t = t0 + u * T, need = Math.max(0, Math.hypot(x - p.x, z - p.z) - .9) / (p.max * 1.1) + .12, slack = t - need + (p === this.control ? .1 : 0); if (slack > 0 && (!best || slack > best.slack)) best = { p, x, z, t, slack }; } }
    return best;
  }
  /** Intercept button. In time: the nearest man shoots into the passing lane. A guess with no pass coming: he is out of the game for a moment. */
  snatch() {
    if (this.leap) return; if (this.time < (this.snatchAt || 0)) { this.snatchAt = Math.max(this.snatchAt, this.time + .8); return; } // tapping away blindly never works
    let q = this.lane(); const c = this.ball.held;
    if (!q) { const p = this.control; if (!p || !this.free(p) || !c) return; const m = this.receiver(c, p.x > c.x ? 1 : -1); q = { p, x: m ? lerp(c.x, m.x, .55) : c.x, z: m ? lerp(c.z, m.z, .55) - 2 : c.z, t: .45, guess: true }; }
    this.leap = { ...q, until: this.time + q.t + .25 }; this.control = q.p; this.pickUntil = this.leap.until + .3; this.emit('snatch');
  }
  beaten() { const p = this.leap.p, c = this.ball.held || this.ball.to; this.snatchAt = this.time + (this.leap.guess ? 1.8 : .6); this.leap = null; if (!this.free(p)) return; p.busy = .3; if (c && c.immune) c.immune[p.id] = this.time + .8; }
  leapStep(d) { // keep running at the point where the ball will be
    const l = this.leap; if (!l) return; if (!this.free(l.p)) { this.leap = null; return; } const q = this.lane(); if (q && q.p === l.p) { l.x = q.x; l.z = q.z; l.until = Math.max(l.until, this.time + q.t + .1); }
    l.p.goal = { x: l.x, z: this.phase === 'base' ? Math.min(l.z, this.spot.z - d * 1.2) : l.z, pace: 1.12, exact: true };
  }
  /** what the action button does right now: { id, hot: press it now, fill: 0..1, off: not at this moment } */
  action() {
    if (this.auto) return null; const b = this.ball, ph = this.phase;
    if (ph === 'goalkick') return this.kick.team === 0 && !this.kick.locked ? { id: 'goal' } : null;
    if (ph === 'scrum') return { id: 'push' };
    if (ph === 'lineout') return lineoutAction(this);
    if (ph === 'tackled' || ph === 'ruck') return this.tackle.c.team === 1 ? { id: 'counter', hot: this.counter < TAPS, fill: Math.min(1, this.counter / TAPS) } : { id: 'kick', off: true };
    if (ph !== 'open' && ph !== 'base') return null;
    if (b.mode === 'kick' || b.mode === 'loose') return null;
    const ours = b.held ? b.held.team === 0 : b.mode === 'pass' ? b.from === 0 : this.poss === 0;
    if (ours) return { id: 'kick', off: !b.held, fill: this.aim ? Math.max(.06, this.aim.power || 0) : 0 };
    return { id: 'intercept', hot: !this.leap && this.time >= (this.snatchAt || 0) && !!this.lane(), fill: this.leap ? 1 : 0 };
  }

  on_tackled(dt, input, edge) {
    const { c } = this.tackle, t = c.team; attackShape(this, t, dt); defenceShape(this, 1 - t, dt, NO_INPUT, () => false);
    this.tapCounter(t, edge);
    if (this.offload(t, edge)) return;
    if (this.pt >= this.pdur) { const d = this.dir(t); if (-c.z * d > GOAL) return this.startScrum(1 - t, c.x, -d * (GOAL - 5), 'Five-metre scrum');
      if (c.z * d > GOAL - .3) return this.scoreTry(c);
      if (Math.abs(c.x) > HALF_W - .3) return this.intoTouch(1 - t, c.x, c.z);
      this.startRuck(c.x, c.z); }
  }

  /** Can the tackled man still move the ball on? Not once he is on the ground, in touch or over the try line. */
  alive() { const c = this.tackle.c; return this.phase === 'tackled' && this.pt < GROUND && Math.abs(c.x) <= HALF_W - .3 && c.z * this.dir(c.team) <= GOAL - .3; }
  /** Carries out an offload that was asked for, and decides on one for the computer. True when the ball has gone. */
  offload(t, edge) {
    const T = this.tackle, c = T.c, user = t === 0 && !this.auto, up = this.alive(), D = this.auto ? .6 : t === 0 ? 0 : this.diff.offload;
    if (T.off && Math.abs(c.x) > HALF_W - .3) T.off = this.tell = T.want = null; // carried into touch before it left his hands
    if (T.off) { if (this.time < T.off.at) return false; this.pass(c, T.off.s, .72, T.off.q); this.setPhase('open'); this.emit('offload'); this.say('Offload!', c.info.name, 1.2); return true; }
    if (user) {
      const k = edge('passL') ? 1 : edge('passR') ? -1 : 0; if (k && up) T.want = k; else if (k && !T.late && this.pt >= GROUND) { T.late = true; this.emit('nopass'); this.say('Tackled', 'Too late to offload', 1); }
      const q = up && T.want && this.receiver(c, T.want, true); if (q) T.off = { s: T.want, q, at: this.time + REACH_OUT }; // nobody there yet: it goes as soon as somebody is
    } else if (!T.asked && up && this.pt > .1) {
      T.asked = true; const s = [1, -1].map(s => ({ s, q: this.receiver(c, s, true) })).filter(o => o.q && this.nearestFoe(o.q) > 1.8).sort((a, b) => this.nearestFoe(b.q) - this.nearestFoe(a.q))[0];
      if (s && this.rng.chance(clamp(.05 + (c.skill - .6) * .4, .03, .17) * D)) { const wait = this.auto ? REACH_OUT : clamp(this.diff.tell, .2, GROUND - .16); T.off = { ...s, at: this.time + wait }; if (!this.auto) this.tell = { to: s.q }; }
    }
    return false;
  }

  /** Counter button: every press shoves; every third one also drags a man in, who is then missing from the line */
  tapCounter(t, edge) {
    if (t !== 1 || this.auto || !edge('act') || this.counter >= TAPS) return; this.counter++; this.emit('shove');
    if (this.phase === 'ruck' && this.counter % 3 === 0) { const s = this.spot, p = this.side(0).filter(p => this.free(p) && !p.bind && p.no !== 9 && dist(p, s) < 12).sort((a, b) => dist(a, s) - (a.no <= 8 ? 4 : 0) - dist(b, s) + (b.no <= 8 ? 4 : 0))[0]; if (p) { p.bind = true; p.goal = { x: s.x + (this.counter > 4 ? -.8 : .8), z: s.z - 1.1, face: 0, pace: 1 }; this.ruckers.push(p); } }
  }

  on_ruck(dt, input, edge) {
    const t = this.tackle.c.team, d = this.dir(t); this.tapCounter(t, edge); attackShape(this, t, dt); defenceShape(this, 1 - t, dt, NO_INPUT, () => false);
    for (const p of this.ruckers) if (p.goal && dist(p, p.goal) < .8 && p.action !== 'ruck') { this.act(p, 'ruck', 1); this.emit('thud', { soft: true }); }
    if (this.pt < this.pdur) return;
    if (this.checkTime(true)) return;
    for (const p of this.ruckers) { p.busy = .7; p.bind = false; }
    const { x, z } = this.spot;
    const f = t === 1 && !this.auto ? this.counter / TAPS : 0; if (f && this.ruckWon && !this.ruckPen) { if (this.rng.chance(this.diff.counter * f)) return this.turnover(0, x, z + d * .9, 'Counter-ruck'); if (this.rng.chance(.05 * f)) return this.penalty(1, x, z, 'Hands in the ruck'); }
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
    if (this.isAI(t)) { if (this.time > this.decide - (this.auto ? 0 : this.diff.tell * .7) && this.time - this.readyAt > .25) aiHalfback(this, h, out); return; }
    if (edge('act') && this.time - this.readyAt > .8) { out(); h.gotAt = this.time; this.aim = { p: h, t: 0, a: 0 }; return; } // box kick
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

  on_lineout(dt, input, edge) { stepLineout(this, edge); }

  on_touchkick() {
    const t = this.poss, k = this.kicker, q = this.touchAt;
    if (!this.done && this.pt > 1.8 && (this.pt > 8 || (dist(k, k.goal) < .3 && this.allSet(k)))) { this.done = true; this.pdur = 1e9; this.swing(k, 'punt', this.spot, q.x + Math.sign(q.x) * 4, q.z, true, () => { this.kickTo(k, q.x + Math.sign(q.x) * 4, q.z, 2.3); this.pdur = this.pt + 2; }); }
    if (this.done && this.ball.held !== k && this.pt > this.pdur) this.startLineout(t, this.touchAt.x, this.touchAt.z);
  }

  on_try() {
    if (this.pt > 1.9 && this.scorer.action === 'dive') { this.act(this.scorer, 'getup', 1); this.scorer.busy = 1; const b = this.ball; b.held = null; b.mode = 'ground'; b.y = .13; }
    if (this.pt > 2.2) for (const p of this.side(this.tryAt.team)) if (!p.action && dist(p, this.scorer) < 9 && p.no % 3 !== 1) this.act(p, p.no % 2 ? 'cheer' : 'fist', 1.1);
    for (const p of this.side(this.tryAt.team)) if ((p.action === 'cheer' || p.action === 'fist') && p.at > 1) p.at = 0;
    if (this.pt >= this.pdur) { if (this.half === 3 && this.checkTime()) return; const t = this.tryAt.team, d = this.dir(t), x = this.tryAt.x; this.startGoalKick(t, x, d * (GOAL - clamp(17 + Math.abs(x) * .55, 17, 32)), 2); }
  }

  on_goalkick(dt, input, edge) {
    const k = this.kick, kr = this.kicker, b = this.ball, d = this.dir(k.team); k.t += dt;
    if (!k.locked) {
      if (!k.set) { if ((dist(kr, kr.goal) < .3 && this.allSet(kr)) || k.t > 8) { k.set = true; k.t = 0; } return; }
      k.aim += k.dir * k.speed * (1 + k.shake * Math.sin(k.t * 6.3) * Math.sin(k.t * 2.7 + 1)) * dt; if (Math.abs(k.aim) > 1) { k.aim = Math.sign(k.aim); k.dir *= -1; }
      if (this.isAI(k.team)) { if (k.t > 1.4) { const ok = this.rng.chance(k.shot.chance); this.lockKick(ok ? this.rng.range(-.7, .7) : (this.rng.chance(.5) ? 1 : -1) * this.rng.range(1.1, 1.8)); } }
      else if (edge('act') || (edge('run') && !input.stick) || edge('passL') || edge('passR')) this.lockKick(k.aim * this.kickSpread(k)); else if (k.t > 14 && !k.wait) this.lockKick(k.aim * this.kickSpread(k));
      return;
    }
    if (k.cross && k.t > k.cross && !k.done) { k.done = true; const good = k.res; if (good) { this.addPoints(k.team, k.points, 'goal'); if (k.points === 2) this.stats[k.team].conversions++; } this.say(good ? "It's good!" : 'Missed', `${this.teams[0].short} ${this.score[0]} – ${this.score[1]} ${this.teams[1].short}`, 2); this.emit(good ? 'goal' : 'miss', { team: k.team }); }
    if (!k.done) return; const restart = k.res || k.points === 2;
    if (!k.back && k.t > k.cross + .9) { k.back = true; if (restart) this.kickoffPlaces(1 - k.team); else this.dropoutPlaces(1 - k.team); for (const p of this.players) p.goal.pace = WALK; } // both sides turn and walk back
    if (k.t > k.cross + 3.6) { if (this.checkTime()) return; if (restart) this.startKickoff(1 - k.team); else this.startScrumOrDrop(1 - k.team); }
  }
  /** the ball leaves the tee, so as to cross the bar at the chosen offset */
  struck() {
    const k = this.kick, b = this.ball, d = this.dir(k.team), T = clamp(.9 + k.shot.dist / 26, 1.2, 2.9), gz = d * GOAL, tx = k.err * POST; k.res = Math.abs(k.err) < .97; b.mode = 'goal'; b.style = 'place'; b.vx = (tx - b.x) / T; b.vz = (gz - b.z) / T;
    const h = BAR + 2.6 + (45 - Math.min(k.shot.dist, 45)) * .06; b.vy = (h - b.y + G * T * T / 2) / T; k.cross = k.t + T; this.emit('kick');
  }
  /** wider and longer kicks punish a poor stop more, and so does a kicker who misses often */
  kickSpread(k) { return lerp(1.45, 2.6, clamp((k.shot.dist - 15) / 35 + Math.abs(k.x) / 70, 0, 1)) * (1 + .24 * (k.nerve || 0)) * (1 + .5 * (k.far || 0)); }
  dropoutPlaces(team) {
    const d = this.dir(team), own = this.lanes(0); let n = 0; this.place(this.man(team, 10), 0, -d * 32);
    for (const p of this.side(team)) if (p.no !== 10) { const i = n++ * 5 % 14; this.place(p, own[i], -d * (30 + (i % 3) * 2.4)); } for (const p of this.side(1 - team)) this.place(p, ((p.no * 7) % 15 - 7) * 4.2, d * (-8 + (p.no % 5) * 6));
  }
  startScrumOrDrop(team) { // 22 drop-out, taken as a long restart
    const d = this.dir(team); this.clearActions(); this.kickTeam = team; const k = this.man(team, 10); this.kicker = k; this.setPhase('dropout', SETTLE); this.poss = 1 - team; Object.assign(this.ball, { held: k, mode: 'held' }); this.say('22 drop-out', this.teams[team].name, 2.6); this.dropoutPlaces(team);
    this.dropAim = { x: this.rng.range(-18, 18), z: d * this.rng.range(8, 18) }; const L = lineUp('drop', { x: 0, z: -d * 28 }, Math.atan2(this.dropAim.x, this.dropAim.z + d * 28), k.foot); this.place(k, L.start.x, L.start.z, L.run); this.lineUpAll(k); this.walkIn(k, 2); this.control = null; this.done = false;
  }
  on_dropout() { const k = this.kicker, a = this.dropAim; if (this.done || !this.ready(k)) return; this.done = true; this.emit('whistle', {}); this.swing(k, 'drop', { x: 0, z: -this.dir(this.kickTeam) * 28 }, a.x, a.z, true, () => { this.kickTo(k, a.x, a.z, 3); this.setPhase('open'); this.shapeAt = 0; }); }

  checkTime(ruck = false) {
    if (!this.timeUp() || (ruck && this.half < 3 && this.clock < this.halfSeconds + 12)) return false;
    const more = this.half === 1 || (this.half === 2 && this.decider && this.score[0] === this.score[1]);
    this.emit('whistle', { long: true }); this.clearActions(); this.control = null; Object.assign(this.ball, { mode: 'ground', held: null, y: .13, vx: 0, vy: 0, vz: 0 });
    for (const p of this.players) p.goal = { x: p.x * .9, z: p.z * .9, pace: .2 };
    if (more) { this.setPhase('halftime', 1e9); this.say(this.half === 1 ? 'Half-time' : 'Extra time', `${this.teams[0].short} ${this.score[0]} – ${this.score[1]} ${this.teams[1].short}`, 1e9); } else { this.setPhase('fulltime', 1e9); this.say('Full-time', `${this.teams[0].short} ${this.score[0]} – ${this.score[1]} ${this.teams[1].short}`, 1e9); this.over = true; }
    this.emit(more ? 'half' : 'full'); return true;
  }
  on_halftime() { if (this.auto && this.pt > 1) this.secondHalf(); }
  on_fulltime() {}
  /** after a break: the second half, or extra time */
  secondHalf() { if (this.phase !== 'halftime') return; this.half++; this.clock = 0; this.banner = null; this.startKickoff(this.half === 2 ? 1 - this.firstKick : this.firstKick); }

  // ------------------------------------------------------------ motion
  moveAll(dt) {
    for (const p of this.players) {
      let tx = 0, tz = 0, A = p.acc; const g = p.goal, c = this.ball.held === p;
      if (p.kick) { this.swinging(p, dt); if (p.at >= 1) p.action = null; continue; }
      if (p.busy > 0 && p.action !== 'passL' && p.action !== 'passR') { const f = Math.exp(-dt * 3.2); p.vx *= f; p.vz *= f; p.x += p.vx * dt; p.z += p.vz * dt; continue; }
      const b0 = this.ball; if (b0.mode === 'pass' && b0.to === p && b0.tl > 0) { // run on to the pass and arrive with it, at pace
        const T = Math.max(b0.tl, .07), vx = (b0.target.x - p.x) / T, vz = (b0.target.z - p.z) / T, v = Math.hypot(vx, vz), k = Math.min(1, p.max * 1.05 / (v || 1)); tx = vx * k; tz = vz * k; A *= 1.6; // (a man going for an interception gets the same burst)
      } else if (p.steer && c && this.phase === 'open') { tx = p.steer.x; tz = p.steer.z; A *= 1.5; } else if (g) {
        const dx = g.x - p.x, dz = g.z - p.z, r = Math.hypot(dx, dz), v = Math.min(p.max * (g.pace ?? .8), r * (g.exact ? 5 : 2.6)); if (r > .06) { tx = dx / r * v; tz = dz / r * v; } }
      if (p.steer && !c) p.steer = null; if (this.leap && this.leap.p === p) A *= 2; if (this.phase === 'tackled' && this.pt < GROUND && p.team === this.tackle.c.team) A *= 2.4; // support checks its stride to stay behind the man being tackled
      const st = lerp(.93, 1, p.stam); tx *= st; tz *= st; const ax = tx - p.vx, az = tz - p.vz, a = Math.hypot(ax, az), m = Math.min(a, A * dt); if (a > 1e-4) { p.vx += ax / a * m; p.vz += az / a * m; }
      p.x += p.vx * dt; p.z += p.vz * dt; const v = Math.hypot(p.vx, p.vz); p.stam = clamp(p.stam + (v > 6.5 ? -.02 : .03) * dt, .25, 1);
      const b = this.ball; let th = p.h; if (v > (g?.pace <= .3 ? .7 : this.poss === p.team || c ? 1.2 : 4.4)) th = Math.atan2(p.vx, p.vz); else if (g && g.face != null && v < 1.2) th = g.face; else if (g && g.look) th = Math.atan2(g.look.x - p.x, g.look.z - p.z); else if (!c) th = Math.atan2(b.x - p.x, b.z - p.z);
      let dh = th - p.h; dh -= Math.round(dh / (2 * Math.PI)) * 2 * Math.PI; p.h += dh * (1 - Math.exp(-dt * (c ? 11 : 8))); p.turn = dh;
      if (p.action === 'passL' || p.action === 'passR' || p.action === 'catch' || p.action === 'getup' || p.action === 'punt' || p.action === 'kick' || p.action === 'jump' || p.action === 'lift' || p.action === 'throw') { if (p.at >= 1) p.action = null; }
    }
    for (const p of this.players) if (p.busy <= 0 && ['tackle', 'fall', 'fallL', 'ruck', 'dive', 'prone'].includes(p.action) && !(p.action === 'ruck' && this.phase === 'ruck')) { this.act(p, 'getup', p.action === 'ruck' ? .5 : .85); if (p.action === 'getup') p.busy = p.dur * .7; }
    // keep bodies apart
    const P = this.players; for (let i = 0; i < 30; i++) for (let j = i + 1; j < 30; j++) { const a = P[i], b = P[j]; if (a.busy > 0 || b.busy > 0 || a.bind || b.bind || (this.phase === 'base' && (a === this.half9 || b === this.half9)) || (this.phase === 'scrum' && a.no <= 8 && b.no <= 8)) continue; const dx = b.x - a.x, dz = b.z - a.z, r2 = dx * dx + dz * dz, R = a.team === b.team ? .95 : .7; if (r2 < R * R && r2 > 1e-6) { const r = Math.sqrt(r2), k = (R - r) / r * .25; a.x -= dx * k; a.z -= dz * k; b.x += dx * k; b.z += dz * k; } }
  }

  moveBall(dt) {
    const b = this.ball; if (b.mode === 'held') { const c = b.held; b.x = c.x; b.z = c.z; b.y = 1; return; }
    if (b.mode === 'ground' || b.mode === 'tee' || b.mode === 'drop') return;
    b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.vy -= G * dt; b.spin += dt * (b.mode === 'pass' ? 18 : 11);
    if (b.mode === 'pass') {
      b.tl -= dt; const q = b.to;
      if (this.phase === 'open') for (const f of this.side(1 - b.from)) { const l = this.leap?.p === f && !this.leap.guess; if (this.free(f) && dist(f, b) < (l ? 1.3 : .75) && b.tl > (l ? 0 : .06) && !(f.tried === b.passer.gotAt)) { f.tried = b.passer.gotAt; if (this.rng.chance(l ? this.diff.pick : this.auto ? .22 : f.team === 0 ? .1 : this.diff.read)) { this.give(f); this.say('Intercepted!', f.info.name, 1.8); this.emit('turnover', { team: f.team, by: f }); this.stats[f.team].turnovers++; if (f.team === 0 && !this.auto) this.control = f; return; } if (l) { this.say('Just missed', f.info.name, 1); this.beaten(); } } }
      if (b.tl <= .16 && q.action !== 'catch' && !['fall', 'fallL'].includes(q.action)) this.act(q, 'catch', .4);
      if (b.tl <= 0) { if (dist(q, b) < 1.7 && this.free(q)) { const press = this.nearestFoe(q) < 1.3, drop = (b.offload ? b.offload + .16 * clamp((2.6 - this.nearestFoe(q)) / 1.6, 0, 1) : press ? .085 : .014) * clamp(2.5 - 1.9 * (q.skill * .65 + b.passer.skill * .35), .35, 2) * (q.team === 0 && !this.auto && !b.offload ? .75 : 1); if (this.rng.chance(drop)) return this.knockOn(q); this.give(q); this.emit('catch'); if (q.team === 0 && !this.auto) this.control = q; } else { b.mode = 'loose'; b.to = null; } }
      return;
    }
    if (b.mode === 'kick') {
      if (this.phase === 'open' && b.kick && Math.abs(b.x) > HALF_W) return this.kickedOut(false);
      const p = [this.catcher, b.kick && this.chaser].filter(p => p && this.free(p) && dist(p, b) < 1.3).sort((p, q) => dist(p, b) - dist(q, b))[0]; if (this.phase === 'open' && p && b.vy < 0 && b.y < 2.1) { this.act(p, 'catch', .45); if (this.rng.chance(.02)) return this.knockOn(p); const own = b.kick && b.kick.team === p.team; this.give(p); this.emit('catch'); if (own) this.say('Won back!', p.info.name, 1.4); this.catcher = null; if (p.team === 0 && !this.auto) this.control = p; return; }
      if (b.y < .14 && b.vy < 0) { b.y = .14; b.mode = 'loose'; b.vy = 3.2; b.vx *= .5; b.vz *= .5; }
      return;
    }
    if (b.mode === 'goal') { if (b.y < .14) { b.y = .14; b.vy *= -.4; b.vx *= .6; b.vz *= .6; } return; }
    if (b.mode === 'loose') {
      if (b.y < .14 && b.vy < 0) { b.y = .14; b.vy = Math.abs(b.vy) > 1 ? -b.vy * .42 : 0; b.vx = b.vx * .7 + (Math.abs(b.vy) > .5 ? this.rng.range(-1, 1) : 0); b.vz *= .7; }
      if (this.phase !== 'open') return;
      if (b.kick && Math.abs(b.x) > HALF_W) return this.kickedOut(true);
      if (b.kick && b.z * this.dir(b.kick.team) > DEAD - .5) { const k = b.kick; return this.startScrum(1 - k.team, k.x, k.z, 'Kicked dead'); }
      if (Math.abs(b.x) > HALF_W) return this.intoTouch(1 - (b.from ?? 0), b.x, b.z);
      if (Math.abs(b.z) > DEAD - .5) return this.startScrum(b.z > 0 ? 1 : 0, b.x, Math.sign(b.z) * (GOAL - 5), 'Ball dead');
      if ((b.looseFor = (b.looseFor || 0) + dt) > 8) { b.looseFor = 0; return this.startScrum(this.poss ?? 0, b.x, b.z, 'Scrum'); }
      const near = this.players.filter(p => this.free(p)).sort((x, y) => dist(x, b) - dist(y, b))[0];
      if (near && dist(near, b) < .85 && b.y < 1.6) { this.give(near); this.emit('catch'); if (near.team === 0 && !this.auto) this.control = near; }
    }
  }
  knockOn(q) { this.emit('knock'); const b = this.ball; b.held = null; b.to = null; if (this.checkTime()) return; this.startScrum(1 - q.team, q.x, q.z, 'Knock-on'); }

  /** which team-mates the user can hit right now, for the on-screen markers */
  targets() { const c = this.ball.held; if (!c || c.team !== 0 || this.auto || !['open', 'base', 'tackled'].includes(this.phase)) return [null, null]; if (this.phase === 'tackled') return this.alive() && !this.tackle.off ? [this.receiver(c, 1, true), this.receiver(c, -1, true)] : [null, null]; return [this.receiver(c, 1), this.receiver(c, -1)]; }
  /** what the pass buttons can do for a man of yours who is being tackled: [left, right]; null when nobody is */
  offers() { return this.auto || !['tackled', 'ruck'].includes(this.phase) || this.tackle.c.team !== 0 ? null : this.targets().map(Boolean); }
}
export { pursue, bestDefender };
