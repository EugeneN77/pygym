/** What is painted on the turf for the player: a ring under them, one under whoever they must stop, where a kick comes down, and where one they are about to take would go. */
import * as THREE from 'three';
import { kickerAt, kickTimes, launchPoint } from '../core/kickPath';
import { aimOf } from '../sim/kicking';
import type { Match, MatchState } from '../sim/types';
import { COLOURS } from '../ui/theme';

interface Spot { readonly x: number; readonly z: number }
export interface Markers {
  /** `places` are where the players are drawn, a little behind where the rules have them. */
  update(match: Match, places?: readonly Spot[]): void;
  /** Drawn larger and thicker, to be seen from high above. */
  wide: boolean;
  /** Clears the turf. */
  hide(): void;
  /** What lies there now, for the checks. */
  readonly shown: readonly Mark[];
  dispose(): void;
}
export type Mark = 'you' | 'carrier' | 'ball' | 'landing' | 'closing' | 'guide' | 'aim';

const run = new Float64Array(2);
/** From where to where a kick would go if the user began it now, with the ball meeting the boot at the near end. */
export function guideOf(state: MatchState): { fromX: number; fromZ: number; toX: number; toZ: number } | null {
  const aim = aimOf(state); if (!aim) return null;
  const p = state.players[state.ball.holder], [side, , back] = launchPoint(aim.kind), s = Math.sin(aim.way), c = Math.cos(aim.way);
  kickerAt(aim.kind, kickTimes(aim.kind).contact, run);
  const right = run[0] + side, behind = run[1] + back, fromX = p.x + c * right - s * behind, fromZ = p.z + s * right + c * behind;
  return { fromX, fromZ, toX: fromX + s * aim.range, toZ: fromZ - c * aim.range };
}

/** Every mark is drawn twice by the same call: once on the turf, and faintly in front of whatever hides it. */
const MOST = 7, THROUGH = 0.12;
/** So much brighter than the turf that the colour comes through the grading as it was meant. */
const BRIGHT = 1.5;

export function createMarkers(scene: THREE.Scene): Markers {
  const g = new THREE.InstancedBufferGeometry(), attribute = (size: number) => new THREE.InstancedBufferAttribute(new Float32Array(MOST * 2 * size), size).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3)); g.setIndex([0, 2, 1, 0, 3, 2]);
  // Middle x and z, half length and half width in metres; the way it points, its kind (0 a ring, 1 dashes) and 1 for the faint copy; colour and strength.
  const place = attribute(4), way = attribute(4), paint = attribute(4); g.setAttribute('place', place); g.setAttribute('way', way); g.setAttribute('paint', paint);
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, uniforms: { uThick: { value: 1 } },
    vertexShader: /* glsl */`
      attribute vec4 place, way, paint;
      varying vec2 vAt;
      varying vec4 vPaint;
      varying float vKind, vFill;
      void main() {
        vAt = position.xz * place.zw; vPaint = paint; vKind = way.z; vFill = way.w > 0.5 || way.z > 1.05 ? 0.0 : 0.12;
        vec2 p = place.xy + way.xy * vAt.x + vec2(-way.y, way.x) * vAt.y;
        gl_Position = projectionMatrix * viewMatrix * vec4(p.x, 0.035, p.y, 1.0);
        if (way.w > 0.5) gl_Position.z = -0.999 * gl_Position.w;
      }`,
    fragmentShader: /* glsl */`
      varying vec2 vAt;
      varying vec4 vPaint;
      varying float vKind, vFill;
      uniform float uThick;
      float line(float d, float half_) { float soft = fwidth(d) * 0.75; return 1.0 - smoothstep(half_ - soft, half_ + soft, d); }
      void main() {
        float a;
        if (vKind < 10.0) {
          // The radius travels in the kind, so that the quad may be a little larger.
          float d = length(vAt) - vKind; a = line(abs(d), 0.045 * uThick) + vFill * step(d, 0.0);
        } else {
          float dash = abs(fract(vAt.x / 1.6) - 0.5) * 1.6; a = line(abs(vAt.y), 0.05 * uThick) * line(dash, 0.45);
        }
        if (a < 0.01) discard;
        gl_FragColor = vec4(vPaint.rgb, min(a, 1.0) * vPaint.a);
      }`,
  });
  const mesh = new THREE.Mesh(g, material); mesh.name = 'markers'; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.renderOrder = 60; scene.add(mesh);
  const colours: Record<Mark, THREE.Color> = Object.fromEntries(([['you', COLOURS.you], ['carrier', COLOURS.them], ['ball', COLOURS.ball], ['landing', COLOURS.chalk], ['closing', COLOURS.ball], ['guide', COLOURS.chalk], ['aim', COLOURS.ball]] as const).map(([m, c]) => [m, new THREE.Color(c).multiplyScalar(BRIGHT)])) as Record<Mark, THREE.Color>;
  const shown: Mark[] = []; let used = 0, thick = 1;

  const mark = (what: Mark, x: number, z: number, long: number, wide: number, dx: number, dz: number, kind: number, strength = 1): void => {
    shown.push(what); const c = colours[what];
    for (let copy = 0; copy < 2; copy++) {
      place.setXYZW(used, x, z, long, wide); way.setXYZW(used, dx, dz, kind, copy); paint.setXYZW(used, c.r, c.g, c.b, strength * (copy ? THROUGH : 1 - THROUGH / 2)); used++;
    }
  };
  const ring = (what: Mark, x: number, z: number, radius: number, strength = 1): void => mark(what, x, z, radius + 0.12 * thick, radius + 0.12 * thick, 1, 0, radius, strength);

  return {
    shown, wide: false,
    update({ state }, places = state.players) {
      used = 0; shown.length = 0; thick = material.uniforms.uThick.value = this.wide ? 2.2 : 1; const body = this.wide ? 1 : 0.62;
      const { phase, ball, landing, selected } = state, over = phase === 'fullTime' || phase === 'halfTime', near = phase === 'conversion' || phase === 'shot' || phase === 'try';
      if (!over && !near) {
        ring('you', places[selected].x, places[selected].z, body);
        if (ball.holder >= 0 && state.players[ball.holder].team === 1) ring('carrier', places[ball.holder].x, places[ball.holder].z, body);
        // From high above a ball on its own is a speck.
        if (this.wide && ball.holder < 0) ring('ball', ball.x, ball.z, 0.7);
      }
      if (landing) { ring('landing', landing.x, landing.z, 0.9); ring('closing', landing.x, landing.z, 0.9 + Math.min(4, landing.in * 1.6), 0.8); }
      const guide = guideOf(state);
      if (guide) {
        const dx = guide.toX - guide.fromX, dz = guide.toZ - guide.fromZ, far = Math.sqrt(dx * dx + dz * dz), ux = dx / far, uz = dz / far, half = Math.max(0, far - 2) / 2;
        mark('guide', guide.fromX + ux * (half + 1), guide.fromZ + uz * (half + 1), half, 0.1 * thick, ux, uz, 11, 0.8); ring('aim', guide.toX, guide.toZ, 0.9);
      }
      g.instanceCount = used; for (const a of [place, way, paint]) { a.clearUpdateRanges(); a.addUpdateRange(0, used * 4); a.needsUpdate = true; }
    },
    hide() { shown.length = 0; g.instanceCount = 0; },
    dispose() { g.dispose(); material.dispose(); mesh.removeFromParent(); },
  };
}
