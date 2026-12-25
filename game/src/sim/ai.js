// Positioning and decisions: attacking lines, defensive line, chase, AI ball carrier, set-piece formations.
import { HALF_W, GOAL, clamp, dist, lerp } from './field.js';
import { legRange, GROUND } from './match.js';

const HOLD = .42, READ = .92, ONSIDE = 5.6; // metres the defensive line stands off a ruck: a little more than real life, to open the game up

/** Point where runner p can cut off target c (constant-velocity interception). */
export function pursue(p, c, lead = 1) {
  const dx = c.x - p.x, dz = c.z - p.z, a = c.vx * c.vx + c.vz * c.vz - p.max * p.max, b = 2 * (dx * c.vx + dz * c.vz), k = dx * dx + dz * dz;
  let t; if (Math.abs(a) < 1e-3) t = b < 0 ? -k / b : 1; else { const q = b * b - 4 * a * k; if (q < 0) t = 2.5; else { const r = Math.sqrt(q), t1 = (-b - r) / (2 * a), t2 = (-b + r) / (2 * a); t = Math.min(...[t1, t2].filter(v => v > 0), 3); } }
  t = clamp(t, 0, 3) * lead; return { x: clamp(c.x + c.vx * t, -HALF_W + .4, HALF_W - .4), z: c.z + c.vz * t, t };
}

export function bestDefender(m, team) {
  const b = m.ball, c = b.held || (b.mode === 'pass' ? b.to : null) || b; let best = null, bt = 1e9;
  for (const p of m.side(team)) { if (!m.free(p) || p.bind) continue; let t = pursue(p, { x: c.x, z: c.z, vx: c.vx || 0, vz: c.vz || 0 }).t + dist(p, c) * .04; if (p === m.control) t -= .35; if (c.immune && c.immune[p.id] > m.time) t += 1.5; if (t < bt) { bt = t; best = p; } }
  return best;
}

// ------------------------------------------------------------------ attack
export function attackShape(m, team, dt, half) {
  const b = m.ball, d = m.dir(team), c = b.held && b.held.team === team ? b.held : b.mode === 'pass' ? b.to : half || null;
  const air = b.kick ? (b.mode === 'kick' ? b.land : b) : null, ax = c ? c.x : air ? air.x : m.spot ? m.spot.x : b.x, az = c ? c.z : air ? air.z : m.spot ? m.spot.z : b.z, moving = c && (m.phase === 'open' || (m.phase === 'tackled' && m.pt < GROUND)); // support keeps coming while the ball can still be moved on
  const men = m.side(team).filter(p => p !== c && p !== half && m.free(p) && !p.bind && !(b.mode === 'pass' && p === b.to));
  if (m.shapeAt === undefined || m.time >= m.shapeAt || m.shapeTeam !== team) { // hand out running lanes about once a second
    m.shapeAt = m.time + .9; m.shapeTeam = team; const slots = [], L = HALF_W - 2.5 - ax, R = HALF_W - 2.5 + ax, n = Math.min(men.length, 14), wide = 9, nL = clamp(Math.round(wide * L / (L + R)), 1, 7), nR = clamp(wide - nL, 1, 7);
    for (const [s, k, room] of [[1, nL, L], [-1, nR, R]]) { const gap = clamp(room / k, 2.6, 7.4); for (let i = 1; i <= k; i++) slots.push({ dx: s * Math.min(room, i === 1 ? Math.max(3.4, gap * .82) : gap * i), back: 1.5 + i * .75, w: i === k ? 'wing' : i <= 1 ? 'any' : 'back' }); }
    slots.push({ dx: 1.6, back: 3.2, w: 'fwd' }, { dx: -1.6, back: 4, w: 'fwd' }, { dx: 0, back: 13, w: 'full' }); while (slots.length < n) slots.push({ dx: (slots.length % 2 ? 1 : -1) * (4 + slots.length * .5), back: 7 + slots.length * .3, w: 'fwd' });
    const left = new Set(men); // greedy: most demanding slots first
    const order = { wing: 0, full: 1, back: 2, any: 3, fwd: 4 }; slots.sort((a, z) => order[a.w] - order[z.w]);
    for (const s of slots) { let best = null, bc = 1e9; for (const p of left) { let q = Math.hypot(ax + s.dx - p.x, (az - d * s.back - p.z) * .7); const f = p.no <= 8;
        if (s.w === 'wing') q += p.no === 11 || p.no === 14 ? -9 : f ? 14 : 2; else if (s.w === 'back') q += f ? 7 : p.no === 15 ? 2 : -3; else if (s.w === 'fwd') q += f ? -4 : 9; else if (s.w === 'full') q += p.no === 15 ? -14 : f ? 12 : 4; else q += p.no === 10 || p.no === 12 ? -5 : 0;
        if (q < bc) { bc = q; best = p; } } if (!best) break; best.lane = s; left.delete(best); }
  }
  const kicked = b.mode === 'kick' || b.mode === 'loose';
  for (const p of men) { const s = p.lane; if (!s || (kicked && p === m.catcher)) continue; let x = clamp(ax + s.dx, -HALF_W + 1.8, HALF_W - 1.8), z = az - d * s.back;
    if (moving) { const v = c.vz * d; z += c.vz * .25; if (v > 6 && s.back < 9) x = lerp(x, p.x, .35); }
    z = clamp(z, -GOAL - 6, GOAL + 6); const far = Math.hypot(x - p.x, z - p.z); p.goal = { x, z, pace: moving ? clamp(.62 + far * .09, .55, 1) : clamp(.3 + far * .08, .3, .92), face: d > 0 ? 0 : Math.PI }; p.ready = false; }
}

// ------------------------------------------------------------------ defence
export function defenceShape(m, team, dt, input, edge) {
  const b = m.ball, d = m.dir(team), user = team === 0 && !m.auto, open = m.phase === 'open', c = b.held && b.held.team !== team ? b.held : b.mode === 'pass' && b.from !== team ? b.to : null;
  const tgt = c || b, falling = m.phase === 'tackled' && m.pt < GROUND, base = m.phase === 'ruck' || m.phase === 'base' || (m.phase === 'tackled' && !falling), off = base ? (m.spot ? m.spot.z : tgt.z) - d * ONSIDE : null; // offside line at the breakdown
  const men = m.side(team).filter(p => m.free(p) && !p.bind), rush = user ? m.diff.mates : m.auto ? .95 : m.diff.rush;
  // sweepers
  const fb = m.man(team, 15), deep = men.includes(fb) ? fb : men.filter(p => p.no >= 9)[0];
  const line = men.filter(p => p !== deep && p !== m.catcher).sort((p, q) => p.x - q.x), n = line.length, bx = clamp(tgt.x, -HALF_W, HALF_W);
  const span = clamp(n * 4.6, 20, 58), lo = clamp(bx - span * .5, -HALF_W + 2, HALF_W - 2 - span), sp = n > 1 ? span / (n - 1) : 0;
  const chasers = c && open ? [...men].sort((p, q) => cut(m, p, c) - cut(m, q, c)).slice(0, (c.z * -d) > 38 ? 3 : 2) : [];
  const gz = tgt.z - d * (base ? 1.4 : 5);
  line.forEach((p, i) => { const x = lo + sp * i, near = Math.abs(x - bx); let z = base ? off - (near < 3 ? .2 : .8) * d : gz + d * clamp(near * .06, 0, 1.6); z = clamp(z, -GOAL + (base ? .3 : -4), GOAL + 5);
    const far = Math.hypot(x - p.x, z - p.z); p.goal = { x: lerp(x, bx, open ? .12 : 0), z, pace: clamp(.4 + far * .1, .35, .95) * (open ? rush : 1) }; p.ready = far < 9; });
  if (deep) { const back = c && open ? clamp(17 - Math.max(0, Math.hypot(c.vx, c.vz) - 5) * 1.5, 9, 17) : 19; deep.goal = { x: clamp(bx * .72, -26, 26), z: clamp(tgt.z - d * back, -GOAL + 2, GOAL - 2), pace: .75 }; deep.ready = true; }
  const gained = !m.spot || !c || (c.z - m.spot.z) * -d > 1.5; // defenders hold their line until the runner reaches the gain line
  for (const p of chasers) { const q = pursue(p, c, rush), r = dist(p, c), beaten = (c.z - p.z) * -d > -.3 ? 0 : 1; p.goal = { x: q.x, z: q.z + (beaten ? -d * .6 : 0), pace: r < 2.2 ? 1 : c.immune.any > m.time ? .62 : gained ? rush : rush * (m.hands <= 1 ? READ : HOLD), exact: true }; p.ready = r < 7; }
  if (falling && c) { const taken = new Set(); for (const s of [1, -1]) { const q = m.receiver(c, s, true); if (!q) continue; // while the ball can still be moved on, somebody goes to each man it can go to
    const p = men.filter(p => !taken.has(p) && p !== deep).sort((a, z) => dist(a, q) - dist(z, q))[0]; if (p) { taken.add(p); const t = pursue(p, q, rush); p.goal = { x: t.x, z: t.z, pace: rush, exact: true }; } } }
  if (m.still) for (const p of men) p.goal = null; // tutorial: only the player moves them
  if (user && (m.phase === 'open' || m.phase === 'base')) { userDefence(m, c, tgt, input, edge, d); m.leapStep(d); }
}
const cut = (m, p, c) => pursue(p, c).t + dist(p, c) * .05 + (c.immune[p.id] > m.time ? 2 : 0) + (p.no === 15 ? .5 : 0);

function userDefence(m, c, tgt, input, edge, d) {
  if (m.ball.mode === 'kick' || m.ball.mode === 'loose') return;
  for (const [k, s] of [['passL', 1], ['passR', -1]]) if (edge(k) && m.control) { // pass buttons hop to the next defender on that side
    const q = m.side(0).filter(p => m.free(p) && !p.bind && p !== m.control && (p.x - m.control.x) * s > .5).sort((a, b) => dist(a, m.control) - dist(b, m.control))[0]; if (q) { m.control = q; m.pickUntil = m.time + 1.6; } }
  if (!m.control || m.control.team !== 0 || !m.free(m.control) || m.control.bind || m.time > (m.pickUntil || 0)) { const p = bestDefender(m, 0); if (p) m.control = p; }
  if (edge('act')) m.snatch(); const p = m.control; if (!p) return; const s = input.stick;
  if (s) { // joystick: go where it points, and home in on the carrier when it points at him
    const q = c && m.phase === 'open' ? pursue(p, c) : null, at = o => { const x = o.x - p.x, z = (o.z - p.z) * d, l = Math.hypot(x, z) || 1; return (x * s.x + z * s.z) / l; };
    p.goal = q && Math.max(at(q), at(c)) > .72 ? { x: q.x, z: q.z, pace: 1.05, exact: true } : { x: p.x + s.x * 6, z: p.z + s.z * 6 * d, pace: s.m };
    if (m.phase === 'base' && m.spot) p.goal.z = Math.min(p.goal.z * d, (m.spot.z - d * ONSIDE) * d) * d; return;
  }
  const lx = (input.left ? 1 : 0) - (input.right ? 1 : 0); if (!lx && !input.run) return;
  if (input.run && c && m.phase === 'open') { const q = pursue(p, c); p.goal = { x: q.x + lx * 2.2, z: q.z, pace: 1.05, exact: true }; } // Run = close him down
  else p.goal = { x: p.x + lx * 6, z: input.run ? p.z + d * 6 : p.goal ? p.goal.z : p.z, pace: 1 };
  if (m.phase === 'base' && m.spot) p.goal.z = Math.min(p.goal.z * d, (m.spot.z - d * ONSIDE) * d) * d;
}

// ------------------------------------------------------------------ AI on the ball
export function aiCarrier(m, c, dt) {
  const d = m.dir(c.team), foes = m.side(1 - c.team).filter(p => m.free(p) && !(c.immune[p.id] > m.time)), r = m.rng, lag = m.auto || c.team === 0 ? 0 : m.diff.tell;
  if (m.tell) { const t = m.tell; if (t.from !== c) m.tell = null; else if (m.time >= t.at) { m.tell = null; if (m.pass(c, t.s)) return; } else t.to = m.receiver(c, t.s); }
  if (c.think > m.time && c.thinkFor === c.gotAt) { return; }
  c.thinkFor = c.gotAt; c.think = m.time + .13; const held = m.time - c.gotAt, zone = c.z * d, quality = m.auto || c.team === 0 ? 1 : m.diff.pass;
  // clear the lines from deep
  if (!m.tell && zone < -26 && held > .35 && held < .9 && (c.no === 10 || c.no === 15 || c.no === 9) && m.phases <= 3 && r.chance(.34)) {
    const z = clamp(zone + legRange(c.info) * r.range(.74, 1), -20, 38) * d; m.punt(c, clamp(c.x + r.range(-22, 22), -31, 31), z, r.range(2.7, 3.4)); return; }
  // look for the best lane out of a fan of headings
  let best = 0, bs = -1e9; const over = zone > GOAL;
  for (let i = -4; i <= 4; i++) { const a = i * .3, vx = Math.sin(a), vz = Math.cos(a) * d; let s = Math.cos(a) * 3.2 - Math.abs(a - (c.aiA || 0)) * .5;
    for (const f of foes) { const dx = f.x - c.x, dz = f.z - c.z, along = dx * vx + dz * vz, off = Math.abs(dx * vz - dz * vx), R = Math.hypot(dx, dz); if (R > 13 || along < -1) continue; s -= clamp(3.4 - off, 0, 3.4) * clamp(1.5 - along / 11, .1, 1.5) * .95; }
    const ex = c.x + vx * 7; if (Math.abs(ex) > HALF_W - 1.5) s -= (Math.abs(ex) - HALF_W + 1.5) * 2.2; if (over) s -= Math.abs(c.x) > 6 ? Math.sign(c.x) * vx * -3 * -1 : 0;
    if (s > bs) { bs = s; best = a; } }
  const front = foes.reduce((a, f) => (f.z - c.z) * d > -.5 ? Math.min(a, dist(f, c)) : a, 99); c.aiA = best;
  // pass: planned (hands down the line) or under pressure
  const opts = [1, -1].map(s => { const q = m.receiver(c, s); if (!q) return null; const sp = m.nearestFoe(q); return { s, q, v: sp + Math.min(6, HALF_W - Math.abs(q.x)) * .15 + (q.no > 9 ? 1.2 : -1) }; }).filter(Boolean).sort((a, b) => b.v - a.v)[0];
  if (opts && held > .18 && !m.tell) { const crash = c.no <= 8 ? .10 : .02, wantPress = front < 3.7 + lag * 6 && front > 1.35 + lag * 3 && opts.v > 3 && r.chance((.16 + c.skill * .2) * quality * (1 - crash)), plan = held < 1 && front < 10 && opts.v > front * .7 + 1.6 && r.chance((c.no >= 10 ? .12 : .03) * quality);
    if ((wantPress || plan) && zone < 46) { if (lag) m.tell = { from: c, s: opts.s, to: opts.q, at: m.time + lag }; else if (m.pass(c, opts.s)) return; } }
  if (front < 2.6 && Math.abs(best) > .25 && r.chance(.16 * c.skill)) c.stepAt = m.time;
  const v = c.max * (held < .3 ? .85 : 1); c.steer = { x: Math.sin(best) * v, z: Math.cos(best) * d * v }; c.goal = null;
}

export function aiHalfback(m, h, out) {
  const go = s => { if (m.pass(h, s, 1.08) || m.pass(h, -s, 1.08)) { m.setPhase('open'); m.shapeAt = 0; } else { out(); h.gotAt = m.time; } };
  if (m.tell && m.tell.from === h) { const t = m.tell; if (m.time < t.at) { t.to = m.receiver(h, t.s); return; } m.tell = null; return go(t.s); }
  const d = m.dir(h.team), r = m.rng, zone = h.z * d, L = m.receiver(h, 1), R = m.receiver(h, -1), front = m.side(1 - h.team).filter(p => m.free(p) && Math.abs(p.x - h.x) < 3 && (p.z - h.z) * d > 0 && (p.z - h.z) * d < 6).length;
  if (zone < -20 && r.chance(.2)) { m.setPhase('open'); m.punt(h, clamp(h.x + r.range(-10, 10), -31, 31), clamp(zone + legRange(h.info) * r.range(.62, .84), -20, 40) * d, r.range(3, 3.6)); return; }
  if (front === 0 && r.chance(.4) || r.chance(.06)) { out(); h.gotAt = m.time; return; }
  const v = (q, s) => q ? (HALF_W + 0 - s * h.x) / 12 + m.nearestFoe(q) * .3 + (q.no >= 10 ? 1.5 : 0) + r() * 2.2 : -9; const s = v(L, 1) > v(R, -1) ? 1 : -1;
  if (m.auto || h.team === 0) go(s); else m.tell = { from: h, s, to: s > 0 ? L : R, at: m.time + m.diff.tell };
}

// ------------------------------------------------------------------ set pieces
// scrum: offsets for a pack facing +z, z = 0 is the front-row contact point
const PACK = { 1: [.95, -.55], 2: [0, -.5], 3: [-.95, -.55], 4: [.42, -1.5], 5: [-.42, -1.5], 6: [1.35, -1.65], 7: [-1.35, -1.65], 8: [0, -2.45] };
/** where a forward stands in the line, 0 = nearest to touch; the side without the throw has its two locks the other way round */
export const lineSlot = (no, own) => ({ 1: 0, 5: 1, 3: 2, 4: 3, 6: 4, 7: 5, 8: 6 })[own ? no : { 4: 5, 5: 4 }[no] || no];
export function setPieceShape(m, type, s, t) {
  if (type === 'scrum') {
    const open = s.x > 0 ? -1 : 1; // more room on this side
    for (const p of m.players) { const d = m.dir(p.team), own = p.team === t;
      if (p.no <= 8) { const [x, z] = PACK[p.no]; p.scrumSlot = { x: x * d, z: z * d }; m.place(p, s.x + x * d, s.z + (z - .55 * clamp(2 - m.pt, 0, 1)) * d); p.bind = true; continue; }
      if (p.no === 9) { m.place(p, own ? s.x + 1.5 * d : s.x + 1.7 * -d, own ? s.z - d * (m.pt > 3.2 ? 3.4 : .4) : s.z - d * 1.0); continue; }
      const k = { 10: [9, 6.5], 12: [16, 8.5], 13: [23, 9.5], 11: [-9, 9], 14: [31, 11], 15: [14, 17] }[p.no], room = open > 0 ? HALF_W - 2 - s.x : HALF_W - 2 + s.x, f = Math.min(1, room / 32);
      const flip = p.no === 11 && (open < 0) !== (d < 0) ? 1 : 1; m.place(p, clamp(s.x + open * k[0] * f * flip, -HALF_W + 2, HALF_W - 2), s.z - d * (own ? k[1] : p.no === 15 ? 20 : 7.2)); }
    return; }
  // lineout: two lines, a metre apart, 5-15 m in from touch
  const sg = Math.sign(s.x), inX = k => sg * (HALF_W - 5.2 - k * 1.55);
  for (const p of m.players) { const d = m.dir(p.team), own = p.team === t;
    if (p.no === 2) { m.place(p, own ? sg * (HALF_W + .5) : sg * (HALF_W - 2.6), s.z - (own ? 0 : d * 1.6), own ? (sg > 0 ? -Math.PI / 2 : Math.PI / 2) : undefined); continue; }
    if (p.no <= 8) { m.place(p, inX(lineSlot(p.no, own)), s.z - d * .52, sg > 0 ? Math.PI / 2 : -Math.PI / 2); continue; }
    if (p.no === 9) { m.place(p, inX(2), s.z - d * 2.6); continue; }
    const k = { 10: 21, 12: 29, 13: 37, 11: 8, 14: 55, 15: 34 }[p.no]; m.place(p, clamp(sg * (HALF_W - k), -HALF_W + 2, HALF_W - 2), s.z - d * (p.no === 15 ? 22 : own ? 10.2 + (p.no === 14 ? 2 : p.no === 13 ? 1.6 : 0) : p.no === 11 ? 6 : 10)); }
}
