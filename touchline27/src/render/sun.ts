import { Vector3 } from 'three';
import { clamp } from '../core/math';
import { depthOf, ROOF_CLEARANCE, seatingTop, type StadiumPlan } from '../world/stadiumPlan';

/** Towards the sun. It stands behind the camera's left shoulder, turned so that the shade of the west stand reaches the middle of the pitch. */
export function sunDirection(plan: StadiumPlan, heightDeg: number): Vector3 {
  const west = plan.sections.find(s => s.side === 'west')!, depth = depthOf(west), up = heightDeg * Math.PI / 180;
  const edge = plan.inner.x + (west.roof ? depth * 0.12 : depth), top = seatingTop(west) + (west.roof ? ROOF_CLEARANCE + 1.6 : 1.2);
  const across = clamp(edge * Math.tan(up) / top, 0.3, 0.98);
  return new Vector3(-Math.cos(up) * across, Math.sin(up), Math.cos(up) * Math.sqrt(1 - across * across));
}
