import { defineConfig } from './define';

/** What the TMO can be asked: whether a tackle was high, whether a try was one, and whether somebody held on to the ball. */
export type Question = 'highTackle' | 'grounding' | 'holdingOn';
/** What is shown again: that, and every try. */
export type Subject = Question | 'try';

/** Reviews. Seconds, shares. */
export const tmo = defineConfig('tmo', {
  /** Share of tackles around the chest that the referee wants to see again, and of those that were high. */
  suspects: 0.62, high: 0.62,
  /** Only of carriers at this speed or more, m/s: around a ruck nobody can see what goes on. How long after they meet the arm is where it should not be, seconds. */
  moving: 1.5, meets: 0.26,
  /** Share of carriers brought down over the line whose try is in doubt, and of those in Sevens who had not got it down. In Fifteens the laws of the full game say how many are held up. */
  doubts: 0.6, heldUpSevens: 0.3,
  /** The picture of a try is from so long after they land, when the ball is down, and that of one that was held up from so long before, while it is not. */
  down: 0.25, up: 0.15,
  /** Share of penalties for holding on that are looked at again, and of those that do not stand. */
  checks: 0.3, overturned: 0.35,
  /** So much time lies between two reviews, or this share of a long match, and before the first. */
  apart: 75, share: 0.08, first: 12,
  /** From a tackle until the whistle for it. */
  whistle: 0.9,
  /** How long the referee calls for the pictures, and how long the decision is told. Between them is the replay. */
  call: 2.2, verdict: 2.6,
  /** A press of Skip counts from then on, for those whose thumb is still at work, and play goes on so soon after the decision. */
  settles: 0.7, after: 0.25,
  /** So much longer than after any other try they are glad about one that has been given. */
  joy: 1.3,
}, {
  suspects: [0, 1], high: [0, 1], moving: [0, 6], meets: [0, 0.35], doubts: [0, 1], heldUpSevens: [0, 1], down: [0, 0.4], up: [0, 0.4], checks: [0, 1], overturned: [0, 1], apart: [0, 600], share: [0, 0.5], first: [0, 120], whistle: [0.2, 3], call: [0.5, 5], verdict: [0.5, 6], settles: [0, 2], joy: [0, 5], after: [0, 3],
});

/** One look at what happened, in seconds from the moment that matters: from when to when, how fast compared with what it was, how long the last picture stands, and how long it takes to run back to the next look. */
export interface Look { readonly from: number; readonly to: number; readonly speed: number; readonly stands: number; readonly back: number }
const look = (from: number, to: number, speed: number, stands: number, back = 0): Look => Object.freeze({ from, to, speed, stands, back });
/** The whole of it first, and then closer and slower. */
export const SHOTS: Readonly<Record<Subject, readonly [Look, Look]>> = Object.freeze({
  highTackle: [look(-1.4, 0.7, 0.45, 0, 0.6), look(-0.5, 0, 0.2, 1.4)],
  grounding: [look(-1.6, 0.12, 0.45, 0, 0.6), look(-0.55, 0, 0.2, 1.4)],
  holdingOn: [look(-1.7, 0.2, 0.45, 0, 0.6), look(-0.5, 0, 0.2, 1.4)],
  // Here nobody has to decide anything: the run to the line, and then the ball going down.
  try: [look(-2.9, 0.35, 0.75, 0, 0.4), look(-0.8, 0.35, 0.33, 0.5)],
});
const runs = ({ from, to, speed }: Look): number => (to - from) / speed;
/** How far into a replay the moment `time` is shown for the first time, seconds. */
export const reaches = (what: Subject, time: number): number => { const [{ from, to, speed }] = SHOTS[what]; return (Math.min(to, Math.max(from, time)) - from) / speed; };
/** Seconds that the whole replay takes. */
export const lengthOf = (what: Subject): number => SHOTS[what].reduce((s, l) => s + runs(l) + l.stands + l.back, 0);
export interface Playback {
  /** Which look it is, and which moment it shows, in seconds from the one that matters. */
  shot: 0 | 1; time: number;
  /** The picture stands still. Otherwise how fast it runs, below nought while it runs back. */
  frozen: boolean; speed: number;
  /** How far along the whole of it that moment is, 0 to 1. */
  share: number;
}
/** What a replay shows `t` seconds after it began. */
export function playbackOf(what: Subject, t: number, out: Playback = { shot: 0, time: 0, frozen: false, speed: 0, share: 0 }): Playback {
  const [first, second] = SHOTS[what], ends = runs(first), again = ends + first.stands + first.back, back = (second.from - first.to) / first.back; t = Math.max(0, t);
  if (t < ends) { out.shot = 0; out.time = first.from + t * first.speed; out.speed = first.speed; }
  else if (t < again) { out.shot = 0; out.time = first.to + Math.max(0, t - ends - first.stands) * back; out.speed = back; }
  else { out.shot = 1; out.time = Math.min(second.to, second.from + (t - again) * second.speed); out.speed = out.time < second.to ? second.speed : 0; }
  out.frozen = out.speed === 0; out.share = (out.time - first.from) / (first.to - first.from); return out;
}
