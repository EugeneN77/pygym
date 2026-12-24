import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MotionDB, Mover } from '../src/render/motion.js';
import { Rig, NB, pose } from '../src/render/rig.js';
import { Body } from '../src/render/body.js';

const file = n => { const b = readFileSync(new URL('../assets/' + n, import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const db = new MotionDB(file('motion.bin')), D = 1 / 60;
const bin = file('players.bin'), head = new DataView(bin).getUint32(0, true), meta = JSON.parse(new TextDecoder().decode(new Uint8Array(bin, 4, head)));
const joints = () => { const s = meta.sections.joints; return new Float32Array(bin.slice(4 + head + s[1], 4 + head + s[1] + s[2] * 4)); };
const drive = (v, secs, opt = {}) => { const m = new Mover(db, .37), tags = []; let jumps = 0; for (let t = 0; t < secs; t += D) { m.update(D, { ...opt, ...v(t) }); jumps += m.jumped; tags.push(db.clips[db.clipOf[Math.floor(m.t)]].tag); } return { m, jumps, tag: tags.at(-1), speed: db.speed[Math.floor(m.t)] }; };

test('a player at full speed gets a recording of someone running', () => { const r = drive(() => ({ vx: 0, vz: 9 }), 2); assert.ok(r.speed > 3.5, 'recorded speed ' + r.speed); });
test('a player standing still is not walking on the spot', () => { const r = drive(() => ({ vx: 0, vz: 0 }), 3); assert.equal(r.tag, 'idle'); assert.ok(r.jumps < 6, r.jumps + ' cuts'); });
test('steady running holds one recording instead of flickering between many', () => { const r = drive(() => ({ vx: 0, vz: 7 }), 4); assert.ok(r.jumps < 14, r.jumps + ' cuts'); });
test('a defender on his toes takes up a ready stance', () => assert.equal(drive(() => ({ vx: 0, vz: 0 }), 2, { ready: true }).tag, 'ready'));
test('searches share a budget per frame', () => { db.budget = 2; const M = Array.from({ length: 8 }, (_, i) => new Mover(db, i / 8)); M.forEach(m => { m.wait = 0; m.update(D, { vx: 0, vz: 6 }); }); assert.ok(db.budget >= 0); assert.equal(M.filter(m => m.wait > 0).length, 2); db.budget = undefined; });

test('a falling body comes to rest on the grass, in one piece', () => {
  const rig = new Rig(joints()), P = pose({ tilt: 20, lean: 15, lLf: 50, lLk: 70, lRf: -10, lRk: 30, aLf: 40, aLe: 70, aRe: 80 }); rig.place(P, 0, 0, 0);
  const before = rig.p.map((v, i) => v - (i % 3 === 2 ? 6 * D : 0)), len = (p, a, b) => Math.hypot(p[a * 3] - p[b * 3], p[a * 3 + 1] - p[b * 3 + 1], p[a * 3 + 2] - p[b * 3 + 2]), shin = len(rig.p, 15, 16), thigh = len(rig.p, 14, 15);
  const b = new Body(rig); b.start(before, D); for (let f = 0; f < 150; f++) b.step(D, P, .3, null, []); b.pose(P);
  assert.ok(b.x.every(Number.isFinite)); assert.ok(b.x[1] < .45, 'hips at ' + b.x[1]); for (let i = 0; i < NB; i++) assert.ok(rig.p[i * 3 + 1] > -.06 && rig.p[i * 3 + 1] < 1.1, `joint ${i} at ${rig.p[i * 3 + 1]}`);
  assert.ok(Math.hypot(b.x[0] - b.o[0], b.x[1] - b.o[1], b.x[2] - b.o[2]) * 120 < .35, 'still sliding'); assert.ok(Math.abs(len(rig.p, 15, 16) - shin) < .01 && Math.abs(len(rig.p, 14, 15) - thigh) < .01);
});
