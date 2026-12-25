// The two commentators: listens to the match and decides who says what, and when. It never touches the match itself.
import { LINES, HEAT, pieces, words, MAX_POINTS } from '../data/commentary.js';
import { GOAL } from '../sim/field.js';

/** how urgent a call is, and how many seconds it is still worth saying. 3 and above cut off anything less urgent */
const CALL = {
  en: {
    name: [1, .4], carry: [1.1, .6], wide: [1.2, .8], gather: [1.4, .8], won: [1.2, .8], phases: [1, 1], late: [1.6, 9], loose: [2, .6], tackle: [1.3, .5], beaten: [2, .7], offload: [2, .8], zone: [1.8, 1.4], close: [1.9, 1.4], kick: [2, .6], hit: [2.2, .9],
    touch: [2, 1], lineout: [2, 3], scrum: [2, 3], restart: [1.6, 2], dropout: [2, 2], posts: [2, 4], extras: [2, 5], score: [2.4, 6], last: [2.4, 8], break: [3, .8], line: [3.1, 1], turnover: [3.2, 1.2], intercept: [3.4, 1.2], fifty: [3.2, 2], full: [3, 2], charged: [3.2, 1.2], steal: [3.1, 1.5],
    knock: [3, 1.5], penalty: [3, 2.5], good: [3, 1.5], miss: [3, 1.5], kickoff: [3, 2], second: [3, 2], extra: [3, 3], try: [4, 3], corner: [3.5, 5], under: [3.5, 5], tryfor: [3.5, 5], scorer: [3.4, 7], half: [4, 4], fulltime: [5, 5], win: [4.5, 14], draw: [4.5, 14], trophy: [4.4, 18],
  },
  sa: { try: [2.3, 8], hit: [1.5, 3], turnover: [1.5, 3], miss: [1.8, 3], good: [1.3, 2.5], knock: [1.7, 3], penalty: [1.7, 4], scrum: [1.5, 4], lineout: [1.5, 3], steal: [1.5, 3], break: [1.5, 1.2], offload: [1.5, 2], intercept: [1.7, 4], fifty: [1.8, 4], close: [1.2, 3], idle: [1, 1], tight: [1.6, 12], ahead: [1.6, 12], end: [2, 24], champions: [2, 28] },
};
/** how often the expert has something to say after the lead's call */
const REACT = { try: 1, hit: .55, turnover: .6, miss: 1, good: .4, knock: .65, penalty: .6, scrum: .5, lineout: .35, steal: .7, break: .3, offload: .35, intercept: .8, fifty: 1, close: .4 };
const CALM = new Set(['open', 'base', 'tackled', 'ruck']), GAP = .1;

export class Commentary {
  /** voice: has(who, clip), length(who, clips), say(who, clips, heat) -> seconds, stop() */
  constructor(voice, rnd = Math.random) { this.voice = voice; this.rnd = rnd; this.used = new Map(); this.n = 0; this.on = true; this.reset(); }
  reset() { this.t = 0; this.queue = []; this.cur = null; this.plan = null; this.last = {}; this.spoke = -1; this.phase = null; this.mode = null; this.seen = {}; this.run = null; }
  /** fix: { night, cup (which tournament), opener, knockout, final } */
  begin(m, fix = {}) { this.quiet(); this.reset(); this.fix = fix; this.teams = m.teams; }
  quiet() { if (this.cur || this.plan) this.voice.stop(); this.queue.length = 0; this.cur = this.plan = null; }
  setOn(v) { this.on = v; if (!v) this.quiet(); }
  get talking() { return !!this.cur; }

  // ------------------------------------------------------------ choosing words
  fill(line, par) {
    const out = []; let t = 0, n = 0; for (const c of pieces(line)) {
      if (c === '{p}') { if (!par.p) return null; out.push(par.p.info?.last || par.p.last); } else if (c === '{t}') { const k = Array.isArray(par.t) ? par.t[t++] : par.t; if (k == null) return null; out.push(this.teams[k].name); } else if (c === '{n}') { const k = par.n?.[n++]; if (k == null || k > MAX_POINTS) return null; out.push(words(k)); } else out.push(c);
    } return out;
  }
  /** the wording heard least recently, among those that fit and were recorded */
  pick(who, key, par) {
    let best = null, bu = 1e9; for (const l of LINES[who][key] || []) { const clips = this.fill(l, par); if (!clips || !clips.every(c => this.voice.has(who, c))) continue; const u = (this.used.get(who + l) || 0) + this.rnd() * .5; if (u < bu) { bu = u; best = { l, clips }; } }
    return best;
  }
  /** something worth saying. wait = seconds before it may be said */
  add(who, key, par = {}, pri = CALL[who][key][0], ttl = CALL[who][key][1], wait = 0) { if (!this.on) return; const q = this.queue, i = q.findIndex(e => e.who === who && e.key === key); if (i >= 0) q.splice(i, 1); q.push({ who, key, par, pri, from: this.t + wait, till: this.t + wait + ttl }); }
  /** the lead calls it and, often enough, the expert adds his view */
  call(key, par = {}, { every = 0, chance = 1, react = true } = {}) {
    if (this.t - (this.last[key] ?? -99) < every || this.rnd() > chance) return false; this.last[key] = this.t; this.add('en', key, par); if (react && REACT[key] && this.rnd() < REACT[key] && this.t - (this.last.sa ?? -99) > (REACT[key] === 1 ? 0 : 7)) this.queue.at(-1) && (this.queue.at(-1).then = true); return true;
  }

  // ------------------------------------------------------------ before kick-off
  /** plans the introduction; returns how long it takes, 0 if there is nothing to say */
  intro(m) {
    if (!this.on) return 0; const F = this.fix, P = []; let t = .6; const say = (who, key, par, o = {}) => { const c = this.pick(who, key, par || {}); if (!c) return; this.used.set(who + c.l, ++this.n); const d = this.voice.length(who, c.clips); P.push({ at: t, end: t + d, who, clips: c.clips, heat: HEAT[who][key] || 0, ...o }); t += d + (o.gap ?? .3); };
    const xv = (who, k) => m.teams[k].players.forEach((info, i) => { const c = [info.last]; if (!this.voice.has(who, c[0])) return; const d = this.voice.length(who, c), p = m.players[k * 15 + i]; P.push({ at: t, end: t + d, who, clips: c, heat: 0, p, team: k, i }); t += d + (i === 7 ? .4 : .18); });
    const cap = k => m.players[k * 15 + Math.max(0, m.teams[k].players.findIndex(p => p.captain))];
    say('en', F.night ? 'night' : 'day', {}, { team: 0 }); if (F.cup) say('en', F.cup, {}, { team: 0 }); if (F.final || F.knockout || F.opener) say('en', F.final ? 'final' : F.knockout ? 'knockout' : 'opener', {}, { team: 0 });
    say('en', 'lineup', { t: 0 }, { team: 0, gap: .35 }); xv('en', 0); t += .2; say('en', 'captain', { p: cap(0) }, { team: 0, star: cap(0), gap: .45 });
    say('sa', 'hello', {}, { team: 1 }); say('sa', 'lineup', { t: 1 }, { team: 1, gap: .35 }); xv('sa', 1); t += .2; const star = m.players.slice(15).filter(p => !p.info.captain).sort((a, b) => (b.info.star ? 1 : 0) - (a.info.star ? 1 : 0) || b.info.pace - a.info.pace)[0]; if (this.rnd() < .5) say('sa', 'captain', { p: cap(1) }, { team: 1, star: cap(1) }); else say('sa', 'watch', { p: star }, { team: 1, star });
    if (!P.length) return 0; this.plan = { t: 0, i: 0, list: P }; return t + .2;
  }
  /** what the camera should show during the introduction: which team, and how far along the line (0 = number 1) */
  get shot() {
    const L = this.plan; if (!L) return null; const P = L.list, i = Math.max(0, P.findLastIndex(e => L.t >= e.at - .15)), e = P[i];
    if (e.p) { const nx = P[i + 1]; return { team: e.team, k: e.i - .5 + Math.min(1, Math.max(0, L.t - e.at + .15) / ((nx ? nx.at : e.end) - e.at)), p: e.p }; }
    if (e.star) return { team: e.team, k: e.star.no - 1, p: null, star: e.star };
    let a = i, b = i; while (a > 0 && !P[a - 1].p && !P[a - 1].star && P[a - 1].team === e.team) a--; while (b < P.length - 1 && !P[b + 1].p) b++; const u = Math.min(1, Math.max(0, (L.t - P[a].at) / (P[b].end - P[a].at))), s = u * u * (3 - 2 * u); return { team: e.team, k: 14.3 - 14.8 * s, p: null }; // along the line from 15 to 1 while he welcomes everybody
  }
  /** the man whose name is being read */
  get reading() { return this.shot?.p || null; }

  // ------------------------------------------------------------ the match
  /** once after every simulation step, before the events are cleared */
  hear(m) {
    if (!this.on) return; const b = m.ball, was = this.phase;
    for (const e of m.events) switch (e.type) {
      case 'kick': if (was === 'kickoff' || was === 'dropout') { const first = !this.seen[m.half]; this.seen[m.half] = 1; if (was === 'dropout') break; if (first) this.call(m.half === 1 ? 'kickoff' : m.half === 2 ? 'second' : 'extra'); else this.call('restart', {}, { chance: .8 }); } else if (b.kick?.p) this.call('kick', { p: b.kick.p }, { chance: .85 }); break;
      case 'catch': { const p = b.held; if (!p || m.phase !== 'open') break; if (this.mode === 'pass' && !b.offload) { if (m.hands === 3 && this.call('wide', {}, { every: 14, chance: .6 })) break; this.call('name', { p }, { chance: .8 }); } else if (this.mode === 'kick') this.call('gather', { p }, { chance: .75 }); break; }
      case 'offload': this.call('offload', {}, { every: 3, chance: .85 }); break;
      case 'missed': this.call('beaten', { p: e.p }, { every: 6, chance: .75 }); break;
      case 'tackle': { const { c, d } = m.tackle || {}; if (!d) break; if (e.v > 5.6 && d.str > .84 && this.call('hit', { p: d }, { every: 16, chance: .6 })) break; this.call('tackle', { p: d }, { every: 5, chance: .55 }); break; }
      case 'turnover': if (e.by) this.call('intercept', { p: e.by }); else if (was !== 'lineout') this.call('turnover', { t: e.team }); break;
      case 'steal': this.call('steal'); break; case 'charged': this.call('charged'); break; case 'fifty': this.call('fifty'); break; case 'onfull': this.call('full'); break; case 'knock': this.call('knock'); break;
      case 'goal': case 'miss': this.call(e.type === 'goal' ? 'good' : 'miss'); if (e.type === 'goal' || m.kick?.points === 2) this.add('en', 'score', { t: [0, 1], n: [...m.score] }, undefined, undefined, .4); break;
      case 'try': { const p = m.scorer, x = Math.abs(p.x); this.queue.length = 0; this.call('try', {}, { react: false }); this.add('en', x > 25 ? 'corner' : x < 7 ? 'under' : 'tryfor', { t: e.team }); this.add('en', 'scorer', { p }); this.add('sa', 'try', {}, undefined, undefined, 1); break; }
      case 'half': this.queue.length = 0; this.add('en', 'half'); this.add('en', 'score', { t: [0, 1], n: [...m.score] }, 3, 9, .3); this.verdict(m, 12); break;
      case 'full': { const w = m.score[0] - m.score[1], f = this.fix.final && w; this.queue.length = 0; this.add('en', 'fulltime'); this.add('en', 'score', { t: [0, 1], n: [...m.score] }, 4.8, 9, .3); this.add('en', w ? 'win' : 'draw', { t: w > 0 ? 0 : 1 }, undefined, undefined, .4); if (f) this.add('en', 'trophy', { t: w > 0 ? 0 : 1 }, undefined, undefined, .5); this.add('sa', f ? 'champions' : 'end', {}, undefined, undefined, .6); break; }
    }
    if (m.phase !== was) { this.enter(m, m.phase, was); this.phase = m.phase; } this.watch(m); this.mode = b.held ? 'held' : b.mode;
  }
  verdict(m, ttl) { const d = Math.abs(m.score[0] - m.score[1]); if (d <= 7) this.add('sa', 'tight', {}, undefined, ttl, 1); else if (d >= 19) this.add('sa', 'ahead', {}, undefined, ttl, 1); }
  enter(m, now, was) {
    switch (now) {
      case 'lineout': if (!this.queue.some(e => e.key === 'fifty' || e.key === 'full')) this.call('touch', {}, { chance: .7 }); this.call('lineout', { t: m.poss }); break;
      case 'scrum': this.call('scrum', { t: m.poss }); break;
      case 'touchkick': this.call('penalty', { t: m.poss }); break;
      case 'goalkick': if (m.kick.points === 3) { this.call('penalty', { t: m.kick.team }); this.add('en', 'posts', { p: m.kicker }, undefined, undefined, .4); } else this.add('en', 'extras', { p: m.kicker }, undefined, undefined, .3); break;
      case 'dropout': this.call('dropout'); break;
      case 'ruck': if (m.phases >= 4) this.call('phases', {}, { every: 16, chance: .6 }); break;
      case 'base': if (was === 'lineout') this.call('won', {}, { chance: .5 }); else if (m.half9) this.call('name', { p: m.half9 }, { chance: .3 }); break;
    }
  }
  /** runs, field position, the clock */
  watch(m) {
    const c = m.ball.held, S = this.seen; if (!CALM.has(m.phase)) { this.run = null; S.zone = S.close = 0; return; }
    const d = m.dir(m.poss ?? 0), z = m.ball.z * d; if (S.side !== m.poss) { S.side = m.poss; S.zone = S.close = 0; }
    if (c && z > GOAL - 7 && !S.close && m.phase !== 'open') { S.close = S.zone = 1; this.call('close', {}, { every: 14 }); } else if (z > GOAL - 21 && z < GOAL - 8 && !S.zone) { S.zone = 1; this.call('zone', {}, { every: 18, chance: .8 }); }
    if (m.half === 2 && m.minute >= 70 && !S.late) { S.late = 1; this.add('en', 'late'); this.verdict(m, 14); } if (m.half === 2 && m.clock >= m.halfSeconds && !S.last) { S.last = 1; this.add('en', 'last'); }
    if (m.phase !== 'open' || !c) { this.run = null; return; } if (this.run?.p !== c) this.run = { p: c, at: m.time }; const r = this.run, k = m.dir(c.team), v = Math.hypot(c.vx, c.vz); let ahead = 0, near = 99;
    for (const q of m.side(1 - c.team)) if (m.free(q)) { if ((q.z - c.z) * k > -.6) ahead++; near = Math.min(near, Math.hypot(q.x - c.x, q.z - c.z)); }
    const left = GOAL - c.z * k; if (v > 5.5 && !r.line && ahead === 0 && left < 26 && left > 5 && near > 2.5) { r.line = r.broke = 1; this.call('line', {}, { every: 5 }); } else if (v > 5.5 && !r.broke && ahead <= 2 && left > 14 && near > 1.8) { r.broke = 1; this.call('break', { p: c }, { every: 5 }); }
    else if (!r.carry && !r.broke && m.time - r.at > .7 && v > 3) { r.carry = 1; this.call('carry', { p: c }, { every: 4, chance: .7 }); }
  }

  // ------------------------------------------------------------ speaking
  /** once per picture; dt in real seconds */
  step(dt, m) {
    this.t += dt; const t = this.t; if (this.cur && t >= this.cur.end) { this.spoke = this.cur.end; this.cur = null; } if (!this.on) return;
    if (this.plan) { const L = this.plan; L.t += dt; const e = L.list[L.i]; if (e && L.t >= e.at && !this.cur) { L.i++; this.speak(e.who, e.clips, e.heat, 9); } else if (!e && !this.cur && L.t > L.list.at(-1).end + .2) this.plan = null; return; }
    if (!this.queue.length && !this.cur && t - this.spoke > 3.2 && m && CALM.has(m.phase) && t - (this.last.idle ?? -9) > 9) { this.last.idle = t; if (this.rnd() < .7) this.add('sa', 'idle'); else this.add('en', 'phases'); }
    this.queue = this.queue.filter(e => e.till > t); const q = this.queue.filter(e => e.from <= t).sort((a, b) => b.pri - a.pri || b.from - a.from)[0]; if (!q) return;
    if (this.cur) { if (q.pri < 3 || q.pri <= this.cur.pri + .15) return; this.voice.stop(); this.cur = null; } else if (t - this.spoke < GAP) return;
    this.queue.splice(this.queue.indexOf(q), 1); const c = this.pick(q.who, q.key, q.par); if (!c) return; this.used.set(q.who + c.l, ++this.n); if (q.who === 'sa') this.last.sa = t; if (q.then) this.add('sa', q.key, q.par); this.speak(q.who, c.clips, HEAT[q.who][q.key] || 0, q.pri);
  }
  speak(who, clips, heat, pri) { const d = this.voice.say(who, clips, heat); this.cur = { who, clips, pri, end: this.t + d }; }
}
