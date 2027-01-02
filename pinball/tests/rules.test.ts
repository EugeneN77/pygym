import { beforeEach, describe, expect, it } from 'vitest';
import { MISSIONS, Rules } from '../src/rules';

let r: Rules;
const serves = () => r.fx.filter((f) => f.t === 'serve').length;
const mission = (i: number) => {
  r.handle({ t: 'target', i, bank: 'mission' }); r.handle({ t: 'roll', id: 'ramp' });
};
beforeEach(() => { r = new Rules(); r.newGame(); r.handle({ t: 'field' }); r.fx = []; });

describe('scoring', () => {
  it('saucers score more at higher levels', () => {
    r.handle({ t: 'bumper', i: 0 }); expect(r.score).toBe(500);
    for (const id of ['lane0', 'lane1', 'lane2'] as const) r.handle({ t: 'roll', id });
    const s = r.score; r.handle({ t: 'bumper', i: 0 }); expect(r.score - s).toBe(1000);
  });
  it('relay targets raise the multiplier', () => {
    for (const i of [3, 4, 5]) r.handle({ t: 'target', i, bank: 'relay' });
    const s = r.score; r.handle({ t: 'sling', i: 0 }); expect(r.score - s).toBe(500);
  });
  it('the fourth hyperspace gives an extra ball', () => {
    for (let i = 0; i < 4; i++) r.handle({ t: 'hole', id: 'hyper' });
    expect(r.extra).toBe(1);
  });
});

describe('missions', () => {
  it('target offers, ramp accepts, goal completes', () => {
    mission(0); expect(r.active).toBe(0);
    for (let i = 0; i < MISSIONS[0].need; i++) r.handle({ t: 'bumper', i: 1 });
    expect(r.active).toBe(-1); expect(r.ring).toBe(6);
  });
  it('the ramp does nothing without an offer', () => { r.handle({ t: 'roll', id: 'ramp' }); expect(r.active).toBe(-1); });
  it('running out of fuel loses the mission; the orbit refuels', () => {
    mission(0); r.tick(30); r.tick(12); expect(r.fuel).toBeLessThan(6);
    r.handle({ t: 'roll', id: 'orbit' }); expect(r.fuel).toBe(6);
    for (let i = 0; i < 6; i++) r.tick(12); expect(r.active).toBe(-1);
  });
  it('three missions give a promotion and multiball', () => {
    for (let n = 0; n < 3; n++) { mission(0); for (let i = 0; i < MISSIONS[0].need; i++) r.handle({ t: 'bumper', i: 1 }); }
    expect(r.rank).toBe(1); expect(r.live).toBe(3); expect(serves()).toBe(2);
  });
});

describe('losing balls', () => {
  it('saves an early drain once, then moves on', () => {
    r.handle({ t: 'drain', left: 0 }); expect(r.ball).toBe(1); expect(serves()).toBe(1);
    r.handle({ t: 'drain', left: 0 }); expect(r.ball).toBe(2);
  });
  it('ends after three balls', () => {
    for (let i = 0; i < 3; i++) { r.handle({ t: 'field' }); r.save = 0; r.handle({ t: 'drain', left: 0 }); }
    expect(r.playing).toBe(false);
  });
  it('losing one of several balls does not end the turn', () => { r.live = 3; r.save = 0; r.handle({ t: 'drain', left: 2 }); expect(r.ball).toBe(1); });
  it('too many nudges tilt: no score, no save', () => {
    for (let i = 0; i < 4; i++) r.nudge(); expect(r.tilted).toBe(true);
    r.handle({ t: 'bumper', i: 0 }); expect(r.score).toBe(0);
    r.handle({ t: 'drain', left: 0 }); expect(r.ball).toBe(2); expect(r.tilted).toBe(false);
  });
});
