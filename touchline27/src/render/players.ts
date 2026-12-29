import type { Tone } from '../config/tones';
import * as THREE from 'three';
import { CAP_STYLE, type PlayerLevel, type PlayerPack } from '../anim/playerPack';
import { BONE, BONES } from '../anim/skeleton';
import { MOVING_SHADOWS } from './lighting';
import { createPlayerMaterial, DELTA_WIDTH, playerUniforms, POSE_WIDTH, type PlayerUniforms } from './playerMaterial';
import type { Kit } from '../config/nations';
import { refereeKit } from './kits';
import { paintKits, type PlayerTextures } from './textures';

/** What one player looks like. */
export interface PlayerLook {
  /** Body build, 0–5. */
  build: number;
  /** 2 for the referee. */
  team: 0 | 1 | 2;
  /** Shirt number, 1–23, or 0 for none. */
  number: number;
  /** One of `TONES`, darkest first. */
  skin: Tone;
  hairColor: number;
  bald: boolean;
  /** Which face, 0–7. */
  head: number;
  /** Hairstyle, 0–9. The first four are short. */
  hair: number;
  /** Clean, stubble, round the mouth, or full. */
  beard: 0 | 1 | 2 | 3;
  /** Wears a scrum cap over the hair. */
  cap: boolean;
  /** Tape, a bit for each place in `STRAP`. */
  strap: number;
  /** One of `BOOTS`. */
  boots: number;
  /** Socks at the knee, at half height or round the ankles. */
  socks: 0 | 1 | 2;
}
export const STRAP = { wrist: 1, thigh: 2, knee: 4, fingers: 8 } as const;
export const BOOTS: readonly number[] = [0xf2f2f2, 0x1b1c20, 0xe8472b, 0x1f5fd0, 0xd9e021];
/** How dark the shadow of each beard is. */
const BEARD = [0.12, 0.42, 0.85, 1];
/** Texels for each player in the texture of looks: who they are, their hair, beard and boots, what the match has done to them, and what they wear besides the kit. */
const LOOKS = 5;
/** Seconds a player takes to dissolve from one detail level to another. */
const FADE_TIME = 0.25;
/** Metres between two pictures that no camera travels while it follows play. It was a cut, and there is nothing to blend. */
const CUT = 4;
/** Metres around a player's hips that hold the player and their shadow. */
const REACH = 5;

/** The style that stands for all hair from far away, in the players' own mesh. */
const FAR_HAIR = 3;
type Body = THREE.Mesh<THREE.InstancedBufferGeometry, THREE.MeshStandardMaterial>;

/** Draws every player with one call per detail level, plus one per level for shadows. Each hairstyle on the pitch takes one more, near and at middle distance. */
export class PlayerRenderer {
  readonly group = new THREE.Group();
  private readonly pose: THREE.DataTexture;
  private readonly looks: THREE.DataTexture;
  private readonly meshes: Body[];
  /** By style, then near and middle. */
  private readonly hair: Body[][];
  private readonly all: Body[];
  private readonly counts: Uint16Array;
  /** Each player's style, or 255 for a shaved head. */
  private readonly styles: Uint8Array;
  private readonly tables: THREE.DataTexture[] = [];
  private readonly shared: PlayerUniforms;
  private readonly shown: Uint8Array;
  private readonly from: Uint8Array;
  private readonly fade: Float32Array;
  private readonly eye = new THREE.Vector3(Infinity, 0, 0);
  private readonly hips: Float32Array;
  private readonly builds: Uint8Array;
  private readonly frustum = new THREE.Frustum();
  private readonly view = new THREE.Matrix4();
  private readonly ball = new THREE.Sphere(new THREE.Vector3(), REACH);

  constructor(pack: PlayerPack, private readonly textures: PlayerTextures, private readonly maxPlayers: number, allShadows = true) {
    this.pose = floats(new Float32Array(POSE_WIDTH * 4 * maxPlayers), POSE_WIDTH, maxPlayers);
    this.looks = floats(new Float32Array(LOOKS * 4 * maxPlayers), LOOKS, maxPlayers);
    this.shown = new Uint8Array(maxPlayers).fill(255);
    this.from = new Uint8Array(maxPlayers);
    this.fade = new Float32Array(maxPlayers).fill(FADE_TIME);
    this.builds = new Uint8Array(maxPlayers);
    this.hips = hipPositions(pack);
    this.styles = new Uint8Array(maxPlayers).fill(255);
    const shared = this.shared = playerUniforms(this.pose, this.looks, textures, tapeSpots(pack));
    const table = (from: Float32Array) => {
      const rows = Math.max(1, Math.ceil(from.length / 4 / DELTA_WIDTH)), data = new Float32Array(rows * DELTA_WIDTH * 4), t = floats(data, DELTA_WIDTH, rows);
      data.set(from); this.tables.push(t);
      return t;
    };
    const build = (level: PlayerLevel, style: number, shadow: boolean): Body => {
      const { surface, depth } = createPlayerMaterial(shared, { uDelta: { value: table(level.delta) }, uVertices: { value: level.vertices }, uHeads: { value: table(level.headDelta) }, uHeadWidth: { value: level.headDelta.length / 4 / pack.heads.length }, uPicture: { value: pack.hair[style].picture } });
      const mesh = new THREE.Mesh(geometryFor(level, maxPlayers), surface);
      mesh.customDepthMaterial = depth;
      mesh.castShadow = shadow; mesh.receiveShadow = true; if (shadow) mesh.layers.enable(MOVING_SHADOWS);
      mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.visible = false;
      this.group.add(mesh);
      return mesh;
    };
    this.meshes = pack.levels.map((level, detail) => build(level, FAR_HAIR, allShadows || detail === 0));
    // Hair is a few centimetres more on a shadow that is metres long, so it casts none.
    this.hair = pack.hair.map(({ levels }, style) => levels.map(level => build(level, style, false)));
    this.all = [...this.meshes, ...this.hair.flat()]; this.counts = new Uint16Array(this.all.length);
  }

  /** Triangles drawn for players in the last update, before shadows. */
  get triangles(): number {
    return this.all.reduce((sum, m) => sum + (m.visible ? m.geometry.instanceCount * m.geometry.index!.count / 3 : 0), 0);
  }

  /** Draw calls that hair took in the last update. */
  get hairDraws(): number { return this.all.reduce((n, m, i) => n + (i >= this.meshes.length && m.visible ? 1 : 0), 0); }

  /** Players part-way through a change of detail. */
  get fading(): number { return this.fade.reduce((n, t) => n + (t < FADE_TIME ? 1 : 0), 0); }

  /** What the two teams wear, and with them the referee. */
  setKits(teams: readonly [Kit, Kit]): void { const kits = [...teams, refereeKit(teams)]; paintKits(this.textures, kits); this.shared.uNumberColour.value.forEach((c, i) => c.set(kits[i].number)); }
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
      const at = i * LOOKS * 4;
      colour.set(p.hairColor);
      this.builds[i] = p.build; this.styles[i] = p.cap ? CAP_STYLE : p.bald ? 255 : p.hair;
      data.set([p.build, p.team, p.number, p.skin, colour.r, colour.g, colour.b, p.bald ? 1 : 0], at);
      colour.set(BOOTS[p.boots]);
      data.set([BEARD[p.beard] + (p.beard === 2 ? 2 : 0), colour.r, colour.g, colour.b], at + 8);
      data.set([p.head, p.strap, p.socks, p.cap ? 1 + p.number % 4 : 0], at + 16);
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

    const { counts, eye } = this, cut = !!camera && !(eye.distanceTo(camera.position) < CUT); counts.fill(0); if (camera) eye.copy(camera.position);
    const players = Math.min(levels.length, this.maxPlayers, pose.length / (POSE_WIDTH * 4));
    for (let i = 0; i < players; i++) {
      if (this.shown[i] === 255) this.shown[i] = levels[i];
      if (cut) { this.shown[i] = levels[i]; this.fade[i] = FADE_TIME; }
      if (this.fade[i] < FADE_TIME) this.fade[i] = Math.min(FADE_TIME, this.fade[i] + dt);
      else if (levels[i] !== this.shown[i]) { this.from[i] = this.shown[i]; this.shown[i] = levels[i]; this.fade[i] = 0; }
      if (camera && !this.inView(pose, i)) { this.fade[i] = FADE_TIME; this.shown[i] = levels[i]; continue; }

      const done = this.fade[i] / FADE_TIME;
      this.add(this.shown[i], i, done < 1 ? done : 2);
      if (done < 1) this.add(this.from[i], i, -1 - done);
    }
    for (let m = 0; m < this.all.length; m++) {
      const mesh = this.all[m], many = counts[m];
      if (!many) { mesh.visible = false; continue; }
      mesh.visible = true; mesh.geometry.instanceCount = many;
      const who = mesh.geometry.getAttribute('who') as THREE.InstancedBufferAttribute;
      who.clearUpdateRanges(); who.addUpdateRange(0, many * 2);
      who.needsUpdate = true;
    }
  }

  /** Puts a player, and the hair that goes with that detail, down to be drawn. */
  private add(level: number, player: number, fade: number): void {
    this.put(level, player, fade);
    if (level < 2 && this.styles[player] !== 255) this.put(this.meshes.length + this.styles[player] * 2 + level, player, fade);
  }
  private put(mesh: number, player: number, fade: number): void {
    (this.all[mesh].geometry.getAttribute('who') as THREE.InstancedBufferAttribute).setXY(this.counts[mesh]++, player, fade);
  }

  dispose(): void {
    for (const m of this.all) { m.geometry.dispose(); m.material.dispose(); m.customDepthMaterial!.dispose(); }
    for (const t of [this.pose, this.looks, ...this.tables]) t.dispose();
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
  g.setAttribute('headAt', new THREE.BufferAttribute(level.headAt, 1));
  g.setAttribute('bones', new THREE.BufferAttribute(level.skinIndex, 4));
  g.setAttribute('weights', new THREE.BufferAttribute(level.skinWeight, 4, true));
  g.setAttribute('who', new THREE.InstancedBufferAttribute(new Float32Array(maxPlayers * 2), 2).setUsage(THREE.DynamicDrawUsage));
  g.instanceCount = 0;
  return g;
}

/** Wrist and elbow, then both ends of the first joint of the first and the ring finger: on the right side of the average body. */
function tapeSpots(pack: PlayerPack): THREE.Vector3[] {
  return ['handR', 'foreArmR', 'index1R', 'index2R', 'ring1R', 'ring2R'].map(name => {
    const at = new THREE.Vector3();
    pack.builds.forEach((_, b) => { for (let i = BONE[name]; i >= 0; i = BONES[i].parent) { const k = (b * BONES.length + i) * 3; at.x += pack.bindLocal[k]; at.y += pack.bindLocal[k + 1]; at.z += pack.bindLocal[k + 2]; } });
    return at.divideScalar(pack.builds.length);
  });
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
