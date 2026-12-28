import * as THREE from 'three';
import type { PlayerLevel, PlayerPack } from '../anim/playerPack';
import { BONE, BONES } from '../anim/skeleton';
import { createRng } from '../core/rng';
import { MOVING_SHADOWS } from './lighting';
import { createPlayerMaterial, DELTA_WIDTH, playerUniforms, POSE_WIDTH, type PlayerUniforms } from './playerMaterial';
import type { PlayerTextures } from './textures';

/** What one player looks like. */
export interface PlayerLook {
  /** Body build, 0–5. */
  build: number;
  team: 0 | 1;
  /** Shirt number, 1–23. */
  number: number;
  skin: 0 | 1 | 2 | 3;
  hairColor: number;
  bald: boolean;
}

const BOOTS = [0xf2f2f2, 0x1b1c20, 0xe8472b, 0x1f5fd0, 0xd9e021, 0xf2f2f2];
/** Texels for each player in the texture of looks: who they are, their hair, beard and boots, and what the match has done to them. */
const LOOKS = 4;
/** Seconds a player takes to dissolve from one detail level to another. */
const FADE_TIME = 0.25;
/** Metres around a player's hips that hold the player and their shadow. */
const REACH = 5;

/** Draws every player with one call per detail level, plus one per level for shadows. */
export class PlayerRenderer {
  readonly group = new THREE.Group();
  private readonly pose: THREE.DataTexture;
  private readonly looks: THREE.DataTexture;
  private readonly meshes: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.MeshStandardMaterial>[];
  private readonly deltas: THREE.DataTexture[];
  private readonly shared: PlayerUniforms;
  private readonly shown: Uint8Array;
  private readonly from: Uint8Array;
  private readonly fade: Float32Array;
  private readonly hips: Float32Array;
  private readonly builds: Uint8Array;
  private readonly frustum = new THREE.Frustum();
  private readonly view = new THREE.Matrix4();
  private readonly ball = new THREE.Sphere(new THREE.Vector3(), REACH);

  constructor(pack: PlayerPack, textures: PlayerTextures, private readonly maxPlayers: number) {
    this.pose = floats(new Float32Array(POSE_WIDTH * 4 * maxPlayers), POSE_WIDTH, maxPlayers);
    this.looks = floats(new Float32Array(LOOKS * 4 * maxPlayers), LOOKS, maxPlayers);
    this.shown = new Uint8Array(maxPlayers).fill(255);
    this.from = new Uint8Array(maxPlayers);
    this.fade = new Float32Array(maxPlayers).fill(FADE_TIME);
    this.builds = new Uint8Array(maxPlayers);
    this.hips = hipPositions(pack);
    const shared = this.shared = playerUniforms(this.pose, this.looks, textures);
    this.deltas = pack.levels.map(level => {
      const rows = Math.ceil(level.delta.length / 4 / DELTA_WIDTH), data = new Float32Array(rows * DELTA_WIDTH * 4);
      data.set(level.delta);
      return floats(data, DELTA_WIDTH, rows);
    });
    this.meshes = pack.levels.map((level, l) => {
      const { surface, depth } = createPlayerMaterial(shared, { uDelta: { value: this.deltas[l] }, uVertices: { value: level.vertices } });
      const mesh = new THREE.Mesh(geometryFor(level, maxPlayers), surface);
      mesh.customDepthMaterial = depth;
      mesh.castShadow = mesh.receiveShadow = true; mesh.layers.enable(MOVING_SHADOWS);
      mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.visible = false;
      this.group.add(mesh);
      return mesh;
    });
  }

  /** Triangles drawn for players in the last update, before shadows. */
  get triangles(): number {
    return this.meshes.reduce((sum, m) => sum + (m.visible ? m.geometry.instanceCount * m.geometry.index!.count / 3 : 0), 0);
  }

  /** Players part-way through a change of detail. */
  get fading(): number { return this.fade.reduce((n, t) => n + (t < FADE_TIME ? 1 : 0), 0); }

  /** How wet kits and skin are, 0 to 1. */
  setWet(wet: number): void { this.shared.uWet.value = wet; }
  /** How sweaty players are, 0 to 1. */
  setSweat(sweat: number): void { this.shared.uSweat.value = sweat; }

  /** What the match has done to everybody: four numbers each, as `WEAR` has them. */
  setWear(amounts: ArrayLike<number>): void {
    const data = this.looks.image.data as Float32Array; for (let i = 0; i < amounts.length; i++) data[(i >> 2) * LOOKS * 4 + 12 + (i & 3)] = amounts[i];
    this.looks.needsUpdate = true;
  }

  setLooks(looks: readonly PlayerLook[]): void {
    const data = this.looks.image.data as Float32Array, colour = new THREE.Color();
    looks.forEach((p, i) => {
      colour.set(p.hairColor);
      this.builds[i] = p.build;
      data.set([p.build, p.team, p.number, p.skin, colour.r, colour.g, colour.b, p.bald ? 1 : 0], i * LOOKS * 4);
      // Beards and boots vary from player to player, but one player always gets the same ones.
      const own = createRng(p.team * 100 + p.number).fork('looks');
      colour.set(own.pick(BOOTS));
      data.set([own.pick([0.15, 0.3, 0.45, 0.9, 1]), colour.r, colour.g, colour.b], i * LOOKS * 4 + 8);
    });
    this.looks.needsUpdate = true;
  }

  /**
   * Shows the latest poses.
   *
   * With a camera, players who are out of view together with their shadows are left out.
   */
  update(pose: Float32Array, levels: Uint8Array, dt: number, camera?: THREE.Camera): void {
    (this.pose.image.data as Float32Array).set(pose);
    this.pose.needsUpdate = true;
    if (camera) this.frustum.setFromProjectionMatrix(this.view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));

    const counts = [0, 0, 0];
    const add = (level: number, player: number, fade: number) => {
      const who = this.meshes[level].geometry.getAttribute('who') as THREE.InstancedBufferAttribute;
      who.setXY(counts[level]++, player, fade);
    };
    const players = Math.min(levels.length, this.maxPlayers, pose.length / (POSE_WIDTH * 4));
    for (let i = 0; i < players; i++) {
      if (this.shown[i] === 255) this.shown[i] = levels[i];
      if (this.fade[i] < FADE_TIME) this.fade[i] = Math.min(FADE_TIME, this.fade[i] + dt);
      else if (levels[i] !== this.shown[i]) { this.from[i] = this.shown[i]; this.shown[i] = levels[i]; this.fade[i] = 0; }
      if (camera && !this.inView(pose, i)) { this.fade[i] = FADE_TIME; this.shown[i] = levels[i]; continue; }

      const done = this.fade[i] / FADE_TIME;
      add(this.shown[i], i, done < 1 ? done : 2);
      if (done < 1) add(this.from[i], i, -1 - done);
    }
    this.meshes.forEach((mesh, l) => {
      mesh.visible = counts[l] > 0;
      mesh.geometry.instanceCount = counts[l];
      const who = mesh.geometry.getAttribute('who') as THREE.InstancedBufferAttribute;
      who.clearUpdateRanges(); who.addUpdateRange(0, counts[l] * 2);
      who.needsUpdate = true;
    });
  }

  dispose(): void {
    for (const m of this.meshes) { m.geometry.dispose(); m.material.dispose(); m.customDepthMaterial!.dispose(); }
    for (const t of [this.pose, this.looks, ...this.deltas]) t.dispose();
    this.group.removeFromParent();
  }

  private inView(pose: Float32Array, i: number): boolean {
    const m = (i * BONES.length + BONE.pelvis) * 12, b = this.builds[i] * 3, c = this.ball.center;
    const at = (row: number) => pose[m + row * 4] * this.hips[b] + pose[m + row * 4 + 1] * this.hips[b + 1]
      + pose[m + row * 4 + 2] * this.hips[b + 2] + pose[m + row * 4 + 3];
    c.set(at(0), at(1), at(2));
    return this.frustum.intersectsSphere(this.ball);
  }
}

function floats(data: Float32Array, width: number, height: number): THREE.DataTexture {
  const t = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, THREE.FloatType);
  t.needsUpdate = true;
  return t;
}

function geometryFor(level: PlayerLevel, maxPlayers: number): THREE.InstancedBufferGeometry {
  const g = new THREE.InstancedBufferGeometry();
  g.setIndex(new THREE.BufferAttribute(level.vertices < 65536 ? Uint16Array.from(level.index) : level.index, 1));
  g.setAttribute('position', new THREE.BufferAttribute(level.position, 3));
  // The real normals come from the delta texture. Without this attribute three.js would shade every triangle flat.
  g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(level.vertices * 3), 3, true));
  g.setAttribute('uv', new THREE.BufferAttribute(level.uv, 2));
  g.setAttribute('kitUv', new THREE.BufferAttribute(level.kitUv, 2));
  g.setAttribute('part', new THREE.BufferAttribute(level.part, 1));
  g.setAttribute('bones', new THREE.BufferAttribute(level.skinIndex, 4));
  g.setAttribute('weights', new THREE.BufferAttribute(level.skinWeight, 4, true));
  g.setAttribute('who', new THREE.InstancedBufferAttribute(new Float32Array(maxPlayers * 2), 2).setUsage(THREE.DynamicDrawUsage));
  g.instanceCount = 0;
  return g;
}

/** Where each build's hips are in the bind pose. */
function hipPositions(pack: PlayerPack): Float32Array {
  const out = new Float32Array(pack.builds.length * 3);
  pack.builds.forEach((_, b) => {
    for (let i = BONE.pelvis; i >= 0; i = BONES[i].parent) {
      for (let c = 0; c < 3; c++) out[b * 3 + c] += pack.bindLocal[(b * BONES.length + i) * 3 + c];
    }
  });
  return out;
}
