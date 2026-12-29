/** What goes on in somebody who is down: they get their breath back and look about. */
import { smooth } from '../core/math';

/** The chest heaves, metres and breaths a second, and the head looks about, radians, every so many seconds and in how many. */
const BREATH = { rises: 0.014, pace: 0.75 }, GLANCE = { turn: 0.45, every: 0.8, takes: 0.4 };

/** How far the chest is up this many seconds after they went down, metres. */
export const heaves = (life: number): number => BREATH.rises * (0.5 - 0.5 * Math.cos(2 * Math.PI * BREATH.pace * life));
/** How far the head is turned to the left by then, radians. */
export function glances(agent: number, life: number): number {
  const n = Math.floor(life / GLANCE.every), from = glance(agent, n - 1);
  return GLANCE.turn * (from + (glance(agent, n) - from) * smooth((life - n * GLANCE.every) / GLANCE.takes));
}
/** Which way somebody looks at their n-th glance, −1 to 1. The first one is straight ahead, and they go to either side in turn. */
function glance(agent: number, n: number): number {
  if (n < 0) return 0;
  const x = Math.sin(agent * 12.9898 + n * 78.233) * 43758.5453;
  return ((agent + n) % 2 ? 1 : -1) * (0.4 + 0.6 * (x - Math.floor(x)));
}
