// The lineout: who is thrown to, who goes up against him, and when.
import { clamp } from './field.js';
import { lineSlot } from './ai.js';

export const PODS = [1, 3, 5], WHERE = ['front', 'middle', 'back']; // the places in the line of the men who are lifted, each by the two next to him
const G = 9.81, FORM = 1.7, WIND = .6, HANG = [.6, .74, .88], JUMP = 1.25; // seconds: the lines form; the hooker's swing; the ball's flight; a jump
const EARLY = .82, LATE = .42; // a man who left the ground this long before the ball arrives is at full height
const lifters = (m, team, pod) => m.side(team).filter(p => p.no <= 8 && p.no !== 2 && Math.abs(lineSlot(p.no, team === m.lineout.team) - PODS[pod]) === 1);

export function startLineout(m, team) {
  const r = m.rng, L = m.lineout = { team, pods: [0, 1].map(k => PODS.map(s => m.side(k).find(p => p.no <= 8 && p.no !== 2 && lineSlot(p.no, k === team) === s))), pick: 1, call: null, at: null, land: null, up: [null, null], foe: null, watch: r.chance(.5) ? 0 : 2, next: 0, win: null, why: '' };
  if (m.isAI(team)) call(L, m.auto ? 3 : r.range(2.9, 4.3), [0, 0, 0, 1, 1, 1, 2, 2][Math.floor(r.range(0, 8)) % 8]);
}
/** the hooker lets go at this time, to this man */
export function call(L, at, pod) { L.at = at; L.call = pod; L.land = at + HANG[pod]; }

function lift(m, team, pod) {
  const j = m.lineout.pods[team][pod]; m.lineout.up[team] = { pod, at: m.pt }; m.act(j, 'jump', JUMP); j.bind = true;
  for (const p of lifters(m, team, pod)) { m.act(p, 'lift', JUMP); p.bind = true; const x = j.goal ? j.goal.x : j.x; p.goal = { ...p.goal, x: x + Math.sign(p.x - x) * .66, pace: 1, exact: true }; }
}
/** how well a jump at that moment meets the ball: 1 = at full height, 0 = nowhere near it */
const timing = u => u > EARLY ? clamp(1 - (u - EARLY) / .28, 0, 1) : u < LATE ? clamp((u - .15) / (LATE - .15), 0, 1) : 1;

/** the ball has reached the jumpers: who has it? */
function judge(m) {
  const L = m.lineout, t = L.team, f = 1 - t, D = m.diff.line, up = L.up[f];
  if (m.auto) return up && L.stolen ? f : t;
  if (t === 0) return up?.pod === L.call && m.rng.chance(D.lose) ? 1 : 0;
  if (!up) return 1; if (up.pod !== L.call) { L.why = 'Wrong man'; return 1; }
  const u = L.land - up.at, q = timing(u); if (q < .25) { L.why = u > EARLY ? 'Too early' : 'Too late'; return 1; }
  if (m.rng.chance(D.win * q + (L.pods[0][L.call].skill - L.pods[1][L.call].skill) * .5)) return 0; L.why = 'Beaten in the air'; return 1;
}

export function stepLineout(m, edge) {
  const L = m.lineout, t = L.team, f = 1 - t, b = m.ball, th = m.man(t, 2), s = m.spot, sg = Math.sign(s.x), user = !m.auto, D = m.diff?.line, r = m.rng;
  if (user) { // your man: move along the line, then go up (their throw) or have it thrown to him (yours)
    if (!L.up[0] && !(t === 0 && L.at)) { const k = (edge('left') || edge('passL') ? 1 : 0) - (edge('right') || edge('passR') ? 1 : 0); if (k) L.pick = clamp(L.pick - k * sg, 0, 2); } // left on the screen is +x
    m.control = L.pods[0][L.pick]; const go = edge('act') && m.pt > FORM;
    if (t === 1) { if (go && !L.up[0] && m.pt < L.land) lift(m, 0, L.pick); m.tell = m.pt > L.at - D.call && m.pt < L.land ? { to: L.pods[1][L.call] } : null; }
    else if (!L.at) {
      if (m.pt > L.next) { L.watch = (L.watch + (r.chance(.5) ? 1 : 2)) % 3; L.next = Math.max(m.pt, FORM - .5) + D.watch * r.range(.8, 1.2); }
      m.tell = m.pt > FORM - .5 ? { to: L.pods[1][L.watch] } : null;
      if (go || m.pt > 8) { call(L, m.pt + WIND, L.pick); L.foe = r.chance(D.guess) ? L.pick : L.watch; m.tell = null; }
    }
  }
  if (!L.at) return;
  if (m.auto && L.foe == null) { L.foe = r.chance(.6) ? L.call : -1; L.stolen = r.chance(.18); }
  if (m.pt > L.at - WIND && th.action !== 'throw' && !m.thrown) m.act(th, 'throw', WIND / .67);
  if (m.pt > L.land - .58) { if (!L.up[t]) lift(m, t, L.call); if (!L.up[f] && L.foe >= 0 && L.foe != null) lift(m, f, L.foe); }
  if (m.pt > L.at && !m.thrown) {
    m.thrown = true; m.emit('pass'); const h = HANG[L.call], j = L.pods[t][L.call]; Object.assign(b, { held: null, mode: 'throw', x: th.x, y: 2.2, z: th.z });
    b.vx = (j.x - b.x) / h; b.vz = (j.z + (j.z > s.z ? -.25 : .25) - b.z) / h; b.vy = (3.05 - b.y + G * h * h / 2) / h;
  }
  if (m.thrown && L.win == null && m.pt >= L.land) {
    L.win = judge(m); const w = L.pods[L.win][L.call]; m.give(w); m.emit('catch'); if (L.win !== t) m.emit('steal'); if (user) { m.control = L.pods[0][L.pick]; if (L.why) m.say(L.why, L.why === 'Wrong man' ? `They threw to the ${WHERE[L.call]}` : w.info.name, 1.6); else if (t === 0 && L.win === 0) m.say('Clean ball', w.info.name, 1.2); }
  }
  if (L.win != null && m.pt >= L.land + .93) {
    const w = L.win, x = L.pods[w][L.call].x - sg, z = s.z - m.dir(w) * 2.2; for (const p of m.players) { p.action = null; p.bind = false; } m.control = null;
    if (w === t) m.halfback(w, x, z); else m.turnover(w, x, z, 'Lineout stolen');
  }
}
/** what the action button does now */
export function lineoutAction(m) {
  const L = m.lineout, early = m.pt <= FORM;
  if (L.team === 0) return { id: 'throw', off: early || !!L.at, hot: !early && !L.at && L.watch !== L.pick };
  const u = L.land - m.pt; return { id: 'jump', off: early || !!L.up[0] || u <= 0, hot: !L.up[0] && !!m.tell && L.pick === L.call && u < EARLY && u > .25 };
}
