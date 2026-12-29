/** The picture behind the start screen. */
import type { Vector3 } from 'three';

export interface Shot { readonly eye: Vector3; readonly target: Vector3; readonly focus: Vector3; fov: number }
/** Metres from the player, height of the camera, how far the player stands to the right of the middle, also when there is something else to their right, and how far round them the camera goes, radians. */
const HOME = { far: 4.6, up: 1.3, looksAt: 1.12, right: 1.15, beside: 0.72, from: 0.5, drift: 0.2, every: 34 };

/** One of the user's players from the front, in the right half of the screen, with their own stand behind them. */
export function homeShot(out: Shot, time: number, x: number, z: number, beside = false): void {
  const a = HOME.from + Math.sin(time * 2 * Math.PI / HOME.every) * HOME.drift, sin = Math.sin(a), cos = Math.cos(a), right = beside ? HOME.beside : HOME.right;
  out.eye.set(x + sin * HOME.far, HOME.up, z - cos * HOME.far);
  // Right on the screen is −cos, −sin on the turf.
  out.target.set(x + cos * right, HOME.looksAt, z + sin * right); out.focus.set(x, 0, z); out.fov = 30;
}
