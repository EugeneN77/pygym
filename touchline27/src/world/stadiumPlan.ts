import type { StadiumConfig } from '../config/stadium';
import { clamp } from '../core/math';
import { createRng } from '../core/rng';
import { PITCH } from './pitchPlan';

/** One bank of seats. Distances are metres out from the inner edge of the stand. */
export interface Tier { rows: number; rise: number; start: number; base: number }
export type Side = 'west' | 'east' | 'north' | 'south';
/** A straight stand or a rounded corner. Every section follows the same rounded rectangle round the pitch. */
export interface Section {
  side: Side | 'corner';
  /** Quarter, 0 to 3, for a corner. */
  corner?: number;
  tiers: Tier[];
  roof: boolean;
}
export interface StadiumPlan {
  seed: number;
  /** Inner edge of the seating: half width, half length and corner radius. */
  inner: { x: number; z: number; radius: number };
  /** Metres of open space at each end of the straight stands when the corners are open. */
  cornerGap: number;
  cornersClosed: boolean;
  sections: Section[];
  roof: StadiumConfig['roof'];
  /** Highest point of the seating and roof. */
  top: number;
  towers: { x: number; z: number; height: number }[];
  tunnel: { side: 'west' | 'east'; width: number; height: number };
  screens: ('north' | 'south')[];
  seatColour: number;
  roofColour: number;
  /** Fictional sponsors, in the order they go round the pitch. */
  sponsors: string[];
  /** From the touchline to the nearest hard thing, the advertising boards. */
  minDistanceToTouchline: number;
  seats: number;
}

export const ROW_DEPTH = 0.8;
const SEAT_WIDTH = 0.5, AISLE_EVERY = 14, AISLE = 1.2, MIN_SEATS = 20000;
/** Room between the last row and the top of the roof, metres. */
export const ROOF_CLEARANCE = 5;
const SPONSORS = ['KAROO KOLA', 'NINE PEAKS BANK', 'BAOBAB MOBILE', 'LONG CLOUD COFFEE', 'RIDGEBACK TYRES', 'FERNLINE FERRIES', 'VELDFIRE TOOLS', 'MOANA MILK CO', 'TWO OCEANS AIR', 'SUGARBUSH FARMS'];
const SEAT_COLOURS = [0x1f3f86, 0x8b1e2d, 0x2b5d45, 0x4a4f5c, 0xb0691d, 0x23657a];

export function planStadium(seed: number, config: StadiumConfig): StadiumPlan {
  const rng = createRng(seed).fork('stadium');
  const sideTiers = rng.next() < 0.8 ? config.tiers : Math.max(1, config.tiers - 1), endTiers = rng.int(1, sideTiers);
  const cornersClosed = config.roof === 'ring' ? rng.next() < 0.8 : rng.next() < 0.45;
  const boards = rng.range(5, 5.6);
  const inner = { x: PITCH.halfWidth + boards + rng.range(2.2, 4), z: PITCH.halfLength + PITCH.inGoal + rng.range(6, 9), radius: rng.range(7, 13) };
  const spread = [rng.range(0.9, 1.1), rng.range(0.9, 1.1), rng.range(0.9, 1.1)];
  const towerScale = rng.range(0.85, 1.15), towerOut = rng.range(3, 7);
  const plan: StadiumPlan = {
    seed, inner, cornerGap: rng.range(2, 5), cornersClosed, sections: [], roof: config.roof, top: 0, towers: [],
    tunnel: { side: rng.pick(['west', 'east'] as const), width: 5, height: 3 },
    screens: rng.pick([['north'], ['south'], ['north', 'south']] as const).slice(),
    seatColour: rng.pick(SEAT_COLOURS), roofColour: rng.pick([0xd9dde0, 0x8d959c, 0x59636c]),
    sponsors: shuffled(SPONSORS, rng.fork('sponsors').next), minDistanceToTouchline: boards, seats: 0,
  };
  // Add rows until the smallest crowd limit fits.
  for (let rows = rng.int(12, 17); plan.seats < MIN_SEATS; rows++) {
    const tiers = (n: number) => {
      const out: Tier[] = [];
      let start = 0, base = 1.3;
      for (let t = 0; t < n; t++) {
        const tier = { rows: Math.max(6, Math.round(rows * spread[t] * (t === 1 ? 0.8 : 1))), rise: 0.36 + 0.1 * t, start, base };
        out.push(tier);
        start += tier.rows * ROW_DEPTH - 2.4; // the tier above hangs over the last rows
        base += tier.rows * tier.rise + 3.4;
      }
      return out;
    };
    const roofed = (side: Section['side']) => config.roof === 'ring' || (config.roof === 'sides' && (side === 'west' || side === 'east'));
    plan.sections = [
      ...(['west', 'east'] as const).map(side => ({ side, tiers: tiers(sideTiers), roof: roofed(side) })),
      ...(['north', 'south'] as const).map(side => ({ side, tiers: tiers(endTiers), roof: roofed(side) })),
      ...(cornersClosed ? [0, 1, 2, 3].map(corner => ({ side: 'corner' as const, corner, tiers: tiers(endTiers), roof: roofed('corner') })) : []),
    ];
    plan.seats = seatsOf(plan).length / 4;
  }
  plan.top = Math.max(...plan.sections.map(s => seatingTop(s) + (s.roof ? ROOF_CLEARANCE : 1.2)));
  const height = clamp(Math.max(config.towerHeight * towerScale, plan.top + 8), 25, 70);
  const depth = Math.max(...plan.sections.map(depthOf)) + towerOut;
  plan.towers = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => ({ x: x * (inner.x + depth), z: z * (inner.z + depth * 0.55), height }));
  return plan;
}

export const seatingTop = (s: Section) => { const t = s.tiers[s.tiers.length - 1]; return t.base + t.rows * t.rise; };
export const depthOf = (s: Section) => { const t = s.tiers[s.tiers.length - 1]; return t.start + t.rows * ROW_DEPTH; };

export interface Spot { x: number; z: number; /** Pointing away from the pitch. */ nx: number; nz: number }

/** Length of a section, `out` metres behind its front row. */
export function sectionLength(plan: StadiumPlan, s: Section, out: number): number {
  const { x, z, radius } = plan.inner;
  if (s.side === 'corner') return (Math.PI / 2) * (radius + out);
  return 2 * ((s.side === 'west' || s.side === 'east' ? z : x) - (plan.cornersClosed ? radius : plan.cornerGap));
}

/** Point `u` (0 to 1) of the way along a section, going the same way round the pitch for all of them, `out` metres behind its front row. */
export function sectionPoint(plan: StadiumPlan, s: Section, u: number, out: number): Spot {
  const { x, z, radius } = plan.inner, t = (u - 0.5) * sectionLength(plan, s, out);
  switch (s.side) {
    case 'west': return { x: -x - out, z: -t, nx: -1, nz: 0 };
    case 'east': return { x: x + out, z: t, nx: 1, nz: 0 };
    case 'north': return { x: t, z: -z - out, nx: 0, nz: -1 };
    case 'south': return { x: -t, z: z + out, nx: 0, nz: 1 };
    case 'corner': {
      const a = ((s.corner ?? 0) + u) * (Math.PI / 2), nx = Math.cos(a), nz = Math.sin(a);
      return { x: Math.sign(Math.cos(((s.corner ?? 0) + 0.5) * (Math.PI / 2))) * (x - radius) + nx * (radius + out),
        z: Math.sign(Math.sin(((s.corner ?? 0) + 0.5) * (Math.PI / 2))) * (z - radius) + nz * (radius + out), nx, nz };
    }
  }
}

/** Every seat as x, y (the step it stands on), z and the heading of someone sitting there. */
export function seatsOf(plan: StadiumPlan): Float32Array {
  const out: number[] = [];
  for (const s of plan.sections) for (const [level, t] of s.tiers.entries()) for (let r = 0; r < t.rows; r++) {
    const back = t.start + (r + 0.5) * ROW_DEPTH, y = t.base + r * t.rise, length = sectionLength(plan, s, back), n = Math.floor(length / SEAT_WIDTH);
    for (let i = 0; i < n; i++) {
      const along = (i + 0.5) / n * length;
      if ((along + 7) % AISLE_EVERY < AISLE) continue;
      if (level === 0 && s.side === plan.tunnel.side && Math.abs(along - length / 2) < plan.tunnel.width / 2 + 1 && y < plan.tunnel.height + 1.5) continue;
      const p = sectionPoint(plan, s, (i + 0.5) / n, back);
      out.push(p.x, y, p.z, Math.atan2(-p.nx, p.nz));
    }
  }
  return Float32Array.from(out);
}

/** Picks `count` different seats at random. */
export function chooseSeats(plan: StadiumPlan, count: number, seed: number): Float32Array {
  const all = seatsOf(plan), total = all.length / 4, n = Math.min(count, total), rng = createRng(seed).fork('crowd');
  const order = Uint32Array.from({ length: total }, (_, i) => i), out = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const j = i + Math.floor(rng.next() * (total - i));
    [order[i], order[j]] = [order[j], order[i]];
    out.set(all.subarray(order[i] * 4, order[i] * 4 + 4), i * 4);
  }
  return out;
}

function shuffled<T>(items: readonly T[], next: () => number): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}
