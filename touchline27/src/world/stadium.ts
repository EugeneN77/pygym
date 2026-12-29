import * as THREE from 'three';
import { MOVING_SHADOWS, STILL_SHADOWS } from '../render/lighting';
import { MeshBuilder } from './meshBuilder';
import { PITCH, POSTS } from './pitchPlan';
import { depthOf, ROOF_CLEARANCE, ROW_DEPTH, seatingTop, sectionLength, sectionPoint, type Section, type StadiumPlan } from './stadiumPlan';

const CONCRETE = 0x8b8f92, STEP = 0x74787b, DARK = 0x23272a, STEEL = 0xb9bfc4, WALL = 0x565d63;
/** Metres of advertising board per sponsor, and their height. */
const BOARD = 8, BOARD_HEIGHT = 0.95;
/** Sheet of sponsor boards (2 across, 5 down) with the big screen underneath. */
const SHEET = { width: 2048, height: 1024, row: 128, rows: 5 };

/** How far from the camera a post is gone, and from where on it is whole, metres. */
export const POSTS_FADE = [9, 12] as const;
export interface Stadium {
  group: THREE.Group;
  /** Brightness of the boards and screens, of the floodlight lamps, and of the light that reaches the stands. */
  setLights(boards: number, lamps: number, stands: number): void;
  /** Puts the two sides on the big screen. */
  setSides(sides: readonly OnScreen[]): void;
  /** Middle of each bank of lamps. */
  lamps: THREE.Vector3[];
  dispose(): void;
}

/** Turns a plan into at most six meshes. */
export function buildStadium(plan: StadiumPlan): Stadium {
  const structure = new MeshBuilder(), seats = new MeshBuilder(), boards = new MeshBuilder(), lights = new MeshBuilder(), furniture = new MeshBuilder();
  for (const s of plan.sections) addSection(plan, s, structure, seats, boards);
  addBoards(plan, boards, structure);
  addScreens(plan, boards, structure);
  addTunnel(plan, structure);
  const lamps = plan.towers.map(t => addTower(t, structure, lights));
  addPosts(furniture);
  structure.quad([-900, -0.06, 900], [900, -0.06, 900], [900, -0.06, -900], [-900, -0.06, -900], 0x2c3329);

  const sheet = new THREE.CanvasTexture(drawSheet(plan.sponsors));
  sheet.colorSpace = THREE.SRGBColorSpace; sheet.anisotropy = 4;
  const seatRow = new THREE.CanvasTexture(drawSeat(plan.seatColour));
  seatRow.colorSpace = THREE.SRGBColorSpace; seatRow.wrapS = THREE.RepeatWrapping; seatRow.anisotropy = 4;
  const solid = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  const seatPaint = new THREE.MeshStandardMaterial({ map: seatRow, roughness: 0.6 });
  const glow = new THREE.MeshBasicMaterial({ map: sheet }), lamp = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4 });
  // The match camera passes the posts from above when a kick goes deep. One right before the lens gives way, bit by bit. The shot from behind the posts keeps further away.
  paint.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWhere;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWhere = position;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWhere;').replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      if (cameraPosition.y > 3.5 && smoothstep(${POSTS_FADE[0].toFixed(1)}, ${POSTS_FADE[1].toFixed(1)}, distance(vWhere.xz, cameraPosition.xz)) < fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) + 0.001) discard;`);
  };

  const group = new THREE.Group();
  const add = (b: MeshBuilder, m: THREE.Material, name: string, shadow: boolean) => {
    const mesh = new THREE.Mesh(b.build(), m);
    mesh.name = name; mesh.castShadow = shadow; mesh.receiveShadow = name !== 'lamps' && name !== 'boards'; mesh.matrixAutoUpdate = false;
    if (shadow) mesh.layers.enable(name === 'posts' ? MOVING_SHADOWS : STILL_SHADOWS);
    group.add(mesh);
  };
  add(structure, solid, 'structure', true); add(seats, seatPaint, 'seats', false);
  add(boards, glow, 'boards', false); add(lights, lamp, 'lamps', false); add(furniture, paint, 'posts', true);
  return {
    group, lamps,
    setLights(b, l, s) { glow.color.setScalar(b); lamp.color.setRGB(l, l * 0.98, l * 0.93); solid.color.setScalar(s); seatPaint.color.setScalar(s); },
    setSides(sides) { drawSheet(plan.sponsors, sides, sheet.image); sheet.needsUpdate = true; },
    dispose() {
      for (const m of group.children as THREE.Mesh[]) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); }
      sheet.dispose(); seatRow.dispose(); group.removeFromParent();
    },
  };
}

function addSection(plan: StadiumPlan, s: Section, out: MeshBuilder, seats: MeshBuilder, boards: MeshBuilder): void {
  const parts = s.side === 'corner' ? 9 : 1, depth = depthOf(s), top = seatingTop(s), roofTop = top + ROOF_CLEARANCE;
  const at = (u: number, d: number, y: number): [number, number, number] => { const p = sectionPoint(plan, s, u, d); return [p.x, y, p.z]; };
  /** A strip along the whole section between two profile points, facing the pitch or upwards. */
  const strip = (d0: number, y0: number, d1: number, y1: number, colour: number) => {
    for (let i = 0; i < parts; i++) out.quad(at(i / parts, d0, y0), at((i + 1) / parts, d0, y0), at((i + 1) / parts, d1, y1), at(i / parts, d1, y1), colour);
  };
  const under = (d0: number, y0: number, d1: number, y1: number, colour: number) => strip(d1, y1, d0, y0, colour);

  s.tiers.forEach((t, level) => {
    const low = level === 0 ? 0 : t.base - 1.5;
    strip(t.start, low, t.start, t.base + 0.9, level === 0 ? WALL : CONCRETE);
    strip(t.start, t.base + 0.9, t.start + 0.15, t.base + 0.9, STEEL);
    if (level > 0) under(t.start, low, t.start + t.rows * ROW_DEPTH, t.base + t.rows * t.rise - 1.5, DARK);
    for (let r = 0; r < t.rows; r++) {
      const d = t.start + r * ROW_DEPTH, y = t.base + r * t.rise;
      strip(d, y, d + ROW_DEPTH, y, STEP);
      strip(d + ROW_DEPTH, y, d + ROW_DEPTH, y + t.rise, CONCRETE);
      addSeats(plan, s, level, d + 0.42, y, seats);
      // Closing walls at both ends.
      for (const [u, flip] of [[0, false], [1, true]] as const) {
        const a = at(u, d, low), b = at(u, d + ROW_DEPTH, low), c = at(u, d + ROW_DEPTH, y), e = at(u, d, y);
        if (flip) out.quad(a, b, c, e, WALL); else out.quad(b, a, e, c, WALL);
      }
    }
    if (level > 0) {
      const length = sectionLength(plan, s, t.start), panels = Math.max(1, Math.round(length / (BOARD * 1.5)));
      for (let i = 0; i < panels * Math.max(1, Math.ceil(parts / panels)); i++) {
        const n = panels * Math.max(1, Math.ceil(parts / panels));
        boards.quad(at(i / n, t.start - 0.06, t.base - 1), at((i + 1) / n, t.start - 0.06, t.base - 1), at((i + 1) / n, t.start - 0.06, t.base + 0.35), at(i / n, t.start - 0.06, t.base + 0.35), undefined, sponsorCell(i));
      }
    }
  });

  strip(depth, top - 1, depth, s.roof ? roofTop : top + 1.2, WALL);
  under(depth + 0.4, s.roof ? roofTop : top + 1.2, depth + 0.4, 0, WALL); // outside
  if (!s.roof) { strip(depth, top + 1.2, depth + 0.4, top + 1.2, STEEL); return; }

  const lip = depth * 0.12, rise = 1.6;
  strip(lip, roofTop + rise, depth + 0.6, roofTop + 0.3, plan.roofColour);
  under(lip, roofTop + rise - 0.6, depth + 0.6, roofTop - 0.3, 0x3a4044);
  strip(lip, roofTop + rise - 0.6, lip, roofTop + rise, STEEL);
  const ribs = Math.max(2, Math.round(sectionLength(plan, s, lip) / 9));
  for (let i = 0; i <= ribs; i++) {
    const u = 0.004 + (i / ribs) * 0.992;
    out.bar(at(u, lip + 0.3, roofTop + rise - 0.85), at(u, depth, roofTop - 0.55), 0.35, STEEL);
    out.bar(at(u, depth - 0.2, top - 1), at(u, depth - 0.2, roofTop - 0.5), 0.4, STEEL);
    out.bar(at(u, depth - 0.2, roofTop - 3.2), at(u, depth * 0.55, roofTop - 0.2), 0.2, STEEL);
  }
  for (const [u, flip] of [[0, false], [1, true]] as const) {
    const a = at(u, lip, roofTop + rise - 0.6), b = at(u, depth + 0.6, roofTop - 0.3), c = at(u, depth + 0.6, roofTop + 0.3), e = at(u, lip, roofTop + rise);
    if (flip) out.quad(a, b, c, e, STEEL); else out.quad(b, a, e, c, STEEL);
  }
}

/** Seat backs, broken by the same aisles as the seats themselves. */
function addSeats(plan: StadiumPlan, s: Section, level: number, d: number, y: number, seats: MeshBuilder): void {
  const length = sectionLength(plan, s, d), curved = s.side === 'corner';
  const at = (a: number, h: number): [number, number, number] => { const p = sectionPoint(plan, s, a / length, d); return [p.x, h, p.z]; };
  const breaks = level === 0 && s.side === plan.tunnel.side && y < plan.tunnel.height + 1.5;
  for (let from = -7 + 1.2; from < length; from += 14) {
    const start = Math.max(0, from), end = Math.min(length, from + 12.8);
    if (end - start < 0.5) continue;
    const spans: [number, number][] = breaks
      ? ([[start, Math.min(end, length / 2 - 3.5)], [Math.max(start, length / 2 + 3.5), end]] as [number, number][]).filter(([a, b]) => b - a > 0.5) : [[start, end]];
    for (const [a, b] of spans) {
      const cuts = curved ? Math.ceil((b - a) / 3) : 1;
      for (let i = 0; i < cuts; i++) {
        const p = a + ((b - a) * i) / cuts, q = a + ((b - a) * (i + 1)) / cuts;
        seats.quad(at(p, y + 0.12), at(q, y + 0.12), at(q, y + 0.62), at(p, y + 0.62), undefined, [p * 2, 0, q * 2, 1]);
      }
    }
  }
}

function sponsorCell(i: number): [number, number, number, number] {
  const n = i % (SHEET.rows * 2), u = (n % 2) / 2, v = 1 - (Math.floor(n / 2) * SHEET.row) / SHEET.height;
  return [u + 0.001, v - SHEET.row / SHEET.height + 0.002, u + 0.499, v - 0.002];
}

/** Advertising boards round the pitch, with a gap for the dugouts and tunnel. */
function addBoards(plan: StadiumPlan, boards: MeshBuilder, out: MeshBuilder): void {
  const x = PITCH.halfWidth + plan.minDistanceToTouchline, z = PITCH.halfLength + PITCH.inGoal + 3.4;
  let next = 0;
  const run = (ax: number, az: number, bx: number, bz: number, gap: boolean) => {
    const length = Math.hypot(bx - ax, bz - az), n = Math.round(length / BOARD), dx = (bx - ax) / length, dz = (bz - az) / length;
    for (let i = 0; i < n; i++) {
      const p = (i / n) * length, q = ((i + 1) / n) * length;
      if (gap && Math.abs((p + q) / 2 - length / 2) < 17) continue;
      const a = [ax + dx * p, az + dz * p], b = [ax + dx * q, az + dz * q], lean = 0.12, ox = -dz * lean, oz = dx * lean;
      const face: [number, number, number][] = [[a[0], 0.05, a[1]], [b[0], 0.05, b[1]], [b[0] - ox, BOARD_HEIGHT, b[1] - oz], [a[0] - ox, BOARD_HEIGHT, a[1] - oz]];
      boards.quad(face[0], face[1], face[2], face[3], undefined, sponsorCell(next++));
      const back = (v: [number, number, number]): [number, number, number] => [v[0] - ox * 1.6, v[1], v[2] - oz * 1.6];
      out.quad(back(face[1]), back(face[0]), back(face[3]), back(face[2]), DARK);
      out.quad(face[3], face[2], back(face[2]), back(face[3]), DARK);
    }
  };
  // Seen from the pitch, each run goes left to right.
  run(-x, z, -x, -z, plan.tunnel.side === 'west');
  run(-x, -z, x, -z, false);
  run(x, -z, x, z, plan.tunnel.side === 'east');
  run(x, z, -x, z, false);
}

function addScreens(plan: StadiumPlan, boards: MeshBuilder, out: MeshBuilder): void {
  for (const side of plan.screens) {
    const s = plan.sections.find(q => q.side === side)!, sign = side === 'north' ? -1 : 1, z = sign * (plan.inner.z + depthOf(s) * 0.8);
    const low = seatingTop(s) + (s.roof ? ROOF_CLEARANCE + 1.6 : 2.4), w = 8.2, h = 7.6;
    const face = (dx: number, y: number, dz: number): [number, number, number] => [-sign * dx, y, z - sign * dz];
    boards.quad(face(-w + 0.2, low + 0.2, 0.42), face(w - 0.2, low + 0.2, 0.42), face(w - 0.2, low + h - 0.2, 0.42), face(-w + 0.2, low + h - 0.2, 0.42), undefined, [0.001, 0.002, 0.399, 0.373]);
    out.box(new THREE.Matrix4().makeTranslation(0, low + h / 2, z), [w * 2, h, 0.8], DARK);
    for (const x of [-w * 0.7, w * 0.7]) out.bar([x, low - 7, z + sign * 0.8], [x, low + h * 0.6, z + sign * 0.8], 0.45, STEEL);
  }
}

/** Players' tunnel and the two dugouts beside it. */
function addTunnel(plan: StadiumPlan, out: MeshBuilder): void {
  const sign = plan.tunnel.side === 'west' ? -1 : 1, x = sign * (plan.inner.x - 0.08), { width: w, height: h } = plan.tunnel;
  const face = (dz: number, y: number, dx = 0): [number, number, number] => [x - sign * dx, y, -sign * dz];
  out.quad(face(-w / 2, 0), face(w / 2, 0), face(w / 2, h), face(-w / 2, h), 0x050607);
  const box = (cx: number, cy: number, cz: number, size: [number, number, number], colour: number) => out.box(new THREE.Matrix4().makeTranslation(cx, cy, cz), size, colour);
  for (const s of [-1, 1]) box(x - sign * 0.6, h / 2, s * (w / 2 + 0.15), [1.4, h, 0.3], STEEL);
  box(x - sign * 0.6, h + 0.15, 0, [1.4, 0.3, w + 0.6], STEEL);
  for (const s of [-1, 1]) {
    const cx = sign * (PITCH.halfWidth + plan.minDistanceToTouchline + 0.5), cz = s * 10.5;
    box(cx + sign * 0.45, 1.05, cz, [0.12, 2.1, 9], plan.seatColour);
    box(cx - sign * 0.2, 2.12, cz, [1.5, 0.1, 9], 0xd9dde0);
    for (const e of [-1, 1]) box(cx - sign * 0.1, 1.05, cz + e * 4.5, [1.2, 2.1, 0.08], 0xaab4ba);
    box(cx + sign * 0.05, 0.45, cz, [0.5, 0.1, 8.6], DARK);
  }
}

/** A lattice mast with a bank of 28 lamps aimed at the pitch. Returns the middle of the bank. */
function addTower(t: { x: number; z: number; height: number }, out: MeshBuilder, lights: MeshBuilder): THREE.Vector3 {
  const { x, z, height } = t, wide = 1.7, slim = 0.7;
  const leg = (i: number, y: number): [number, number, number] => {
    const r = wide + (slim - wide) * (y / height);
    return [x + (i === 0 || i === 3 ? -r : r), y, z + (i < 2 ? -r : r)];
  };
  for (let i = 0; i < 4; i++) out.bar(leg(i, 0), leg(i, height), 0.28, STEEL);
  const bays = Math.round(height / 4.5);
  for (let b = 0; b < bays; b++) for (let i = 0; i < 4; i++) {
    const lo = (b / bays) * height, hi = ((b + 1) / bays) * height, j = (i + 1) % 4;
    out.bar(leg(i, lo), leg(j, hi), 0.12, STEEL); out.bar(leg(i, hi), leg(j, hi), 0.12, STEEL);
  }
  const head = new THREE.Vector3(x, height, z), aim = new THREE.Vector3(x * 0.15, 0, z * 0.25);
  const m = new THREE.Matrix4().lookAt(aim, head, new THREE.Vector3(0, 1, 0)); // local +z points at the pitch
  m.setPosition(head);
  out.box(m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, -0.2)), [8.4, 5, 0.25], 0x3b4145);
  const corner = (cx: number, cy: number, sx: number, sy: number): [number, number, number] => {
    const v = new THREE.Vector3(cx + sx * 0.42, cy + sy * 0.42, 0.06).applyMatrix4(m);
    return [v.x, v.y, v.z];
  };
  for (let r = 0; r < 4; r++) for (let c = 0; c < 7; c++) {
    const cx = (c - 3) * 1.14, cy = (r - 1.5) * 1.16;
    lights.quad(corner(cx, cy, -1, -1), corner(cx, cy, 1, -1), corner(cx, cy, 1, 1), corner(cx, cy, -1, 1));
  }
  return head;
}

/** Both sets of posts with padding, and the fourteen flags. */
function addPosts(out: MeshBuilder): void {
  const { halfLength, halfWidth, inGoal, twentyTwo } = PITCH;
  for (const z of [-halfLength, halfLength]) {
    for (const x of [-POSTS.gap / 2, POSTS.gap / 2]) {
      out.post(x, z, 0, POSTS.height, 0.055, 0xf4f4f2, 12);
      out.post(x, z, 0, 2, 0.24, 0x14532d, 12);
      out.quad([x - 0.17, 2, z + 0.17], [x + 0.17, 2, z + 0.17], [x + 0.17, 2, z - 0.17], [x - 0.17, 2, z - 0.17], 0x14532d);
    }
    out.bar([-POSTS.gap / 2, POSTS.crossbar, z], [POSTS.gap / 2, POSTS.crossbar, z], 0.1, 0xf4f4f2);
  }
  const flags: [number, number][] = [];
  for (const s of [-1, 1]) {
    for (const z of [halfLength, halfLength + inGoal]) flags.push([s * halfWidth, z], [s * halfWidth, -z]);
    for (const z of [0, twentyTwo, -twentyTwo]) flags.push([s * (halfWidth + 1), z]);
  }
  for (const [x, z] of flags) {
    out.post(x, z, 0, 1.5, 0.018, 0xf4f4f2, 6);
    out.both([x, 1.18, z], [x + 0.34, 1.21, z + 0.06], [x + 0.36, 1.45, z + 0.05], [x, 1.49, z], 0xe04e2f);
  }
}

function drawSeat(colour: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const pen = c.getContext('2d')!, shade = new THREE.Color(colour);
  pen.fillStyle = '#16191b'; pen.fillRect(0, 0, 64, 64);
  pen.fillStyle = `#${shade.getHexString()}`; pen.beginPath(); pen.roundRect(4, 2, 56, 46, 8); pen.fill();
  pen.fillStyle = 'rgba(255,255,255,0.18)'; pen.fillRect(8, 4, 48, 5);
  pen.fillStyle = 'rgba(0,0,0,0.3)'; pen.fillRect(6, 40, 52, 8);
  return c;
}

/** Who is on the big screen, and the colour that stands under their name. */
export interface OnScreen { code: string; colour: string }
/** Sponsor boards and the big screen, all in one picture. Barlow must be loaded first. */
function drawSheet(sponsors: string[], sides: readonly OnScreen[] = [], c = document.createElement('canvas')): HTMLCanvasElement {
  c.width = SHEET.width; c.height = SHEET.height;
  const pen = c.getContext('2d')!, w = SHEET.width / 2, h = SHEET.row;
  const schemes = [['#0b3d91', '#ffffff'], ['#f4f4f0', '#a3182c'], ['#0c5a3a', '#ffd85a'], ['#1b1b1f', '#ff8a2a'], ['#ffd23f', '#1c1c1c'],
    ['#7b1fa2', '#ffffff'], ['#d7263d', '#ffffff'], ['#0097a7', '#ffffff'], ['#f4f4f0', '#0b3d91'], ['#222831', '#8ee3c8']];
  pen.textBaseline = 'middle';
  sponsors.forEach((name, i) => {
    const x = (i % 2) * w, y = Math.floor(i / 2) * h, [back, ink] = schemes[i];
    pen.fillStyle = back; pen.fillRect(x, y, w, h);
    pen.fillStyle = ink; pen.font = '700 92px Barlow'; pen.textAlign = 'center';
    pen.fillText(name, x + w / 2 + 30, y + h / 2 + 5, w - 200);
    const mark = x + w / 2 + 30 - Math.min(pen.measureText(name).width, w - 200) / 2 - 62;
    pen.beginPath();
    if (i % 3 === 0) pen.arc(mark, y + h / 2, 30, 0, Math.PI * 2);
    else if (i % 3 === 1) { pen.moveTo(mark - 32, y + h / 2 + 28); pen.lineTo(mark, y + h / 2 - 32); pen.lineTo(mark + 32, y + h / 2 + 28); }
    else pen.roundRect(mark - 28, y + h / 2 - 28, 56, 56, 12);
    pen.fill();
  });
  // Big screen.
  const top = h * SHEET.rows, sw = SHEET.width * 0.4, sh = SHEET.height - top;
  const sky = pen.createLinearGradient(0, top, 0, top + sh);
  sky.addColorStop(0, '#0e2a4a'); sky.addColorStop(1, '#07111f');
  pen.fillStyle = sky; pen.fillRect(0, top, sw, sh);
  pen.textAlign = 'center'; pen.fillStyle = '#9fd0ff'; pen.font = '500 46px Barlow'; pen.fillText('TOUCHLINE RUGBY', sw / 2, top + 52);
  pen.fillStyle = '#ffffff'; pen.font = '700 150px Barlow';
  sides.forEach(({ code, colour }, i) => { const x = sw * (i ? 0.76 : 0.24); pen.fillStyle = '#ffffff'; pen.fillText(code, x, top + 190); pen.fillStyle = colour; pen.fillRect(x - 110, top + 270, 220, 14); });
  pen.fillStyle = '#ffffff';
  pen.font = '700 84px Barlow'; pen.fillText('0  –  0', sw / 2, top + 330);
  return c;
}
