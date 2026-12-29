import type { Clip } from './clips';

/** Which two loops to mix at a given speed, and how fast to play them. */
export interface Gait {
  /** Loop numbers, slower first. */
  a: number; b: number;
  /** Share of the faster loop. */
  mix: number;
  /** Metres covered per loop by the mixed animation. */
  stride: number;
  /** For the left and right foot: when it lands and how long it stays down, as shares of the loop. */
  lands: [number, number];
  stays: [number, number];
  /** Loops per second. */
  rate: number;
  /** How much further each step must reach for the feet to match the ground. */
  reach: number;
}

export const newGait = (): Gait => ({ a: 0, b: 1, mix: 0, stride: 1, lands: [0, 0.5], stays: [1, 1], rate: 0, reach: 1 });

/**
 * `loops` go from standing to the fastest, all in one direction. `legs` is this player's leg length over the length the clips were made for.
 * `rhythm` is above 1 for players who take quicker, shorter steps.
 */
export function gaitFor(loops: readonly Clip[], speed: number, legs: number, rhythm: number, out: Gait): Gait {
  const last = loops.length - 1, v = speed / legs;
  let b = 1;
  while (b < last && loops[b].speed < v) b++;
  const slow = loops[b - 1], fast = loops[b];
  let mix = Math.min(1, Math.max(0, (v - slow.speed) / (fast.speed - slow.speed)));
  // Slow walking shortens the step more gently than the speed, so feet still lift clear.
  if (b === 1) mix = Math.pow(mix, 0.6);
  const stride = slow.cycle + (fast.cycle - slow.cycle) * mix;
  // Beyond the fastest loop, share the extra speed between longer and quicker steps.
  const beyond = v > loops[last].speed ? Math.sqrt(v / loops[last].speed) : 1;
  out.a = b - 1; out.b = b; out.mix = mix;
  out.stride = stride * legs;
  for (let f = 0; f < 2; f++) {
    out.lands[f] = fast.feet[f].lands; // standing has no landing of its own, and all forward loops land alike
    out.stays[f] = slow.feet[f].stays + (fast.feet[f].stays - slow.feet[f].stays) * mix;
  }
  out.rate = stride > 0.01 ? v / stride * rhythm / beyond : 0;
  out.reach = beyond / rhythm;
  return out;
}
