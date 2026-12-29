import type { QualityName } from '../config/quality';
import type { Weather } from '../config/match';
import type { Fps } from '../config/phones';
import type { Reading } from '../render/cooling';

export interface CaseResult {
  /** Extra name, such as "Minute 3". Empty for the standard cases. */
  label: string;
  preset: QualityName;
  players: number;
  weather: Weather;
  medianFps: number;
  low1Fps: number;
  frames: number;
  /** Middle time per frame, milliseconds: moving players, drawing them, and the graphics chip if it can be timed. */
  animMs: number;
  drawMs: number;
  gpuMs: number | null;
  /** A match only: average time per frame for the rules and for bodies that fall, and for both together with the players in the slowest 1%. `animMs` is then the average for the players. */
  simMs?: number; physicsMs?: number; worstMs?: number;
  calls: number;
  triangles: number;
  width: number;
  height: number;
  textureMB: number;
  /** Smallest share of full width and height drawn. */
  scale: number;
  /** Pictures a second that were asked for, when that is less than the phone can do: the slowest pace of the case. */
  goal?: Fps;
  /** Times the case began again because the app went to the background. */
  restarts: number;
}

export interface DeviceInfo {
  gpu: string; browser: string; screen: string; refreshHz: number; loadMs: number;
  /** Things that are missing from the picture. Any one of them makes the numbers worthless. */
  faults: string[];
  /** Things worth knowing that leave the numbers alone. */
  notes: string[];
  /** How warm the phone was at the start and at the end, and Android's highest thermal status, if it says so. */
  heat?: { from: Reading; to: Reading; worst: number };
}

export const PRESET_NAMES: Record<QualityName, string> = { performance: 'Low', balanced: 'Medium', high: 'High', max: 'Max' };
export const WEATHER_NAMES: Record<Weather, string> = { clear: 'clear', overcast: 'overcast', floodlit: 'night', rain: 'rain' };
/** Most milliseconds per frame for the rules, the players and the falls of a match together. */
const BUSY = 5;
/** Frames per second each preset must reach: the middle frame, and the average of the slowest 1%. */
const TARGETS: Record<QualityName, [number, number] | null> = { performance: [30, 30], balanced: [60, 45], high: [60, 50], max: null };
/** The same where a pace was asked for. */
const PACED = (preset: QualityName, goal: Fps): [number, number] => (goal === 30 ? [30, 25] : preset === 'high' ? [60, 50] : [60, 45]);

export function median(values: readonly number[]): number {
  if (!values.length) return 0;
  const sorted = Float64Array.from(values).sort(), half = sorted.length >> 1;
  return sorted.length % 2 ? sorted[half] : (sorted[half - 1] + sorted[half]) / 2;
}

export function mean(values: readonly number[]): number { let sum = 0; for (const v of values) sum += v; return values.length ? sum / values.length : 0; }
/** The average of the slowest 1%. */
export function slowest(ms: readonly number[]): number {
  const worst = Float64Array.from(ms).sort().subarray(-Math.max(1, Math.ceil(ms.length / 100))); return mean([...worst]);
}

/** Middle frame rate, and the frame rate over the slowest 1% of frames. */
export function summarise(frameMs: readonly number[]): { medianFps: number; low1Fps: number } {
  if (!frameMs.length) return { medianFps: 0, low1Fps: 0 };
  return { medianFps: 1000 / median(frameMs), low1Fps: 1000 / slowest(frameMs) };
}

export type Verdict = 'PASS' | 'FAIL' | 'no target' | 'NOT VALID';
export function verdict(r: Pick<CaseResult, 'preset' | 'medianFps' | 'low1Fps' | 'goal'>, device: Pick<DeviceInfo, 'faults'>): Verdict {
  // A picture with parts missing is quicker to draw, so a good number would be a lie.
  if (device.faults.length) return 'NOT VALID';
  const target = r.goal ? PACED(r.preset, r.goal) : TARGETS[r.preset];
  if (!target) return 'no target';
  return Math.round(r.medianFps) >= target[0] && Math.round(r.low1Fps) >= target[1] ? 'PASS' : 'FAIL';
}

/** One line on the temperature with what is known of it. Numbers that were unknown come back from the store as null. */
function heatLine({ heat }: DeviceInfo): string[] {
  if (!heat) return [];
  const { from, to, worst } = heat, part = (name: string, a: number, b: number, digits: number, unit = '', more = ''): string[] => (Number.isFinite(a) && Number.isFinite(b) ? [`${name} ${a.toFixed(digits)}${unit}, then ${b.toFixed(digits)}${unit}${more}`] : []);
  const said = [...part('battery', from.battery, to.battery, 1, ' °C'), ...part('headroom', from.headroom, to.headroom, 2), ...part('status', from.status, to.status, 0, '', `, at most ${worst}`)];
  return said.length ? [`Heat: ${said.join(' · ')}`] : [];
}

/** Plain text that survives being pasted into a chat. */
export function formatReport(results: readonly CaseResult[], device: DeviceInfo): string {
  const lines = ['Touchline Rugby 27 phone test', `${device.gpu} · ${device.browser}`, `Screen ${device.screen}, ${device.refreshHz} Hz · loaded in ${(device.loadMs / 1000).toFixed(1)} s`, ...heatLine(device),
    ...device.faults.map(f => `PROBLEM: ${f}`), ...device.notes.map(n => `Note: ${n}`), ''];
  for (const r of results) {
    const name = r.label ? `${r.label} · ` : '';
    lines.push(
      `${name}${PRESET_NAMES[r.preset]} · ${r.players} players · ${WEATHER_NAMES[r.weather]}: ${Math.round(r.medianFps)} fps, slowest 1% ${Math.round(r.low1Fps)} fps, ${verdict(r, device)}`,
      `  ${r.simMs === undefined ? '' : `rules ${r.simMs.toFixed(1)} ms, `}players ${r.animMs.toFixed(1)} ms${r.simMs === undefined ? '' : `, falls ${r.physicsMs!.toFixed(1)} ms, all three ${r.worstMs!.toFixed(1)} ms in the slowest 1% (limit ${BUSY})`}, drawing ${r.drawMs.toFixed(1)} ms, ${r.gpuMs === null ? 'graphics chip time not available' : `graphics chip ${r.gpuMs.toFixed(1)} ms`}`,
      `  ${r.width} × ${r.height}${r.scale < 1 ? ` at ${Math.round(r.scale * 100)}%` : ''}, ${r.calls} draw calls, ${r.triangles.toLocaleString('en')} triangles, textures ${Math.round(r.textureMB)} MB${
        r.restarts ? `, restarted ${r.restarts} ${r.restarts === 1 ? 'time' : 'times'}` : ''}`,
    );
  }
  return lines.join('\n');
}
