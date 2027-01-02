import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { BALL_R, BUMPERS, DECK_L, DECK_R, FLIPPER, PLUNGER, RAMP, SLINGS, SOLIDS, TARGETS, WALLS, arc, TOP, type P } from '../table';
import { deckHeight, type Sim, type SimEvent } from '../sim';
import { RING, type Rules } from '../rules';
import { backglass, nightSky, playfield, rampTexture, TABLE_TEX } from './art';
import { at, cordGeo, plateGeo, wallGeo } from './build';

const CORAL = 0xff4b4b, STEEL = 0xc9cfe0;
interface Lamp { mat: THREE.MeshBasicMaterial; color: THREE.Color; level: number; on: (r: Rules, t: number) => number }
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

export class View {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(36, 1, 1, 200);
  pull = 0; // plunger, 0..1
  mode = 0;
  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private lamps: Lamp[] = [];
  private flippers: THREE.Object3D[] = [];
  private balls = new Map<number, THREE.Mesh>();
  private bumpers: { top: THREE.Group; ring: THREE.MeshStandardMaterial; hot: number; spin: number }[] = [];
  private slings: { mat: THREE.MeshStandardMaterial; hot: number }[] = [];
  private targets: { mesh: THREE.Mesh; n: P; push: number }[] = [];
  private spinners: THREE.Object3D[] = [];
  private plunger = new THREE.Group(); private spring = new THREE.Group();
  private ship = new THREE.Group(); private shipT = -1;
  private flash = new THREE.PointLight(0xffffff, 0, 9, 1.6);
  private sparks: { pts: THREE.Points; v: Float32Array; life: Float32Array; next: number };
  private ballMat = new THREE.MeshStandardMaterial({ color: 0xf4f6ff, metalness: 1, roughness: 0.1, envMapIntensity: 3, emissive: 0x3a4258 });
  private shake = 0; private home = new THREE.Vector3(); private look = new THREE.Vector3(); private follow = 0;
  private loader: GLTFLoader;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFShadowMap;
    const pm = new THREE.PMREMGenerator(this.renderer); this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; this.scene.environmentIntensity = 0.45;
    this.scene.background = nightSky();
    const sun = new THREE.DirectionalLight(0xfff0dc, 1.7); sun.position.set(-9, 26, -6); sun.target.position.set(0, 0, -16); sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -19, right: 19, top: 20, bottom: -20, near: 1, far: 60 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
    const pink = new THREE.PointLight(0xff5fb0, 190, 60, 1.6), teal = new THREE.PointLight(0x46e6e0, 170, 60, 1.6); pink.position.set(-15, 17, -26); teal.position.set(15, 17, -8);
    this.scene.add(sun, sun.target, pink, teal, this.flash);
    this.loader = new GLTFLoader();
    // Load embedded textures as <img>, which works under stricter page security policies than fetch().
    this.loader.register((p) => { (p as unknown as { textureLoader: THREE.TextureLoader }).textureLoader = new THREE.TextureLoader(); return { name: 'img-textures' }; });
    this.buildTable(); this.buildParts(); this.buildLamps();
    const N = 240, g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3).fill(-999), 3));
    this.sparks = { pts: new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffd27a, size: 0.16, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })), v: new Float32Array(N * 3), life: new Float32Array(N), next: 0 };
    this.sparks.pts.frustumCulled = false; this.scene.add(this.sparks.pts);
    this.composer = new EffectComposer(this.renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }));
    this.composer.addPass(new RenderPass(this.scene, this.camera)); this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.38, 0.45, 1.05); this.composer.addPass(this.bloom); this.composer.addPass(new OutputPass());
  }

  private mesh(g: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D = this.scene) { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; parent.add(o); return o; }

  private buildTable() {
    const field = new THREE.PlaneGeometry(TABLE_TEX.w, TABLE_TEX.h); field.rotateX(-Math.PI / 2);
    const f = this.mesh(field, new THREE.MeshPhysicalMaterial({ map: playfield(), roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.3 })); f.position.set(0, 0, -(TABLE_TEX.top - TABLE_TEX.h / 2)); f.castShadow = false;
    const steel = new THREE.MeshStandardMaterial({ color: STEEL, metalness: 0.9, roughness: 0.28, side: THREE.DoubleSide }), coral = new THREE.MeshStandardMaterial({ color: CORAL, roughness: 0.45, emissive: 0x7a0f18, emissiveIntensity: 0.6 });
    const dark = new THREE.MeshPhysicalMaterial({ color: 0x1c0f38, roughness: 0.35, clearcoat: 0.8 }), plum = new THREE.MeshPhysicalMaterial({ color: 0x3b1a73, roughness: 0.3, clearcoat: 1 });
    for (const w of WALLS) {
      if (w.layer) { this.mesh(wallGeo(w.pts, 0.08, 0.75, (x, y) => deckHeight(x, y) - 0.15), plum2()); this.mesh(cordGeo(w.pts, 0.08, (x, y) => deckHeight(x, y) + 0.62), steel); }
      else { this.mesh(wallGeo(w.pts, 0.1, 0.85), steel); this.mesh(cordGeo(w.pts, 0.085, () => 0.88), coral); }
    }
    for (const s of SOLIDS) {
      const sling = s.name.startsWith('sling');
      const mat = sling ? new THREE.MeshPhysicalMaterial({ color: 0x1b6f9a, roughness: 0.2, clearcoat: 1, emissive: 0x30d0ff, emissiveIntensity: 0.15 }) : s.name === 'mission' || s.name === 'topTargets' ? plum : dark;
      this.mesh(plateGeo(s.pts, 0.9), mat); this.mesh(cordGeo(s.pts, 0.1, () => 0.5, true), coral); this.mesh(cordGeo(s.pts, 0.05, () => 0.98, true), steel);
      if (sling) this.slings.push({ mat: mat as THREE.MeshStandardMaterial, hot: 0 });
    }
    // Cabinet frame with the play area cut out
    const hole: P[] = [[9.25, -2.2], [9.25, 22.6], ...arc(...TOP, 8.8, 0, 118, 40), ...arc(-6.1, 28.6, 2.95, 37, 180, 20), [-9.05, 2.2], [-4.3, -1.3], [-4.3, -2.2]];
    this.mesh(plateGeo([[-10.1, -2.7], [10.1, -2.7], [10.1, 34.5], [-10.1, 34.5]], 0.8, 0, hole), dark);
    this.mesh(plateGeo([[7.87, 2.2], [4.3, -1.3], [4.3, -2.2], [7.87, -2.2]], 0.8, 0), dark);
    this.mesh(plateGeo([[-5.5, 13.6], [-5.45, 9.9], [-6.05, 9.15], [-8.2, 8.8], [-9.05, 8], [-9.05, 15.3], [-7.4, 16.6]], 0.8, 0), dark);
    const rail = new THREE.MeshStandardMaterial({ color: 0x8f86a8, metalness: 0.95, roughness: 0.3 });
    for (const x of [-10.5, 10.5]) { const b = this.mesh(new THREE.BoxGeometry(0.8, 2.6, 38), rail); b.position.set(x, 0.4, -16); }
    const bar = this.mesh(new THREE.BoxGeometry(21.8, 2.2, 0.8), rail); bar.position.set(0, 0.2, 3.1);
    const glass = this.mesh(new THREE.BoxGeometry(21.8, 5.9, 0.6), [dark, dark, dark, dark, new THREE.MeshBasicMaterial({ map: backglass(), color: 0xd8d8d8 }), dark] as unknown as THREE.Material); glass.position.set(0, 2.9, -35.1); glass.rotation.x = -0.12;
    // Ramp and deck
    const pos: number[] = [], uv: number[] = [], idx: number[] = [], n = 40;
    for (let i = 0; i <= n; i++) { const a = RAMP.a0 + ((RAMP.a1 - RAMP.a0) * i) / n, t = (a * Math.PI) / 180, z = deckHeight(RAMP.c[0] + 3 * Math.cos(t), RAMP.c[1] + 3 * Math.sin(t)); for (const r of [RAMP.r0, RAMP.r1]) { pos.push(RAMP.c[0] + r * Math.cos(t), (i === n ? RAMP.h : z) + 0.02, -(RAMP.c[1] + r * Math.sin(t))); uv.push(r === RAMP.r0 ? 0 : 1, (i / n) * 3); } if (i < n) { const q = i * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } }
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); rg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); rg.setIndex(idx); rg.computeVertexNormals();
    const rt = rampTexture(); rt.offset.y = 0.5; this.mesh(rg, new THREE.MeshPhysicalMaterial({ map: rt, side: THREE.DoubleSide, roughness: 0.3, clearcoat: 0.8 }));
    const deck = this.mesh(plateGeo([...DECK_L, ...[...DECK_R].reverse()], 0.2, 0), new THREE.MeshPhysicalMaterial({ color: 0x8449cf, roughness: 0.3, clearcoat: 1 })); deck.position.y = RAMP.h - 0.2;
    function plum2() { return new THREE.MeshPhysicalMaterial({ color: 0x9a63e6, roughness: 0.25, transparent: true, opacity: 0.55, side: THREE.DoubleSide, clearcoat: 1 }); }
    // Posts
    const posts: P[] = [[-7.6, 7.6], [-6.3, 7.5], [-6.3, 5.9], [6.4, 7.6], [-0.77, 26.2], [-0.77, 27.8], [0.8, 26.2], [0.8, 27.8], [2.4, 26.1], [2.4, 27.15], [-2.3, 26.2], [-2.25, 27.8], [3.8, 19.2], [-1.3, 19.5], [1.1, 18.9], [5, 7.5], [5, 4.9], [3.3, 3.7], [-5, 7.5], [-5, 4.9], [-3.3, 3.7]];
    const im = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.16, 0.2, 1.15, 12), steel, posts.length); posts.forEach((p, i) => im.setMatrixAt(i, new THREE.Matrix4().makeTranslation(p[0], 0.57, -p[1]))); im.castShadow = true; this.scene.add(im);
  }

  private buildParts() {
    const white = new THREE.MeshPhysicalMaterial({ color: 0xd9cfc4, roughness: 0.45, clearcoat: 0.4, clearcoatRoughness: 0.4 }), rubber = new THREE.MeshStandardMaterial({ color: CORAL, roughness: 0.6 });
    for (const b of BUMPERS) {
      const g = new THREE.Group(), base = b.layer ? RAMP.h : 0; g.position.copy(at(b.p[0], b.p[1], base)); this.scene.add(g);
      const body = this.mesh(new THREE.CylinderGeometry(b.r * 0.72, b.r * 0.9, 0.7, 28), white, g); body.position.y = 0.35;
      const ring = new THREE.MeshStandardMaterial({ color: 0x222233, emissive: 0xffffff, emissiveIntensity: 0.6 }); const tor = this.mesh(new THREE.TorusGeometry(b.r * 0.92, 0.09, 10, 36), ring, g); tor.rotation.x = Math.PI / 2; tor.position.y = 0.2;
      const top = new THREE.Group(); top.position.y = 0.62; g.add(top); this.bumpers.push({ top, ring, hot: 0, spin: b.layer ? 0.6 : 0.35 });
    }
    for (const side of [0, 1]) {
      const s = side ? -1 : 1, mk = (k: number): THREE.Shape => { const sh = new THREE.Shape(), r0 = FLIPPER.r0 * k, r1 = FLIPPER.r1 * k, a = Math.acos((FLIPPER.r0 - FLIPPER.r1) / FLIPPER.len); sh.absarc(0, 0, r0, a, -a + Math.PI * 2, false); sh.absarc(FLIPPER.len, 0, r1, -a, a, false); sh.closePath(); return sh; };
      const g = new THREE.Group(); g.position.copy(at(-s * FLIPPER.px, FLIPPER.py, 0.15));
      const inner = new THREE.Group(); if (side) inner.rotation.y = Math.PI; g.add(inner);
      const a = new THREE.ExtrudeGeometry(mk(1), { depth: 0.45, bevelEnabled: false, curveSegments: 20 }); a.rotateX(-Math.PI / 2); this.mesh(a, rubber, inner);
      const c = new THREE.ExtrudeGeometry(mk(0.7), { depth: 0.6, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.04, curveSegments: 20 }); c.rotateX(-Math.PI / 2); this.mesh(c, white, inner);
      this.scene.add(g); this.flippers.push(g);
    }
    const colors = { mission: 0xffd23e, relay: 0xffd23e, cargo: 0xff8f3a, shield: 0x49d8ff };
    for (const t of TARGETS) { const len = Math.hypot(t.b[0] - t.a[0], t.b[1] - t.a[1]); const m = this.mesh(new THREE.BoxGeometry(len + 0.1, 0.85, 0.2), new THREE.MeshStandardMaterial({ color: colors[t.bank], roughness: 0.35, emissive: colors[t.bank], emissiveIntensity: 0.25 })); m.position.copy(at((t.a[0] + t.b[0]) / 2, (t.a[1] + t.b[1]) / 2, 0.45)); m.rotation.y = Math.atan2(t.b[1] - t.a[1], t.b[0] - t.a[0]); this.targets.push({ mesh: m, n: t.n, push: 0 }); }
    this.plunger.position.copy(at(PLUNGER[0], PLUNGER[1] - BALL_R, 0.45)); this.scene.add(this.plunger, this.ship);
    const steel = new THREE.MeshStandardMaterial({ color: STEEL, metalness: 1, roughness: 0.2 }); const head = this.mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.25, 20), steel, this.plunger); head.rotation.x = Math.PI / 2; head.position.z = 0.15; const rod = this.mesh(new THREE.CylinderGeometry(0.1, 0.1, 4.2, 10), steel, this.plunger); rod.rotation.x = Math.PI / 2; rod.position.z = 2.2; this.plunger.add(this.spring);
    this.ship.visible = false;
  }

  /** Puts a Mint model into the scene, scaled so its longest side (or height) is `size`. */
  private async model(name: string) { const g = await this.loader.loadAsync(`./models/${name}.glb`); g.scene.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial; if (m.color) m.color.multiplyScalar(0.72); m.roughness = Math.max(0.45, m.roughness ?? 0.5); } }); return g.scene; }
  private fit(src: THREE.Object3D, size: number, ground = true) { const o = src.clone(), box = new THREE.Box3().setFromObject(o), d = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3()), k = size / Math.max(d.x, d.y, d.z), g = new THREE.Group(); o.position.sub(c); if (ground) o.position.y += d.y / 2; const s = new THREE.Group(); s.scale.setScalar(k); s.add(o); g.add(s); return g; }
  async loadModels(progress: (f: number) => void) {
    const put = (slot: string, size: number, x: number, y: number, h: number, ry = 0, spin = 0, rx = 0) => (m: THREE.Object3D) => { const g = this.fit(m, size, !rx); g.position.copy(at(x, y, h)); g.rotation.set(rx, ry, 0); g.name = slot; this.scene.add(g); if (spin) { g.userData.spin = spin; this.spinners.push(g); } };
    const jobs: [string, (m: THREE.Object3D) => void][] = [
      ['saucer', (m) => { for (let i = 0; i < 4; i++) this.bumpers[i].top.add(this.fit(m, 2.25)); }],
      ...(['planetA', 'planetB', 'planetC'] as const).map((s, i): [string, (m: THREE.Object3D) => void] => [s, (m) => this.bumpers[4 + i].top.add(this.fit(m, 1.15))]),
      ['saturn', put('saturn', 3.2, 8.1, 31.6, 1.1, 0, 0.25)], ['station', put('station', 2.5, 6.15, 30.95 + 2.1, 1.0, 0, 0.3)],
      ['dish', put('dish', 2.6, -3.5, 32.7, 0.8, 0.5)], ['satellite', put('satellite', 2.1, -9.1, 32.9, 1.3, 0.6, 0.2)],
      ['rocket', put('rocket', 2.5, -7.05, 22.1, 0.9, 0.3)], ['alien', put('alien', 1.9, -3.35, 27.2, 0.9, 0.2)],
      ['astronaut', put('astronaut', 2.0, 5.55, 22.9, 0.9, -0.2)], ['fuelPump', put('fuelPump', 2.5, 6.75, 14.4, 0.9, -0.5)], ['asteroid', (m) => { for (const [x, y, s] of [[-9.0, 1.0, 1.5], [-7.2, -0.9, 1.1], [6.9, -0.6, 1.3], [7.0, 17.6, 1.0], [9.2, 29.2, 1.0]]) put('asteroid', s, x, y, 0.75, x * 3)(m); }],
      ['crystal', (m) => { put('crystal', 1.05, -4.45, 5.4, 0.9)(m); put('crystal', 1.05, 4.45, 5.4, 0.9, 2)(m); put('crystal', 1.7, -5.7, 0.0, 0.75, 1)(m); }],
      ['spring', (m) => { const g = this.fit(m, 2.6, false); g.rotation.x = Math.PI / 2; g.position.z = 1.55; this.spring.add(g); }],
      ['knob', (m) => { const g = this.fit(m, 1.2, false); g.position.z = 4.5; this.plunger.add(g); }], ['ship', (m) => this.ship.add(this.fit(m, 5, false))],
    ];
    let n = 0; const failed: string[] = [];
    await Promise.all(jobs.map(async ([s, use]) => { try { use(await this.model(s)); } catch (e) { failed.push(s); console.warn('model', s, e); } progress(++n / jobs.length); }));
    return failed;
  }

  private buildLamps() {
    const dot = new THREE.CircleGeometry(0.22, 20), tri = new THREE.CircleGeometry(0.36, 3), bar = new THREE.PlaneGeometry(0.34, 0.85);
    const add = (g: THREE.BufferGeometry, x: number, y: number, color: number, on: Lamp['on'], rot = 0, h = 0.025) => { const mat = new THREE.MeshBasicMaterial({ color: 0 }), m = new THREE.Mesh(g, mat); m.rotation.set(-Math.PI / 2, 0, rot); m.position.copy(at(x, y, h)); this.scene.add(m); this.lamps.push({ mat, color: new THREE.Color(color), level: 0, on }); };
    const blink = (t: number, f = 3) => (Math.sin(t * f * 6.28) > 0 ? 1 : 0), chase = (r: Rules, t: number, i: number, n: number) => (r.playing ? 0 : +((Math.floor(t * 12) - i + n * 99) % n < 3));
    for (let i = 0; i < RING; i++) { const a = Math.PI / 2 - (i / RING) * Math.PI * 2; add(dot, 2.83 * Math.cos(a), 8.7 + 2.83 * Math.sin(a), 0x4f7bff, (r, t) => +(i < r.ring) || chase(r, t, i, RING)); }
    for (let i = 0; i < 12; i++) { const a = Math.PI / 2 - (i / 12) * Math.PI * 2; add(dot, 1.75 * Math.cos(a), 8.7 + 1.75 * Math.sin(a), 0xff8a2a, (r, t) => (r.active >= 0 ? +(i < r.count) || (i === r.count ? blink(t, 2) : 0) : chase(r, t, 11 - i, 12))); }
    for (let i = 0; i < 6; i++) add(dot, 2.6 + i * 0.5, 13.9 + i * 0.78, 0xffe14d, (r, t) => (r.playing ? (i < r.fuel ? (r.fuel <= 1 ? blink(t, 4) : 1) : 0) : chase(r, t, i, 6)));
    for (let i = 0; i < 3; i++) { add(tri, -2.2 - i * 0.12, 13.1 + i * 0.95 + 2.2 * 0, 0xffe14d, (r, t) => (r.offered >= 0 ? +(Math.floor(t * 8) % 3 === i) : 0), Math.PI / 2);
      add(bar, [-1.5, 0, 1.6][i], 27, 0x6dffb0, (r, t) => (r.skillOpen && r.playing ? (i === r.skill ? blink(t, 4) : 0) : +r.lanes[i]));
      add(dot, [-8.9, -7.7, -6.7][i], [14.8, 14.4, 11.5][i], 0x6dffb0, (r) => +r.deck[i], 0, RAMP.h + 0.03); }
    TARGETS.forEach((t, i) => add(dot, (t.a[0] + t.b[0]) / 2 + t.n[0] * 0.55, (t.a[1] + t.b[1]) / 2 + t.n[1] * 0.55, { mission: 0xffe14d, relay: 0xffe14d, cargo: 0xff8f3a, shield: 0x49d8ff }[t.bank], (r, tm) => (r.banks[t.bank][i % 3] ? 1 : t.bank === 'mission' && r.playing && r.active < 0 && r.offered < 0 ? blink(tm, 1.5) * 0.6 : 0)));
    for (let i = 0; i < 4; i++) { add(dot, -2.6 + i * 0.6, 22 - i * 0.05, 0xff5fb0, (r) => +(i < r.mult)); add(dot, 3.35 + i * 0.58, 10.75, 0xffc24d, (r) => +(r.playing && i <= r.hyper)); }
    add(tri, 0, 0.9, 0x6dffb0, (r, t) => (r.playing && r.inField && r.save > 0 ? (r.save < 4 ? blink(t, 4) : 1) : 0), Math.PI / 2);
    for (const x of [-8.3, 7.15]) add(tri, x, 4.6, 0xff4b4b, (r, t) => (r.playing && r.tilted ? blink(t, 5) : r.playing ? 0.35 : blink(t, 1)), -Math.PI / 2);
    for (const x of [-6.95, -5.65, 5.7]) add(bar, x, 6.4, 0xfff0c0, (r) => (r.playing ? 0.3 : 0));
  }

  burst(p: P, h: number, n = 14) {
    const a = this.sparks.pts.geometry.attributes.position as THREE.BufferAttribute;
    for (let k = 0; k < n; k++) { const i = (this.sparks.next = (this.sparks.next + 1) % a.count), t = Math.random() * 7, v = 4 + Math.random() * 7; a.setXYZ(i, p[0], h, -p[1]); this.sparks.v.set([Math.cos(t) * v, 4 + Math.random() * 7, Math.sin(t) * v], i * 3); this.sparks.life[i] = 0.35 + Math.random() * 0.35; }
  }
  kick(n: number) { if (!calm) this.shake = Math.min(1, this.shake + n); }
  flyBy(big: boolean) { this.shipT = 0; this.ship.visible = true; if (big) for (let i = 0; i < 6; i++) this.burst([-6 + i * 2.4, 8 + Math.random() * 16], 1.5, 24); }

  event(e: SimEvent) {
    if (e.t === 'bumper') { const b = this.bumpers[e.i], d = BUMPERS[e.i]; b.hot = 1; this.flash.position.copy(at(d.p[0], d.p[1], 2.6)); this.flash.intensity = 40; this.burst(d.p, d.layer ? 2.3 : 0.8, 8); this.kick(0.12); }
    if (e.t === 'sling') { this.slings[e.i].hot = 1; const s = SLINGS[e.i]; this.burst([(s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2], 0.6, 6); this.kick(0.08); }
    if (e.t === 'target') { this.targets[e.i].push = 1; const t = TARGETS[e.i]; this.burst([(t.a[0] + t.b[0]) / 2, (t.a[1] + t.b[1]) / 2], 0.6, 8); }
  }

  /** Fits the whole table into the free part of the window. */
  resize(w: number, h: number, pad: { l: number; r: number; t: number; b: number }) {
    const px = Math.min(devicePixelRatio, w * h > 1.3e6 ? 1.5 : 2); this.renderer.setPixelRatio(px); this.renderer.setSize(w, h, false); this.composer.setPixelRatio(px); this.composer.setSize(w, h);
    const uw = w - pad.l - pad.r, uh = h - pad.t - pad.b, cam = this.camera; cam.aspect = uw / uh;
    const tall = Math.min(1, Math.max(0, (1.15 - uw / uh) / 0.55)), pitch = [0.92, 0.62, 1.45][this.mode] + (this.mode === 0 ? tall * 0.3 : 0), dir = new THREE.Vector3(0, Math.sin(pitch), Math.cos(pitch));
    const pts = [[-11, -2.9, 1], [11, -2.9, 1], [-11, 35, 5.6], [11, 35, 5.6], [-11, 35, 0], [11, 35, 0]].map(([x, y, z]) => at(x, y, z)), v = new THREE.Vector3();
    cam.clearViewOffset(); cam.updateProjectionMatrix();
    let best = 200, bz = -16;
    for (let z = -28; z <= -6; z += 0.5) { let lo = 20, hi = 160; for (let k = 0; k < 14; k++) { const d = (lo + hi) / 2; cam.position.copy(dir).multiplyScalar(d).add(new THREE.Vector3(0, 0, z)); cam.lookAt(0, 0, z); cam.updateMatrixWorld(); if (pts.every((p) => { v.copy(p).project(cam); return Math.abs(v.x) < 0.99 && Math.abs(v.y) < 0.985; })) hi = d; else lo = d; } if (hi < best) { best = hi; bz = z; } }
    this.look.set(0, 0, bz); this.home.copy(dir).multiplyScalar(this.mode === 1 ? best * 0.62 : best).add(this.look);
    cam.setViewOffset(uw, uh, -pad.l, -pad.t, w, h); cam.updateProjectionMatrix();
  }

  frame(dt: number, t: number, sim: Sim, r: Rules) {
    for (const side of [0, 1]) this.flippers[side].rotation.y = (side ? -1 : 1) * sim.angles[side];
    const seen = new Set<number>(); let low = 99;
    for (const b of sim.balls) {
      seen.add(b.id); let m = this.balls.get(b.id);
      if (!m) { m = this.mesh(new THREE.SphereGeometry(BALL_R, 32, 24), this.ballMat); this.balls.set(b.id, m); }
      const p = b.body.translation(); m.position.copy(at(p.x, p.y, b.z + BALL_R)); m.visible = !b.hole; low = Math.min(low, p.y);
    }
    for (const [id, m] of this.balls) if (!seen.has(id)) { this.scene.remove(m); m.geometry.dispose(); this.balls.delete(id); }
    const level = [0x58c8ff, 0x6dff8a, 0xffd23e, 0xff4bd0][r.level];
    this.bumpers.forEach((b, i) => { b.hot = Math.max(0, b.hot - dt * 5); b.top.position.y = 0.62 - b.hot * 0.3; b.top.rotation.y += dt * (b.spin + b.hot * 8); b.ring.emissive.setHex(i < 4 ? level : [0xff6a3a, 0x8fe0ff, 0xffc27a][i - 4]); b.ring.emissiveIntensity = 0.7 + b.hot * 5; });
    for (const s of this.slings) { s.hot = Math.max(0, s.hot - dt * 6); s.mat.emissiveIntensity = 0.15 + s.hot * 2.5; }
    this.targets.forEach((x, i) => { x.push = Math.max(0, x.push - dt * 6); const tg = TARGETS[i]; x.mesh.position.x = (tg.a[0] + tg.b[0]) / 2 - x.n[0] * 0.12 * x.push; x.mesh.position.z = -((tg.a[1] + tg.b[1]) / 2 - x.n[1] * 0.12 * x.push); (x.mesh.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.25 + x.push * 2; });
    for (const l of this.lamps) { l.level += (l.on(r, t) - l.level) * Math.min(1, dt * 18); l.mat.color.copy(l.color).multiplyScalar(0.13 + l.level * 1.5); }
    this.flash.intensity *= Math.exp(-dt * 12);
    for (const s of this.spinners) s.rotation.y += dt * s.userData.spin;
    this.plunger.position.z = -(PLUNGER[1] - BALL_R) + this.pull * 1.1; this.spring.scale.z = 1 - this.pull * 0.35;
    if (this.shipT >= 0) { this.shipT += dt / 2.2; const k = this.shipT; this.ship.position.set(-16 + k * 32, 7 + Math.sin(k * 3.1) * 2, -6 - k * 22); this.ship.rotation.set(0.1, Math.PI / 2 - 0.6 + Math.PI, -0.4); if (k > 1) { this.shipT = -1; this.ship.visible = false; } }
    const a = this.sparks.pts.geometry.attributes.position as THREE.BufferAttribute, v = this.sparks.v;
    for (let i = 0; i < a.count; i++) if (this.sparks.life[i] > 0) { this.sparks.life[i] -= dt; v[i * 3 + 1] -= 24 * dt; a.setXYZ(i, a.getX(i) + v[i * 3] * dt, this.sparks.life[i] > 0 ? Math.max(0.05, a.getY(i) + v[i * 3 + 1] * dt) : -999, a.getZ(i) + v[i * 3 + 2] * dt); } a.needsUpdate = true;
    this.shake = Math.max(0, this.shake - dt * 3); const q = this.shake * this.shake * 0.5;
    const want = this.mode === 1 && low < 90 ? Math.min(16, Math.max(0, low - 6)) : calm || low > 90 ? 0 : (low - 14) * 0.03; this.follow += (want - this.follow) * Math.min(1, dt * 4);
    this.camera.position.copy(this.home); this.camera.position.x += Math.sin(t * 91) * q; this.camera.position.z += Math.cos(t * 77) * q - this.follow + (this.mode === 1 ? 8 : 0);
    this.camera.lookAt(this.look.x, 0, this.look.z - this.follow + (this.mode === 1 ? 8 : 0));
    this.composer.render(dt);
  }
}
