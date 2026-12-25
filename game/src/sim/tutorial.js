// The tutorial: short lessons played on the real pitch with the real match rules. No rendering, no DOM.
import { STEP, NO_INPUT, DIFFICULTY } from './match.js';
import { HALF_W, dist } from './field.js';
import { call } from './lineout.js';

const EASY = { ...DIFFICULTY.easy, tell: 1, pick: 1, counter: 1, userTackle: .5, read: 0, line: { call: 1.8, win: 1.2, watch: 2.6, guess: 0, lose: 1 } };
const SIDE = t => t ? 'the <kbd>joystick</kbd>' : '<kbd>←</kbd> <kbd>→</kbd>', STICK = t => t ? '<kbd>joystick</kbd>' : '<kbd>↑</kbd>', ACT = (t, n) => t ? `<kbd>${n}</kbd>` : `<kbd>S</kbd> (${n})`;

/** Put the named men on the pitch ({ number: [x, z] }); everyone else watches from the touchline. */
function scene(m, ours, theirs = {}) {
  m.clearActions(); Object.assign(m, { banner: null, kick: null, aim: null, leap: null, tell: null, snatchAt: 0, spot: null, counter: 0, tackle: null, ruckers: [], engaged: false, drive: 0, catcher: null, chaser: null, thrown: false, hands: 0, script: null, still: false, mark: null, scorer: null });
  const z0 = Object.values(ours)[0][1];
  for (const p of m.players) { const at = (p.team ? theirs : ours)[p.no], s = p.team ? -1 : 1; Object.assign(p, { vx: 0, vz: 0, goal: null, steer: null, lane: null, stam: 1, bench: !at, gotAt: 0 }); if (at) { [p.x, p.z] = at; p.h = p.team ? Math.PI : 0; } else { p.x = s * (HALF_W + 3); p.z = z0 + (p.no - 5) * 2.4; p.h = -s * Math.PI / 2; } }
  m.setPhase('open'); m.poss = 0; m.shapeAt = 1e9; // nobody gets a new running line
}
const give = (m, t, no) => { const p = m.man(t, no); m.give(p); p.gotAt = m.time - 1; m.poss = m.shapeTeam = t; m.control = t ? null : p; return p; };
const lanes = (m, o) => { for (const no in o) m.man(0, no).lane = { dx: o[no][0], back: o[no][1], w: 'back' }; };
/** everybody straight to his place, for set pieces */
const settle = m => { for (const p of m.players) { p.bench = false; if (p.goal) { p.x = p.goal.x; p.z = p.goal.z; if (p.goal.face != null) p.h = p.goal.face; } } };
const lost = (m, ...ok) => !ok.includes(m.phase);

/* say: what to do. want: the control to point at. wait: hold the scene until he moves the stick ('move') or presses the action button ('act'); a number holds it for that long.
   done / fail are asked after every step; fail returns what went wrong. */
export const LESSONS = [
  { id: 'run', name: 'Run', want: 'stick', say: t => t ? `Push the ${STICK(t)} to run. Reach the gold light.` : `Hold ${STICK(t)} to run, with <kbd>←</kbd> or <kbd>→</kbd> to turn. Reach the gold light.`,
    set(m) { scene(m, { 12: [0, -32] }); give(m, 0, 12); m.mark = { x: 0, z: -18, r: 2 }; },
    done(m, T) { const c = m.ball.held; if (!c || dist(c, m.mark) > m.mark.r + .4) return false; if (++T.stage === 3) return true; m.mark = T.stage === 1 ? { x: 11, z: -7, r: 2 } : { x: -4, z: 8, r: 2 }; return false; },
    fail: m => lost(m, 'open') && 'Stay on the pitch.' },
  { id: 'pass', name: 'Pass', want: T => T.stage ? 'passR' : 'passL', say: (t, T) => T.stage ? `Now the other way: ${t ? '<kbd>Pass right</kbd>' : '<kbd>D</kbd>'}.` : `Press ${t ? '<kbd>Pass left</kbd>' : '<kbd>A</kbd>'} to pass to the man on your left.`,
    set(m) { scene(m, { 10: [0, -20], 12: [7, -22], 13: [-7, -22] }); lanes(m, { 12: [7, 2], 13: [-7, 2] }); give(m, 0, 10); },
    done(m, T) { const c = m.ball.held; if (!c || c.no === 10) return false; if (c.no !== (T.stage ? 13 : 12)) return false; if (T.stage) return true; T.stage = 1; T.scene(); T.note = 'Good.'; return false; },
    fail: (m, T) => { const q = m.ball.to || m.ball.held; return q && q.no === (T.stage ? 12 : 13) ? `That was ${T.stage ? 'left' : 'right'}. Try Pass ${T.stage ? 'right' : 'left'}.` : lost(m, 'open') && 'Dropped it. Once more.'; } },
  { id: 'score', name: 'Score a try', want: T => { const c = T.m.ball.held, f = T.m.man(1, 15); return c && c.team === 0 && c.no === 12 && dist(c, f) < 9 ? 'passL' : 'stick'; }, wait: 'move', say: t => `Run at the defender, pass left before he hits you, then cross the line.`,
    set(m) { scene(m, { 12: [-3, 20], 13: [5, 17.5] }, { 15: [-3, 39] }); lanes(m, { 13: [8, 2] }); give(m, 0, 12); },
    done: m => m.phase === 'try', fail: m => ['tackled', 'ruck'].includes(m.phase) ? 'Tackled. Pass a little earlier.' : lost(m, 'open', 'try') && 'Not quite. Once more.', rest: 3.4 },
  { id: 'offload', name: 'Offload', wait: 'move', want: T => T.m.offers()?.[0] ? 'passL' : T.m.phase === 'open' && !T.m.tackle ? 'stick' : null, say: t => `Run into the tackler. As he hits you, press ${t ? '<kbd>Offload</kbd> on the left' : '<kbd>A</kbd>'}. Once you are on the ground it is too late.`,
    set(m) { scene(m, { 12: [0, -8], 13: [3.6, -9.8] }, { 7: [0, 2] }); lanes(m, { 13: [3.6, 1.8] }); give(m, 0, 12); },
    tick(m) { const c = m.man(0, 12), d = m.man(1, 7); if (m.phase === 'open' && m.ball.held === c && !m.tackle) { d.goal = { x: c.x, z: Math.max(c.z + .5, d.z - 1), pace: .4 }; if (dist(c, d) < 1.05) m.completeTackle(d, c); } },
    done: m => !!m.tackle?.off && m.phase === 'open' && m.ball.held?.no === 13,
    fail: m => m.tackle?.off ? lost(m, 'open', 'tackled') && 'Dropped it. Once more.' : m.phase === 'ruck' ? 'Too late: he was down. Press it as he hits you.' : (m.ball.mode === 'pass' || (m.ball.held && m.ball.held.no !== 12)) ? 'Too early. Take the tackle first.' : (lost(m, 'open', 'tackled') || m.ball.held?.z > 14) && 'Run straight at him.', rest: 1.5 },
  { id: 'kick', name: 'Kick', want: 'act', say: (t, T) => T.stage ? `Now aim: ${t ? 'point the <kbd>joystick</kbd> up and left' : 'hold <kbd>←</kbd>'} while you hold ${ACT(t, 'Kick')}.` : `Hold ${ACT(t, 'Kick')}. The ring runs ahead: let go when it is in the gold light.`,
    set(m, T) { scene(m, { 10: [0, -26] }); give(m, 0, 10); m.mark = T.stage ? { x: 19, z: 4, r: 10 } : { x: 0, z: 8, r: 7 }; },
    done(m, T) { const b = m.ball; if (b.mode === 'kick') T.land = b.land; if (!T.land || b.mode === 'kick' || dist(T.land, m.mark) > m.mark.r) return false; if (T.stage) return true; T.stage = 1; T.scene(); T.note = 'Good kick.'; return false; },
    fail(m, T) { const L = T.land, k = m.mark; if (!L || m.ball.mode === 'kick') return lost(m, 'open') && 'Once more.'; return Math.abs(L.x - k.x) > k.r ? 'Wide. Aim at the gold light.' : L.z < k.z ? 'Too short. Hold it longer.' : 'Too far. Let go sooner.'; } },
  { id: 'goal', name: 'Kick at goal', want: 'act', say: t => `Press ${ACT(t, 'Kick')} when the marker is in the green.`,
    set(m) { scene(m, { 10: [0, 20] }); m.startGoalKick(0, 5, 25, 3); m.banner = null; m.kick.speed *= .8; m.kick.wait = true; settle(m); },
    done: m => !!m.kick?.done && m.kick.res, fail: m => !!m.kick?.done && 'Wide. Wait for the green.', rest: 1.8 },
  { id: 'tackle', name: 'Tackle', want: 'stick', wait: 'move', say: t => t ? `They have the ball. Push the ${STICK(t)} at the runner: you tackle by running into him.` : `They have the ball. Hold ${STICK(t)} to chase the runner: you tackle by running into him.`,
    set(m) { scene(m, { 7: [1, 9.5] }, { 12: [0, 18] }); give(m, 1, 12); m.control = m.man(0, 7); m.pickUntil = 1e9; m.still = true; m.script = (m, c) => { c.steer = { x: -2.4, z: -3.6 }; c.goal = null; }; },
    done: m => m.phase === 'tackled', fail: m => (m.phase !== 'open' || m.ball.held?.z < -24) && 'He got past. Go straight at him.', rest: 1.7 },
  { id: 'intercept', name: 'Intercept', want: T => T.m.action()?.hot ? 'act' : null, wait: 2.2, say: t => `Wait. When ${ACT(t, 'Intercept')} lights up they are about to pass: press it at once.`,
    set(m, T) { scene(m, { 13: [1.8, 10.2] }, { 10: [-2, 17], 12: [9, 19.5] }); give(m, 1, 10); m.control = m.man(0, 13); m.pickUntil = 1e9; m.still = true; T.at = m.time + 1.6;
      m.script = (m, c) => { c.steer = { x: 0, z: -1.6 }; c.goal = null; const q = m.man(1, 12); q.goal = { x: 9, z: c.z + 2.5, pace: .4 }; if (m.tell) { if (m.time >= m.tell.at) { m.tell = null; m.pass(c, 1); } } else if (!T.sent && m.time > T.at) { T.sent = true; m.tell = { from: c, s: 1, to: q, at: m.time + m.diff.tell }; } }; },
    done: m => m.ball.held?.team === 0, fail: (m, T) => m.leap?.guess ? 'Too early. Wait until it lights up.' : (T.sent && m.ball.held?.no === 12 || lost(m, 'open')) && 'Too late. Press as soon as it lights up.', rest: 1.6 },
  { id: 'counter', name: 'Counter', want: 'act', wait: 'act', say: t => `He is down and they are guarding the ball. Tap ${ACT(t, 'Counter')} fast to push them off it.`,
    set(m) { scene(m, { 7: [.9, 6.8], 1: [-2, 3], 3: [2, 3], 5: [0, 1.5] }, { 12: [0, 8], 9: [1, 15], 1: [2, 11], 2: [-2, 11], 4: [0, 13] }); const c = give(m, 1, 12); m.completeTackle(m.man(0, 7), c); m.emit('thud'); },
    tick(m) { if (m.phase !== 'ruck') return; m.ruckPen = false; m.pdur = m.counter >= 8 ? Math.min(m.pdur, m.pt + .25) : Math.max(m.pdur, 3.2); },
    done: m => m.phase === 'base' && m.poss === 0, fail: m => lost(m, 'tackled', 'ruck') && 'They kept it. Tap faster.', rest: 1.8 },
  { id: 'scrum', name: 'Scrum', want: 'act', say: t => `When the packs come together, tap ${ACT(t, 'Push')} fast to drive them back.`,
    set(m) { scene(m, { 9: [0, 0] }); m.startScrum(0, 0, 0); m.banner = null; settle(m); m.pt = .8; },
    done: m => m.push >= 8, fail: m => lost(m, 'scrum') && 'Tap Push faster.', rest: 1.4 },
  { id: 'lineout', name: 'Lineout', wait: 3.2, want: T => { const m = T.m, L = m.lineout, A = m.action(); if (T.held || m.phase !== 'lineout') return null; return T.stage ? L.at ? null : A?.hot ? 'act' : 'stick' : L.up[0] ? null : m.tell && L.pick !== L.call ? 'stick' : A?.hot ? 'act' : null; },
    say: (t, T) => T.stage ? `Your throw. They mark the man with the <kbd>!</kbd>. Pick another with ${SIDE(t)}, then press ${ACT(t, 'Throw')}.` : `Their throw. The <kbd>!</kbd> shows who it is for. Move to him with ${SIDE(t)}, then press ${ACT(t, 'Jump')} when it lights up.`,
    set(m, T) { scene(m, { 2: [35, 0] }); m.startLineout(T.stage ? 0 : 1, 35, 0); m.banner = null; settle(m); m.pt = 1.2; if (!T.stage) call(m.lineout, 3.4, m.lineout.watch); },
    done(m, T) { if (m.phase === 'lineout' || m.poss !== 0) return false; if (T.stage) return true; T.stage = 1; T.scene(); T.note = 'Stolen!'; return false; },
    fail: m => m.phase !== 'lineout' && m.poss === 1 && (m.lineout.team ? { 'Wrong man': 'Wrong man. Go to the one with the !', 'Too early': 'Too early. Wait until Jump lights up.', 'Too late': 'Too late. Jump as the ball is thrown.' }[m.lineout.why] || 'Their ball. Press Jump when it lights up.' : 'They were marking him. Pick another man.'), rest: 1.8 },
];

export class Tutorial {
  constructor(m) { this.m = m; m.diff = EASY; m.charge = 1.5; this.time = 0; this.tries = 0; this.finished = false; this.begin(0); }
  get lesson() { return LESSONS[this.i]; }
  get n() { return LESSONS.length; }
  /** time runs slower while there is an offload to be learnt */
  get slow() { return this.lesson.id === 'offload' && !this.result && !!this.m.offers()?.some(Boolean); }
  text(touch) { return this.lesson.say(touch, this); }
  /** the control the player needs now: 'stick', 'passL', 'passR', 'act' or null */
  get want() { const w = this.lesson.want; return this.result ? null : typeof w === 'function' ? w(this) : w; }
  begin(i) { this.i = i; this.stage = 0; this.note = ''; this.scene(); }
  /** (re)build the scene of the present lesson; cut tells the picture to jump there */
  scene() { this.t = 0; this.result = null; this.land = null; this.sent = false; this.held = this.lesson.wait != null; this.clean = false; this.cut = true; this.m.prev = NO_INPUT; this.lesson.set(this.m, this); }
  skip() { if (this.i + 1 < LESSONS.length) this.begin(this.i + 1); else this.finished = true; }
  finish(ok, note) { this.result = ok ? 'done' : 'again'; this.note = note; this.until = this.t + (ok ? this.lesson.rest || 1.3 : 1.7); }

  step(input) {
    const m = this.m, L = this.lesson; if (this.finished) return; this.t += STEP; this.time += STEP;
    if (this.result) { this.advance(NO_INPUT); if (this.t > this.until) { if (this.result === 'done') this.skip(); else { this.tries++; this.note = ''; this.scene(); } } return; }
    const moving = !!input.stick || input.run || input.left || input.right; if (!moving && !input.act && this.t > .25) this.clean = true; // a thumb left on from the last lesson does not count
    if (this.held) { if (typeof L.wait === 'number' ? this.t < L.wait && !(input.act && this.clean) : !(this.clean && (L.wait === 'act' ? input.act : moving))) return; this.held = false; this.t = 0; if (typeof L.wait === 'number') this.at = m.time + 1.2; }
    if (this.note && this.t > 1.2) this.note = '';
    this.advance(input); if (L.done(m, this)) return this.finish(true, 'Well done!'); if (this.t === 0) return; const why = L.fail(m, this); if (why) this.finish(false, why);
  }
  advance(input) { const m = this.m; m.clock = 0; for (const p of m.players) if (p.bench) p.busy = 1e6; this.lesson.tick?.(m); m.step(input); }
}
