import { createSession, type Picture, type Session, type Snapshot } from '../../../src/game/session';
import { createMatch, digest, IDLE, STEP } from '../../../src/sim/match';
import type { Input, Match, MatchSetup, SimEvent } from '../../../src/sim/types';

const SETUP: MatchSetup = { seed: 5, nation: 'RSA', minutes: 2, difficulty: 'medium', userKicks: true, autoplay: false };
const steps = (s: Session): number => Math.round(s.match.state.time / STEP);
export { digest, steps };
export interface Shown { at: number; dt: number; x: number[]; ball: number; events: string[] }
/** A picture that only remembers what it was asked to show. */
export function blank(): Picture & { shown: Shown[]; gone: boolean } {
  const shown: Shown[] = [], picture = {
    shown, gone: false, dispose() { picture.gone = true; },
    frame(match: Match, before: Snapshot, blend: number, dt: number, events: readonly SimEvent[]) {
      const mix = (a: number, b: number): number => a + (b - a) * blend;
      shown.push({ at: match.state.time - STEP + blend * STEP, dt, x: match.state.players.map((p, i) => mix(before.x[i], p.x)), ball: mix(before.ball[2], match.state.ball.z), events: events.map(e => e.type) });
    },
  };
  return picture;
}
/** Kicks off after half a second, holds the stick up, and passes now and then. */
export const SCRIPT = (step: number): Input => ({ ...IDLE, y: step > 60 ? 1 : 0, main: step >= 30 && step < 60, left: step > 200 && step % 90 < 6, right: step > 200 && step % 130 < 6 });
export function session(script: (step: number) => Input = SCRIPT, picture: Picture = blank(), setup: Partial<MatchSetup> = {}): Session {
  let step = 0; return createSession({ setup: { ...SETUP, ...setup }, picture, input: () => script(step++) });
}
export function run(s: Session, seconds: number, hz = 60): void { for (let i = 0; i < Math.round(seconds * hz); i++) s.frame(1 / hz); }
export const stepsAfter = (seconds: number, hz: number): number => { const s = session(); run(s, seconds, hz); return steps(s); };
/** The match after 600 steps, however many pictures that took. */
export const digestAt = (hz: number, script: (step: number) => Input): string => { const s = session(script); while (steps(s) < 600) s.frame(1 / hz); while (steps(s) < 720) s.frame(1 / 60); return digest(s.match.state); };
export function pictures(hz: number, seconds = 6, setup: Partial<MatchSetup> = {}): Shown[] { const p = blank(), s = session(SCRIPT, p, setup); run(s, seconds, hz); return p.shown; }
/** By how much two pictures in a row differ in how far a runner gets, against their average, in all but 1% of cases: a tackle does stop people from one step to the next. */
export function unevenness(shown: Shown[]): number {
  const all: number[] = [];
  for (let i = 0; i < shown[0].x.length; i++) for (let k = 4; k < shown.length; k++) {
    const d = [3, 2, 1, 0].map(n => shown[k - n].x[i] - shown[k - n - 1].x[i]), mean = (d[0] + d[1] + d[2] + d[3]) / 4;
    if (Math.abs(mean) < 0.03) continue;
    all.push(Math.max(Math.abs(d[0] - d[1] - d[2] + d[3]) / 4 / Math.abs(mean), Math.abs(d[0] - d[1] + d[2] - d[3]) / 4 / Math.abs(mean)));
  }
  return all.sort((a, b) => a - b)[Math.floor(all.length * 0.99)];
}
/** Every event that the match told, and every one that a picture got, at so many pictures a second. */
export function told(hz: number): { match: string[]; picture: string[] } {
  const m = createMatch(SETUP), match: string[] = []; for (let i = 0; i < 900; i++) { m.step(SCRIPT(i)); for (const e of m.events) match.push(e.type); }
  const p = blank(), s = session(SCRIPT, p); while (steps(s) < 900) s.frame(1 / hz); return { match, picture: p.shown.flatMap(f => f.events) };
}
