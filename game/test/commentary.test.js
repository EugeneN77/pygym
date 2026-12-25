import test from 'node:test';
import assert from 'node:assert/strict';
import { Commentary } from '../src/ui/commentary.js';
import { LINES, HEAT, pieces, words, MAX_POINTS } from '../src/data/commentary.js';
import { TEAMS, teamById } from '../src/data/teams.js';
import { Match, STEP } from '../src/sim/match.js';

const dice = s => () => (s = (s * 16807 + 7) % 2147483647) / 2147483647;
/** stands in for the recordings: notes who says what and when, 60 ms a letter */
function fakeVoice() {
  const V = { now: 0, said: [], cut: 0, missing: new Set(), has: (who, c) => !V.missing.has(c), length: (who, clips) => clips.reduce((a, c) => a + .2 + c.length * .06, 0), say(who, clips, heat) { V.said.push({ who, clips, text: clips.join(' '), heat, at: V.now, end: V.now + V.length(who, clips) }); return V.length(who, clips); }, stop() { V.cut++; const l = V.said.at(-1); if (l) l.end = Math.min(l.end, V.now); } };
  return V;
}
const match = (o = {}) => new Match({ teams: [teamById(o.a || 'RSA'), teamById(o.b || 'NZL')], halfSeconds: o.half || 60, auto: true, seed: o.seed ?? 3, decider: !!o.decider });
/** a whole match with both commentators, half-time included */
function listen(o = {}) {
  const m = match(o), V = fakeVoice(), C = new Commentary(V, dice(o.seed ?? 3)); C.begin(m, o.fix);
  for (let i = 0; i < 60 * 60 * 20 && m.phase !== 'fulltime'; i++) { m.step(); V.now += STEP; C.hear(m); C.step(STEP, m); m.events.length = 0; if (m.phase === 'halftime' && m.pt > 1.4) m.secondHalf(); }
  for (let i = 0; i < 60 * 15; i++) { V.now += STEP; C.step(STEP, m); } return { m, V, C };
}

test('the script: every slot stands at the start or the end of a sentence', () => {
  for (const who of ['en', 'sa']) for (const [k, L] of Object.entries(LINES[who])) for (const l of L) { assert.match(l.replace(/\{[ptn]\}/g, 'X'), /^[\w ,.!?'-]+$/, l); if (k !== 'score') assert.ok((l.match(/\{/g) || []).length <= 1, l); assert.ok(pieces(l).length); }
  for (const who of ['en', 'sa']) for (const k of Object.keys(HEAT[who])) assert.ok(LINES[who][k], k);
  assert.deepEqual(pieces('Tackled by {p}.'), ['Tackled by', '{p}']); assert.equal(words(0), 'nil'); assert.equal(words(27), 'twenty-seven'); assert.equal(words(MAX_POINTS), 'seventy');
});

test('the teams are introduced before kick-off: ours by the Englishman, theirs by the South African', () => {
  const m = match(), V = fakeVoice(), C = new Commentary(V, dice(1)); C.begin(m, { night: true }); const D = C.intro(m); const cards = []; let t = 0, id;
  for (; t < D + .5; t += STEP) { V.now = t; C.step(STEP, m); const p = C.reading; if (p && p !== id) cards.push(id = p); }
  assert.match(V.said[0].text, /^Good evening/); const en = V.said.filter(s => s.who === 'en').map(s => s.text).join(' '), sa = V.said.filter(s => s.who === 'sa').map(s => s.text).join(' ');
  for (const p of m.teams[0].players) assert.ok(en.includes(p.last), p.last); for (const p of m.teams[1].players) assert.ok(sa.includes(p.last), p.last); assert.ok(en.includes(m.teams[0].players.find(p => p.captain).last + (en.includes('led out') ? '' : '?')));
  assert.deepEqual(cards.map(p => p.id), [...Array(30).keys()], 'the card shows the man whose name is read'); assert.ok(D > 20 && D < 75, D); assert.ok(V.said.at(-1).end <= D + .3);
});

test('skipping the introduction silences it', () => { const m = match(), V = fakeVoice(), C = new Commentary(V, dice(2)); C.begin(m); C.intro(m); for (let i = 0; i < 200; i++) { V.now += STEP; C.step(STEP, m); } C.quiet(); const n = V.said.length; assert.ok(V.cut); for (let i = 0; i < 300; i++) { V.now += STEP; C.step(STEP, m); } assert.equal(V.said.length, n); });

test('a whole match: never two voices at once, and always something true', () => {
  for (const seed of [3, 8, 21]) {
    const { m, V } = listen({ seed }); assert.ok(V.said.length > 40, V.said.length); assert.ok(V.said.some(s => s.who === 'en') && V.said.some(s => s.who === 'sa'));
    for (let i = 1; i < V.said.length; i++) assert.ok(V.said[i].at >= V.said[i - 1].end - 1e-6, `${V.said[i - 1].text} | ${V.said[i].text}`);
    const last = new Set(m.teams.flatMap(t => t.players.map(p => p.last))), fixed = new Set(['en', 'sa'].flatMap(w => Object.values(LINES[w]).flat().flatMap(pieces))), teams = new Set(m.teams.map(t => t.name)), num = new Set(Array.from({ length: MAX_POINTS + 1 }, (_, i) => words(i)));
    for (const s of V.said) for (const c of s.clips) assert.ok(fixed.has(c) || last.has(c) || teams.has(c) || num.has(c), c);
    const talk = V.said.reduce((a, s) => a + s.end - s.at, 0) / V.now; assert.ok(talk > .3 && talk < .85, `talks ${(talk * 100).toFixed(0)}% of the time`);
  }
});

test('a try is called at once, over anything else, and the scorer is named', () => {
  const m = match(), V = fakeVoice(), C = new Commentary(V, dice(2)); C.begin(m); m.setPhase('open', 99); const p = m.man(0, 14); C.add('sa', 'idle', {}, 0); V.now = 1; C.step(STEP, m); assert.equal(V.said.length, 1);
  V.now += .3; p.x = 30; m.scoreTry(p); C.hear(m); m.events.length = 0; C.step(STEP, m); assert.equal(V.cut, 1); assert.ok(LINES.en.try.includes(V.said[1].text), V.said[1].text);
  for (let i = 0; i < 60 * 9; i++) { V.now += STEP; C.step(STEP, m); } const after = V.said.slice(1).map(s => s.text).join(' | '); assert.ok(after.includes(p.info.last), after); assert.ok(V.said.slice(2).some(s => s.who === 'sa'), after);
});

test('score line, winner, final', () => {
  const { m, V } = listen({ seed: 8, decider: true, fix: { decider: true, final: true } }); const texts = V.said.map(s => s.text), w = m.score[0] > m.score[1] ? 0 : 1; const end = V.said.slice(-6).map(s => s.text).join(' | ');
  assert.ok(LINES.en.fulltime.some(l => texts.includes(l)), end); assert.ok(end.includes(m.teams[w].name), end); assert.ok(/trophy goes to/.test(end), end);
  if (m.score[0] + m.score[1]) assert.ok(texts.some(t => t.includes(m.teams[0].name) && t.includes(m.teams[1].name)));
});

test('lines rotate, and a missing recording is skipped', () => {
  const m = match(), V = fakeVoice(), C = new Commentary(V, dice(2)); C.begin(m); m.setPhase('open', 99); for (let i = 0; i < 4; i++) { C.add('en', 'hit', { p: m.man(0, 7) }, 2); for (let k = 0; k < 400; k++) { V.now += STEP; C.step(STEP, m); } } const h = V.said.map(s => s.clips[0]); assert.equal(new Set(h.slice(0, 2)).size, 2);
  V.missing = new Set(LINES.en.scrum.flatMap(pieces)); const n = V.said.length; C.add('en', 'scrum', { t: 0 }, 3); for (let k = 0; k < 60; k++) { V.now += STEP; C.step(STEP, m); } assert.equal(V.said.length, n);
});

test('it only listens: the match is the same with and without commentary', () => {
  const run = on => { const m = match({ seed: 5 }), C = new Commentary(fakeVoice(), dice(4)); C.begin(m); for (let i = 0; i < 60 * 70; i++) { m.step(); if (on) { C.hear(m); C.step(STEP, m); } m.events.length = 0; if (m.phase === 'halftime' && m.pt > 1.4) m.secondHalf(); } return JSON.stringify([m.score, m.players.map(p => [p.x, p.z])]); };
  assert.equal(run(true), run(false));
});

test('every player of all 24 nations and every score has a place in the recordings', async () => {
  const fs = await import('node:fs'); const f = new URL('../assets/voice/index.json', import.meta.url); if (!fs.existsSync(f)) return; const I = JSON.parse(fs.readFileSync(f)), miss = [];
  for (const who of ['en', 'sa']) for (const c of new Set(Object.values(LINES[who]).flat().flatMap(pieces))) if (c[0] !== '{' && !I[who]?.[c]) miss.push(who + ': ' + c);
  for (const t of TEAMS) for (const who of ['en', 'sa']) for (const c of [t.name, ...t.players.map(p => p.last)]) if (!I[t.id]?.[who + ' ' + c]) miss.push(`${t.id} ${who}: ${c}`);
  for (let i = 0; i <= MAX_POINTS; i++) if (!I.en[words(i)]) miss.push(words(i)); assert.deepEqual(miss, []);
});
