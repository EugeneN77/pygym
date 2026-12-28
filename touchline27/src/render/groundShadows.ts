import * as THREE from 'three';
import type { Animator } from '../anim/animator';
import { BONE } from '../anim/skeleton';
import { LIGHT, type Weather } from '../config/light';
import { hypot } from '../core/math';
import type { StadiumPlan } from '../world/stadiumPlan';

const FEET = [[BONE.footL, BONE.toeL], [BONE.footR, BONE.toeR]];
/** Marks per player: one under each boot, one under the body, one for each tower that has no shadow map. */
const EACH = 6;
/** Metres a player's shadow reaches for each metre they stand from the tower, per metre of tower. */
const TALL = 1.85;

/**
 * Soft dark marks on the turf that tie players to the ground.
 *
 * Contact patches hold in any light. At night three long faint shadows point away from the towers.
 * The fourth tower is the main light, which throws a real one.
 */
export class GroundShadows {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly place: THREE.InstancedBufferAttribute; // x, z, direction x, direction z
  private readonly shape: THREE.InstancedBufferAttribute; // length, width, darkness, 1 for a standing figure
  private readonly towers: { x: number; z: number; height: number }[];
  private readonly joint = new Float32Array(3);
  private readonly dark: { tower: number; contact: number };
  private used = 0;

  constructor(private readonly count: number, plan: StadiumPlan, weather: Weather) {
    const look = LIGHT[weather];
    this.dark = { tower: look.towerShadow, contact: look.contact };
    this.towers = look.towerShadow > 0 ? plan.towers.slice(1) : [];
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 0, 1, -1, 0, 1], 3));
    g.setIndex([0, 2, 1, 0, 3, 2]);
    this.place = new THREE.InstancedBufferAttribute(new Float32Array(count * EACH * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.shape = new THREE.InstancedBufferAttribute(new Float32Array(count * EACH * 4), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('place', this.place); g.setAttribute('shape', this.shape);
    const material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
      vertexShader: /* glsl */`
        attribute vec4 place, shape;
        varying vec2 vAt;
        varying vec4 vShape;
        void main() {
          vAt = position.xz; vShape = shape;
          vec2 along = place.zw, across = vec2(-along.y, along.x);
          vec2 p = place.xy + along * position.z * shape.x + across * position.x * shape.y;
          // Just above the soles, so that boots sink into the grass a little.
          gl_Position = projectionMatrix * viewMatrix * vec4(p.x, 0.022, p.y, 1.0);
        }`,
      fragmentShader: /* glsl */`
        varying vec2 vAt;
        varying vec4 vShape;
        void main() {
          float shade;
          if (vShape.w > 0.5) {
            // Legs, trunk, shoulders, head: softer the further it falls.
            float t = vAt.y, soft = 0.12 + 0.5 * t;
            float w = 0.42 + 0.2 * smoothstep(0.35, 0.75, t) - 0.42 * smoothstep(0.80, 0.90, t);
            shade = smoothstep(w + soft, w - soft, abs(vAt.x)) * (1.0 - 0.55 * t) * smoothstep(1.0, 0.86, t) * smoothstep(0.0, 0.04, t);
          } else {
            vec2 p = vec2(vAt.x, vAt.y * 2.0 - 1.0);
            shade = exp(-3.2 * dot(p, p)) - 0.04;
          }
          gl_FragColor = vec4(0.0, 0.0, 0.0, max(shade, 0.0) * vShape.z);
        }`,
    });
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.name = 'ground shadows'; this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; this.mesh.renderOrder = 20;
  }

  update(animator: Animator): void {
    const { joint } = this;
    this.used = 0;
    for (let i = 0, n = Math.min(this.count, animator.count); i < n; i++) {
      let mx = 0, mz = 0;
      for (let f = 0; f < 2; f++) {
        const heel = FEET[f][0], toe = FEET[f][1]; animator.jointWorld(i, heel, joint);
        const hx = joint[0], hy = joint[1], hz = joint[2];
        animator.jointWorld(i, toe, joint);
        const dx = joint[0] - hx, dz = joint[2] - hz, flat = hypot(dx, dz) || 1, low = Math.min(joint[1], hy - 0.06);
        mx += (hx + joint[0]) / 4; mz += (hz + joint[2]) / 4;
        // The patch spreads and fades as the boot lifts.
        const lift = Math.max(0, low - 0.03), spread = 1 + lift * 3, length = 0.44 * spread;
        const cx = hx + dx * 0.45, cz = hz + dz * 0.45, ux = dx / flat, uz = dz / flat;
        this.mark(cx - ux * length / 2, cz - uz * length / 2, ux, uz, length, 0.13 * spread, this.dark.contact / (1 + lift * 14), 0);
      }
      this.mark(mx, mz - 0.6, 0, 1, 1.2, 0.6, this.dark.contact * 0.5, 0);
      for (let k = 0; k < this.towers.length; k++) {
        const t = this.towers[k], dx = mx - t.x, dz = mz - t.z, away = hypot(dx, dz), length = Math.min(4, TALL * away / t.height);
        this.mark(mx, mz, dx / away, dz / away, length, 0.4, this.dark.tower, 1);
      }
    }
    this.mesh.geometry.instanceCount = this.used;
    // All of it, a few kilobytes: a range would be a new object every frame.
    this.place.needsUpdate = this.shape.needsUpdate = true;
  }

  dispose(): void { this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.removeFromParent(); }

  private mark(x: number, z: number, dx: number, dz: number, length: number, width: number, dark: number, figure: number): void {
    const i = this.used++;
    this.place.setXYZW(i, x, z, dx, dz); this.shape.setXYZW(i, length, width, dark, figure);
  }
}
