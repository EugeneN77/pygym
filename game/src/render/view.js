// The 3D view of a match: scene, light, players, ball, cameras and quality scaling.
import * as THREE from 'three';
import { PlayerAssets } from './playerAssets.js';
import { playerMaterials } from './playerMaterials.js';
import { noiseTexture, kitOverlay, numberAtlas, canvas } from './textures.js';
import { Rig, NB, mixq } from './rig.js';
import { Animator, hasClip, TONE } from './anim.js';
import { STEP } from '../sim/match.js';
import { MotionDB } from './motion.js';
import { Body } from './body.js';
import { kickFeet, axis } from './kick.js';
import { Post } from './post.js';
import { Stadium } from './stadium.js';

const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const QUALITY = {
  high: { dpr: 2, msaa: true, shadow: 2048, fabric: true, lod: [7.5, 17], fur: 6, skin: 1024, hiPitch: true, num: 256 },
  medium: { dpr: 1.6, msaa: true, shadow: 1536, fabric: true, lod: [4.5, 15], fur: 4, skin: 512, hiPitch: true, num: 256 },
  low: { dpr: 1.35, msaa: true, shadow: 1280, fabric: false, lod: [2.5, 9], fur: 3, skin: 512, hiPitch: false, num: 128 },
};

export class View {
  constructor(el, quality = 'high') {
    this.q = QUALITY[quality]; this.quality = quality;
    const r = this.r = new THREE.WebGLRenderer({ canvas: el, antialias: false, powerPreference: 'high-performance' });
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.ACESFilmicToneMapping; r.info.autoReset = false; this.post = new Post(r, { samples: this.q.msaa ? 4 : 0 }); this.focus = [40, 100, .3, .6, .5];
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(40, 1, .2, 420); this.scale = 1; this.camP = new THREE.Vector3(0, 7, -20); this.camT = new THREE.Vector3(); this.fov = 40; this.shake = 0; this.actors = []; this.mode = 'menu'; this.modeT = 0; this.slow = 0; this.frames = 0;
    this.post.check(); this.resize();
  }

  async load(base, onProgress = () => {}) {
    let n = 0; const total = 15, tick = () => onProgress(++n / total), max = this.r.capabilities.getMaxAnisotropy();
    const tex = async (f, srgb, rep = true, flip = true) => { const b = await (await fetch(base + f)).blob(), im = await createImageBitmap(b, { imageOrientation: flip ? 'flipY' : 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); tick(); const t = new THREE.Texture(im); Object.assign(t, { colorSpace: srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace, flipY: false, anisotropy: Math.min(max, this.quality === 'low' ? 4 : 12), minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, needsUpdate: true }); if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
    this.noise = noiseTexture();
    const [db, A, grass, grassN, crowd, day, dusk] = await Promise.all([MotionDB.load(base + 'motion.bin').then(d => { tick(); return d; }), PlayerAssets.load(base, { skinSize: this.q.skin, onProgress: tick }), tex('grass.webp', true), tex('grass_n.webp', false), tex('crowd.webp', true, false), tex('sky_day.webp', true), tex('sky_dusk.webp', true)]);
    this.A = A; this.db = db; crowd.anisotropy = 2; this.sky = { day, dusk };
    this.stadium = new Stadium({ grass, grassN, crowd, noise: this.noise, hi: this.q.hiPitch }); this.scene.add(this.stadium.group);
    this.buildSky(); this.buildLights(); this.buildBall(); this.buildMarkers(); this.buildFx(); onProgress(1);
  }

  buildSky() {
    // the panorama covers the upper hemisphere (plus a little below the horizon)
    this.skyU = { uS: { value: this.sky.day }, uRot: { value: 0 }, uGain: { value: 1 }, uTint: { value: new THREE.Color('#fff') } };
    this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(390, 40, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: this.skyU, vertexShader: 'out vec3 vD; void main() { vD = position; vec4 p = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.); gl_Position = p; }',
      fragmentShader: `uniform sampler2D uS; uniform float uRot, uGain; uniform vec3 uTint; in vec3 vD;\n#include <common>\nvoid main() { vec3 d = normalize(vD); float u = atan(d.z, d.x) / 6.2831853 + .5 + uRot, v = clamp(1. - acos(clamp(d.y, -1., 1.)) / 3.14159265 * 1024. / 540., 0.004, .996); vec2 q = vec2(u, v); vec2 dx = dFdx(q), dy = dFdy(q); if (abs(dx.x) > .5) dx.x = 0.; if (abs(dy.x) > .5) dy.x = 0.; vec3 c = textureGrad(uS, q, dx, dy).rgb; gl_FragColor = vec4(c * uTint * uGain, 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` }));
    this.skyMesh.frustumCulled = false; this.skyMesh.renderOrder = -1; this.scene.add(this.skyMesh);
  }
  buildLights() {
    this.sun = new THREE.DirectionalLight('#fff', 3); this.sun.castShadow = true; this.sun.shadow.mapSize.set(this.q.shadow, this.q.shadow); this.sun.shadow.radius = 2.2; this.sun.shadow.bias = -.0004; this.sun.shadow.normalBias = .03;
    this.fill = new THREE.DirectionalLight('#dfe9ff', 0); this.fill2 = new THREE.DirectionalLight('#dfe9ff', 0); this.scene.add(this.sun, this.sun.target, this.fill, this.fill2);
    this.pmrem = new THREE.PMREMGenerator(this.r);
  }
  setTime(night) {
    this.night = night; const s = this.skyU;
    if (night) { s.uS.value = this.sky.dusk; s.uRot.value = .02; s.uGain.value = .22; s.uTint.value.set('#8fa2e0'); this.sunDir = new THREE.Vector3(-.52, .80, -.50).normalize(); this.sun.color.set('#fbfaf6'); this.sun.intensity = 4.2; this.fill.position.set(60, 60, 30); this.fill.intensity = 1.15; this.fill2.position.set(-20, 50, 80); this.fill2.intensity = .85; this.r.toneMappingExposure = 1.5; this.scene.environmentIntensity = .62; this.look = { warm: '#fffaf2', sat: 1.1, glare: .12 }; }
    else { s.uS.value = this.sky.day; s.uRot.value = -.17; s.uGain.value = 1.15; s.uTint.value.set('#ffffff'); this.sunDir = new THREE.Vector3(-.62, .60, -.46).normalize(); this.sun.color.set('#ffe9c8'); this.sun.intensity = 5.0; this.fill.intensity = 0; this.fill2.intensity = 0; this.r.toneMappingExposure = 1.3; this.scene.environmentIntensity = .85; this.look = { warm: '#fff8ef', sat: 1.06, glare: .06 }; }
    const U = this.post.U; U.uWarm.value.set(this.look.warm); U.uSat.value = this.look.sat; U.uGlare.value = this.look.glare;
    this.fill.visible = this.fill2.visible = night;
    this.stadium.setLight(night, this.sunDir, night ? new THREE.Color('#000') : new THREE.Color('#fff1dc').multiplyScalar(.62), night ? new THREE.Color('#dfe6ff').multiplyScalar(.2) : new THREE.Color('#cfdcf0').multiplyScalar(.58));
    this.envDirty = true;
  }
  bakeEnv() { // reflections and ambient light come from the real stadium around the pitch
    const hide = [...this.actors.flatMap(a => [a.body, a.hair]), this.ball, this.tee, this.blobs, this.ring, ...this.arrows, ...this.spots.flat(), this.grassFx].filter(Boolean), was = hide.map(o => o.visible); hide.forEach(o => o.visible = false);
    this.scene.environment = null; const tm = this.r.toneMapping, sh = this.sun.castShadow; this.sun.castShadow = false; this.r.toneMapping = THREE.NoToneMapping; const gain = this.skyU.uGain.value; this.skyU.uGain.value = gain * (this.night ? 1.6 : 2.3); const c = this.pmrem.fromScene(this.scene, .02, .5, 500, { size: 128, position: new THREE.Vector3(0, 4, 0) }); this.r.toneMapping = tm; this.skyU.uGain.value = gain; this.sun.castShadow = sh; this.scene.environment = c.texture; this.envRT?.dispose(); this.envRT = c; hide.forEach((o, i) => o.visible = was[i]); this.envDirty = false;
  }

  buildBall() {
    const g = new THREE.SphereGeometry(1, 36, 24); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = .096 * Math.pow(1 - y * y, .56); const l = Math.hypot(p.getX(i), p.getZ(i)) || 1; p.setXYZ(i, p.getX(i) / l * k * (l > 1e-4 ? 1 : 0), y * .145, p.getZ(i) / l * k * (l > 1e-4 ? 1 : 0)); } g.computeVertexNormals();
    const c = canvas(512, 256), x = c.getContext('2d'); x.fillStyle = '#f3f3ef'; x.fillRect(0, 0, 512, 256); for (let i = 0; i < 4; i++) { x.fillStyle = i % 2 ? '#12315f' : '#c9252d'; x.beginPath(); x.ellipse(i * 128 + 64, 0, 52, 74, 0, 0, 7); x.ellipse(i * 128 + 64, 256, 52, 74, 0, 0, 7); x.fill(); x.fillStyle = 'rgba(40,40,40,.5)'; x.fillRect(i * 128 - 1, 0, 2, 256); } x.fillStyle = '#14243f'; x.font = '700 40px "Barlow Condensed",sans-serif'; x.textAlign = 'center'; for (const k of [64, 320]) x.fillText('TEST', k, 142);
    this.ball = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: Object.assign(new THREE.CanvasTexture(c), { colorSpace: THREE.SRGBColorSpace, anisotropy: 4 }), roughness: .55 })); this.ball.castShadow = true; this.scene.add(this.ball);
    this.tee = new THREE.Mesh(new THREE.CylinderGeometry(.034, .062, .062, 20), new THREE.MeshStandardMaterial({ color: '#e8641b', roughness: .6 })); this.tee.castShadow = this.tee.receiveShadow = true; this.tee.visible = false; this.scene.add(this.tee);
  }
  buildMarkers() {
    const mk = (draw, s) => { const c = canvas(256, 256); draw(c.getContext('2d')); const m = new THREE.Mesh(new THREE.PlaneGeometry(s, s).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: Object.assign(new THREE.CanvasTexture(c), { colorSpace: THREE.SRGBColorSpace, anisotropy: 8 }), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, toneMapped: false })); m.position.y = .03; m.visible = false; m.renderOrder = 1; this.scene.add(m); return m; };
    this.ring = mk(x => { x.lineWidth = 15; x.strokeStyle = '#ffffff'; x.beginPath(); x.arc(128, 128, 100, 0, 7); x.stroke(); x.lineWidth = 34; x.strokeStyle = 'rgba(255,255,255,.18)'; x.beginPath(); x.arc(128, 128, 78, 0, 7); x.stroke(); }, 2.0);
    this.arrows = [0, 1].map(() => mk(x => { x.lineWidth = 12; x.strokeStyle = '#ffd34d'; x.setLineDash([44, 26]); x.beginPath(); x.arc(128, 128, 96, 0, 7); x.stroke(); }, 1.7));
    // light over a place on the pitch: [0] where a kick comes down, [1] where the tutorial wants you
    const g = canvas(4, 64), y = g.getContext('2d'), gr0 = y.createLinearGradient(0, 0, 0, 64); gr0.addColorStop(0, 'rgba(255,255,255,0)'); gr0.addColorStop(1, 'rgba(255,255,255,.85)'); y.fillStyle = gr0; y.fillRect(0, 0, 4, 64); const beam = new THREE.CanvasTexture(g);
    this.spots = ['#ffffff', '#ffd34d'].map(col => { const ring = mk(x => { x.lineWidth = 22; x.strokeStyle = col; x.beginPath(); x.arc(128, 128, 116, 0, 7); x.stroke(); x.globalAlpha = .22; x.fillStyle = col; x.fill(); }, 2.2), tube = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 40, 1, true).translate(0, .5, 0), new THREE.MeshBasicMaterial({ map: beam, color: col, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })); tube.visible = false; tube.renderOrder = 2; this.scene.add(tube); return [ring, tube]; });
    // soft contact shadows
    const c = canvas(64, 64), x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 2, 32, 32, 32); gr.addColorStop(0, 'rgba(0,0,0,.62)'); gr.addColorStop(.5, 'rgba(0,0,0,.24)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    this.blobs = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 64); this.blobs.frustumCulled = false; this.blobs.count = 0; this.scene.add(this.blobs);
  }
  buildFx() { // turf kicked up by boots and tackles
    const N = 160, g = new THREE.BufferGeometry(); this.fx = { p: new Float32Array(N * 3), v: new Float32Array(N * 3), life: new Float32Array(N), i: 0, N }; g.setAttribute('position', new THREE.BufferAttribute(this.fx.p, 3)); g.setAttribute('aL', new THREE.BufferAttribute(this.fx.life, 1));
    this.grassFx = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uH: { value: 600 } }, vertexShader: 'in float aL; uniform float uH; out float vL; void main() { vL = aL; vec4 p = viewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * p; gl_PointSize = aL > 0. ? uH * .045 / -p.z : 0.; }', fragmentShader: 'in float vL; void main() { vec2 q = gl_PointCoord - .5; if (abs(q.x * .8 + q.y * .5) > .13 || length(q) > .5) discard; gl_FragColor = vec4(mix(vec3(.10, .16, .04), vec3(.13, .09, .04), step(.5, fract(vL * 7.))), min(1., vL * 3.)); }' })); this.grassFx.frustumCulled = false; this.scene.add(this.grassFx);
  }
  spray(x, z, n, pow, vx = 0, vz = 0) { const f = this.fx; for (let k = 0; k < n; k++) { const i = f.i = (f.i + 1) % f.N, a = Math.random() * 6.28, s = Math.random() * pow; f.p.set([x + Math.cos(a) * .15, .04, z + Math.sin(a) * .15], i * 3); f.v.set([Math.cos(a) * s * .6 + vx * .2, 1 + Math.random() * pow, Math.sin(a) * s * .6 + vz * .2], i * 3); f.life[i] = .7 + Math.random() * .4; } }

  // ------------------------------------------------------------ squads
  clearActors() { for (const a of this.actors) { this.scene.remove(a.body, a.hair); a.geos.forEach(g => g.dispose()); a.hair.geometry.dispose(); } this.actors = []; this.mats?.forEach(m => m.dispose()); this.texs?.forEach(t => t.dispose()); this.boneTex?.dispose(); this.blobs.count = 0; }
  /** list: [{team, kit, player}], built a few per frame so the page never freezes */
  async setSquad(list, onProgress = () => {}) {
    const token = this.squadToken = {}; const n = list.length, data = new Float32Array(NB * 3 * 4 * n), bones = new THREE.DataTexture(data, NB * 3, n, THREE.RGBAFormat, THREE.FloatType); bones.needsUpdate = true;
    const pm = playerMaterials(this.A, this.noise, bones, this.q), kits = new Map(), mats = [pm.hair, pm.depth], texs = [], actors = []; let t = performance.now();
    for (let i = 0; i < n; i++) {
      const { team, kit, player } = list[i], key = team.id + kit.main; if (!kits.has(key)) { const o = kitOverlay(team, kit), num = numberAtlas(team, this.q.num), m = pm.body(kit, o, num); texs.push(o, num); mats.push(m); kits.set(key, m); }
      const b = this.A.build(player, i, { furLayers: this.q.fur }), body = new THREE.Mesh(b.body[1], kits.get(key)), hair = new THREE.Mesh(b.hair, pm.hair); body.customDepthMaterial = pm.depth; body.castShadow = body.receiveShadow = true; hair.receiveShadow = true;
      for (const m of [body, hair]) { m.frustumCulled = false; m.matrixAutoUpdate = false; m.visible = false; }
      actors.push({ player, team, body, hair, geos: b.body, rig: new Rig(b.joints), an: new Animator(this.db, (i * .37) % 1), feet: [{}, {}], was: new Float32Array(NB * 3), wasT: 1 / 60, phys: null, up: null, scale: b.scale, wear: b.wear, x: 0, z: 0, h: 0, px: 0, pz: 0, lod: 1 }); onProgress((i + 1) / n);
      if (performance.now() - t > 24) { await new Promise(r => setTimeout(r)); t = performance.now(); if (this.squadToken !== token) { actors.forEach(a => a.geos.forEach(g => g.dispose())); return false; } }
    }
    this.clearActors(); this.actors = actors; this.mats = mats; this.texs = texs; this.bones = data; this.boneTex = bones; for (const a of actors) this.scene.add(a.body, a.hair); return true;
  }

  // ------------------------------------------------------------ menu line-up and pre-match walk past the team
  /** the selected team's stars, facing the camera; shift moves them out from under the menu panel */
  showcase(dt) {
    const n = this.actors.length, port = this.aspect < .8; this.modeT += dt; const gap = .92;
    this.actors.forEach((a, i) => { const u = i - (n - 1) / 2; a.x = -u * gap; a.z = Math.abs(u) * .34; a.h = Math.PI + u * -.09; a.lod = 0; this.poseActor(a, i, { speed: 0, fwd: 1, look: { yaw: clamp(-u * 7 + Math.sin(this.modeT * .5 + i) * 7, -30, 30), pitch: 2, w: .7 } }, dt); });
    this.tee.visible = false; const w = Math.sin(this.modeT * .22) * .35; this.ball.position.set(.32, .1, -.55); this.ball.quaternion.setFromAxisAngle(V3.set(0, 0, 1), Math.PI / 2); this.ring.visible = this.arrows[0].visible = this.arrows[1].visible = false; this.spot(0); this.spot(1); this.finishActors();
    const d = port ? 9.5 * clamp(.56 / (this.room || .56), 1, 1.8) : 8.3; /* room: the share of a tall screen that the menu leaves free */ this.drive(V1.set(w, 1.5, -d), V2.set(0, port ? 1.08 : 1.03, 0), port ? 42 : 27, 6, dt);
  }
  /** a team shoulder to shoulder on halfway, the other behind it; k = who is in the middle of the shot (0 = number 1). Returns his id */
  walkPast(k0, team, m, dt) {
    const port = this.aspect < .8, X = 9.1 - k0 * 1.3; if (this.lined !== team) { this.lined = team; this.cut = true; for (const a of this.actors) a.an.first = true; }
    m.players.forEach((p, i) => { const a = this.actors[i], k = p.no - 1; const on = p.team === team; a.x = 9.1 - k * 1.3; a.z = on ? 0 : 9; a.h = Math.PI; a.lod = !on ? 2 : Math.abs(a.x - X) < 1.8 ? 0 : 1; this.poseActor(a, i, { speed: 0, fwd: 1, action: k % 4 === 3 ? null : 'anthem', at: 0, look: { yaw: clamp((a.x - X) * -9, -22, 22), pitch: 0, w: .8 } }, dt); });
    this.ball.position.set(0, .1, -2); this.tee.visible = false; this.ring.visible = this.arrows[0].visible = this.arrows[1].visible = false; this.spot(0); this.spot(1); this.finishActors(); this.drive(V1.set(X - .5, 1.66, port ? -4.3 : -3.5), V2.set(X + .1, 1.42, 0), port ? 42 : 34, 7, dt); return team * 15 + clamp(Math.round((9.1 - this.camT.x) / 1.3), 0, 14);
  }

  // ------------------------------------------------------------ per frame
  /** remember positions before a simulation step, so rendering can interpolate between steps */
  snapshot(m) { m.players.forEach((p, i) => { const a = this.actors[i]; if (a) { a.px = p.x; a.pz = p.z; } }); const b = m.ball; this.bp = [b.x, b.y, b.z]; }

  poseActor(a, i, s, dt) {
    const P = a.an.update(dt, s), R = a.rig, p = R.p; a.was.set(p); a.wasT = dt;
    if (a.up && s.action === 'getup') { // back on his feet, from however he landed
      const u = clamp(s.at / .62, 0, 1), e = u * u * (3 - 2 * u), w = clamp(s.at / .34, 0, 1), k = 1 - e; R.place(P, a.x, a.z, a.h); const hips = mixq(a.up.q, R.q[0].slice(), e); R.place(P, a.x + a.up.dx * k, a.z + a.up.dz * k, a.h, hips, a.up.l, w * w * (3 - 2 * w));
    } else { a.up = null; R.place(P, a.x, a.z, a.h); }
    // a foot on the ground stays where it is planted while the body moves over it
    for (let f = 0; f < 2; f++) {
      const t = f ? 18 : 14, k = (t + 2) * 3, F = a.feet[f], on = !s.free && a.an.contact >> f & 1 && p[1] > .6, x = p[k], z = p[k + 2];
      if (on && !F.on) { F.x = x + (F.dx || 0); F.z = z + (F.dz || 0); } F.on = on;
      if (on) { F.dx = F.x - x; F.dz = F.z - z; if (F.dx * F.dx + F.dz * F.dz > .1) { const q = .316 / Math.hypot(F.dx, F.dz); F.dx *= q; F.dz *= q; F.x = x + F.dx; F.z = z + F.dz; } } else { const q = Math.exp(-dt * 16); F.dx = (F.dx || 0) * q; F.dz = (F.dz || 0) * q; }
      if (Math.abs(F.dx) + Math.abs(F.dz) > .002) R.reach(t, x + F.dx, p[k + 1], z + F.dz);
    }
    if (s.kick) kickFeet(R, s.kick.k, s.kick.t, this.db, a.strike ||= {});
    R.write(this.bones, i); a.visible = true;
  }

  updateMatch(m, dt, alpha) {
    const cp = this.cam.position, bl = m.ball;
    this.contacts(m); const phys = []; m.players.forEach((p, i) => {
      const a = this.actors[i]; if (!a) return; const jump = Math.abs(p.x - a.px) + Math.abs(p.z - a.pz) > 2; a.x = jump ? p.x : lerp(a.px, p.x, alpha); a.z = jump ? p.z : lerp(a.pz, p.z, alpha); a.h = p.h; if (jump) { a.feet = [{}, {}]; a.an.first = true; if (Math.hypot(p.vx, p.vz) < .5) a.an.mover.stand(); }
      const v = Math.hypot(p.vx, p.vz), has = bl.held === p; let action = p.action, at = Math.min(p.at, 1);
      if ((action === 'fall' || action === 'fallL') && p.at >= 1) { action = action === 'fall' ? 'down' : 'downL'; at = 0; } else if ((action === 'dive') && p.at >= 1) { action = 'dive'; at = 1; } else if (action === 'tackle' && p.at >= 1) { action = 'prone'; at = 0; } else if (action === 'crouch' && v > 1.5) action = null;
      const kk = p.kick, kt = kk ? m.time - kk.at + (alpha - 1) * STEP : 0, kick = kk && (action === 'kick' || action === 'punt') ? { kind: kk.kind, foot: kk.foot, t: kt, k: kk } : null; if (action === 'kick' || action === 'punt') action = null;
      if (!action && has && p.fendUntil > m.time) { action = 'fend'; at = 0; }
      if (!action && m.phase === 'lineout' && has && p.no === 2) { action = 'throw'; at = 0; }
      if (action && !hasClip(action)) action = null;
      const sh = Math.sin(p.h), ch = Math.cos(p.h), down = DOWN.has(action), loose = m.phase === 'open' && !has, bx = this.ball.position.x - a.x, bz = this.ball.position.z - a.z, bd = Math.hypot(bx, bz);
      if (WEIGHTY.has(p.action) && !jump) { phys.push([p, a, i]); const d = Math.hypot(a.x - cp.x, a.z - cp.z), L = this.q.lod; a.lod = d < L[0] ? 0 : d < L[1] ? 1 : 2; return; }
      if (a.phys?.on) { a.phys.on = false; if (action === 'getup' && !jump) { const R = a.rig; a.up = { q: R.q[0].slice(), l: R.angles(), dx: R.p[0] - a.x, dz: R.p[2] - a.z }; } a.an.first = true; a.feet = [{}, {}]; }
      let by = Math.atan2(bx, bz) - p.h; by -= Math.round(by / (2 * Math.PI)) * 2 * Math.PI; const away = Math.abs(by) > 2.1; // too far behind him to see: look where he is going
      const s = { vx: down ? 0 : p.vx * ch - p.vz * sh, vz: down ? 0 : p.vx * sh + p.vz * ch, turn: p.turn || 0, free: down || LEAPS.has(action), action, at, kick, carry: has && !action && !kick ? (v > 7.2 && m.time - (p.gotAt || 0) > .5 ? 1 : 2) : 0, ready: p.ready && loose && !kick && p.team !== m.poss, tired: p.stam < .5 && v < .5, lean: kick ? 0 : clamp((p.turn || 0) * v * 3.2, -16, 16) * -1,
        look: down || (has && !kick) || LOOKS.has(action) || (kick && kt < .14) ? null : { yaw: away ? 0 : by * 57.3, pitch: away ? 0 : clamp(Math.atan2(this.ball.position.y - 1.65, Math.max(bd, 1)) * 57.3, -40, 40), w: (away ? .3 : .85) * (kick ? clamp((kt - .14) / .3, 0, 1) : 1) } };
      this.poseActor(a, i, s, dt);
      const d = Math.hypot(a.x - cp.x, a.z - cp.z), L = this.q.lod; a.lod = d < L[0] ? 0 : d < L[1] ? 1 : 2; if (v > 7.5 && Math.random() < dt * 2.2) this.spray(a.x, a.z, 1, 1.5, -p.vx, -p.vz);
    });
    this.physics(m, phys, dt); this.placeBall(m, alpha, dt); this.placeMarkers(m, dt); this.finishActors(dt);
  }

  /** remember who has just hit whom */
  contacts(m) { const t = m.tackle; if (t && t !== this.hit?.t && m.phase === 'tackled') this.hit = { t, c: t.c.id, d: t.d.id, at: m.time }; else if (this.hit && m.time - this.hit.at > 6) this.hit = null; }
  /** men in contact are bodies with weight, not animations */
  physics(m, list, dt) {
    const H = this.hit, live = list.map(([p, a]) => a.phys?.on ? a.phys : null).filter(Boolean);
    for (const [p, a] of list) {
      if (a.phys?.on) continue; const b = a.phys ||= new Body(a.rig), c = H && H.d === p.id ? this.actors[H.c] : null, sh = Math.sin(p.h), ch = Math.cos(p.h);
      let push = [0, 0, 0]; if (p.action === 'tackle') { const t = c ? [c.x - a.x, c.z - a.z] : [sh, ch], l = Math.hypot(...t) || 1; push = [t[0] / l * (c ? 2 : 1.6), c ? .3 : 1, t[1] / l * (c ? 2 : 1.6)]; }
      const dive = p.action === 'dive', lean = dive ? 3.6 : p.action === 'tackle' ? c ? 1.2 : 2.6 : 0; if (dive) push = [sh * .6, 1.5, ch * .6];
      b.start(a.was, a.wasT || 1 / 60, push, lean ? [ch * lean, 0, -sh * lean] : null, c || p.action === 'fall' || p.action === 'fallL' ? p.action === 'tackle' ? .5 : .84 : 0); if (a.wear) { a.wear.array[0] = Math.min(1, a.wear.array[0] + .16); a.wear.needsUpdate = true; } /* every fall leaves its mark on the kit */ b.dive = dive; b.tackler = p.action === 'tackle'; b.grip = b.thump = null; live.push(b);
    }
    const D = H && this.actors[H.d], C = H && this.actors[H.c], d = D?.phys, c = C?.phys;
    if (d?.on && c?.on) { // the tackler's shoulder goes in at the waist and his arms close behind it
      d.hold.length = 0; const x = d.x, y = c.x, t = d.t, gap = i => Math.hypot(x[i * 3] - y[0], x[i * 3 + 2] - y[2]);
      if (!d.grip) { const u = [y[0] - x[0], y[2] - x[2]], l = Math.hypot(...u) || 1; d.grip = { u: [u[0] / l, u[1] / l], s: gap(7) < gap(11) ? 7 : 11 }; }
      if (t < 1.4) { const k = clamp(t / .16, .1, 1), g = d.grip, low = y[1] < .4; d.hold.push({ i: g.s, j: 0, body: c, r: .2, k: .42 * k }); for (const [h, s] of [[9, 1], [13, -1]]) d.hold.push({ i: h, j: low ? (s > 0 ? 14 : 18) : 0, body: c, off: low ? null : [g.u[0] * .17 + g.u[1] * s * .13, -.06, g.u[1] * .17 - g.u[0] * s * .13], r: .09, k: .2 * k }); }
    }
    const b = m.ball;
    for (const [p, a, i] of list) {
      const q = a.phys, lies = !q.tackler, present = !q.dive && lies && (b.mode === 'ground' || q.t > 1);
      if (lies) { q.hold.length = 0; if (present && b.mode === 'ground' && q.t < 2.4 && Math.hypot(b.x - q.x[0], b.z - q.x[2]) < 1.5) for (const [h, s] of [[9, .07], [13, -.07]]) q.hold.push({ i: h, at: [b.x + s, .14, b.z], r: .1, k: .06 }); }
      const off = lies && m.tackle?.c === p && m.tackle.off, ot = off ? m.time - off.at : 9; if (ot < .28) { // an offload: both arms go out to the man beside him, and stay out as the ball leaves
        const T = this.actors[off.q.id], dx = T.x - q.x[6], dz = T.z - q.x[8], l = Math.hypot(dx, dz) || 1, r = .62, at = [q.x[6] + dx / l * r, Math.max(.35, q.x[7] + .12), q.x[8] + dz / l * r]; for (const h of [9, 13]) q.hold.push({ i: h, at, r: .11, k: .3 }); }
      const P = q.dive ? TONE.dive : lies ? present ? TONE.present : TONE.carrier : q.t < 1.35 ? TONE.tackler : TONE.spent, rest = clamp((q.t - (q.prop ? .8 : .55)) / .6, 0, 1), tone = lerp(lies ? .5 : .7, .07, rest); // spent: limbs go slack
      q.step(dt, P, tone, { x: a.x, z: a.z, k: q.dive ? .006 : lies ? .02 : .004 }, live); a.rig.write(this.bones, i); a.visible = true;
      if (q.t < 1.3 && q.x[1] < .35 && !q.thump) { q.thump = true; this.spray(q.x[0], q.x[2], 9, 2.4, p.vx, p.vz); }
    }
  }

  finishActors() {
    const M = new THREE.Matrix4(); let n = 0; for (const a of this.actors) { a.body.visible = a.hair.visible = !!a.visible; if (!a.visible) continue; if (a.body.geometry !== a.geos[a.lod]) a.body.geometry = a.geos[a.lod]; const j = a.rig.p; // one blob under the body, one under each foot
      const hip = j[1]; for (const [k, s] of hip < .55 ? [[2, 1.5]] : [[17, .62], [21, .62]]) { const y = j[k * 3 + 1], sc = s * (hip < .55 ? 1 : clamp(1.1 - y * 1.6, .25, 1)); M.makeScale(sc, 1, sc * (hip < .55 ? 1 : 1.25)).setPosition(j[k * 3], .015, j[k * 3 + 2]); this.blobs.setMatrixAt(n++, M); } }
    this.blobs.count = Math.min(n, 64); this.blobs.instanceMatrix.needsUpdate = true; if (this.boneTex) this.boneTex.needsUpdate = true;
  }

  placeBall(m, alpha, dt) {
    const b = m.ball, B = this.ball, h = b.held && this.actors[b.held.id]; let x, y, z; B.visible = true; const tee = m.phase === 'goalkick' && m.kick; this.tee.visible = !!tee; if (tee) this.tee.position.set(tee.x, .031, tee.z);
    if (h) {
      const R = h.rig, two = h.an.last || !(Math.hypot(b.held.vx, b.held.vz) > 7.2 && m.time - (b.held.gotAt || 0) > .5), p1 = R.point(9, 0, -.09, .04, V1), p2 = R.point(13, 0, -.09, .04, V2);
      if (two) { x = (p1.x + p2.x) / 2; y = (p1.y + p2.y) / 2; z = (p1.z + p2.z) / 2; Q1.setFromUnitVectors(UP, V3.set(p1.x - p2.x, p1.y - p2.y, p1.z - p2.z).normalize()); }
      else { const e = R.point(12, 0, 0, 0, V1); V3.set(p2.x - e.x, p2.y - e.y, p2.z - e.z).normalize(); Q1.setFromUnitVectors(UP, V3); const c = R.point(3, -.05, -.02, .17, V4); x = lerp(e.x, p2.x, .72); y = lerp(e.y, p2.y, .72); z = lerp(e.z, p2.z, .72); x = lerp(x, c.x, .28); y = lerp(y, c.y, .28); z = lerp(z, c.z, .28); }
      if (b.held.kick) { const v = axis(b.held.kick.kind, b.held.h); Q1.setFromUnitVectors(UP, V3.set(...v)); } // turned in the hands, ready to be dropped
      B.quaternion.slerp(Q1, 1 - Math.exp(-dt * (b.held.kick ? 12 : 30))); B.position.set(x, Math.max(y, .1), z); this.ballBlend = 1; this.let = null;
    } else {
      x = lerp(this.bp[0], b.x, alpha); y = lerp(this.bp[1], b.y, alpha); z = lerp(this.bp[2], b.z, alpha); if (Math.abs(x - b.x) + Math.abs(z - b.z) > 3) { x = b.x; y = b.y; z = b.z; }
      const K = b.mode === 'drop' && m.players.find(p => p.kick && !p.kick.struck)?.kick; // falling from where his hands really were to the boot
      if (K) { const t = m.time - K.at + (alpha - 1) * STEP, o = this.let ||= { x: B.position.x - x, y: B.position.y - y, z: B.position.z - z, t }, e = 1 - clamp((t - o.t) / -o.t, 0, 1), w = K.kind === 'drop' ? Math.min(1, e * 1.3) : e; B.position.set(x + o.x * w, Math.max(y + o.y * w, .1), z + o.z * w); V3.set(...axis(K.kind, K.h)); B.quaternion.slerp(Q1.setFromUnitVectors(UP, V3), 1 - Math.exp(-dt * 14)); this.ballBlend = 0; return; }
      // ease out of the hands at release
      this.ballBlend = Math.max(0, (this.ballBlend || 0) - dt * 7); const k = this.ballBlend; if (b.mode === 'pass' || b.mode === 'throw' || b.mode === 'kick') { x = lerp(x, B.position.x, k * .8); y = lerp(y, B.position.y, k * .8); z = lerp(z, B.position.z, k * .8); }
      B.position.set(x, Math.max(y, .1), z);
      if (b.mode === 'pass' || b.mode === 'throw') { V3.set(b.vx, 0, b.vz).normalize(); Q1.setFromUnitVectors(UP, V3); Q2.setFromAxisAngle(UP, b.spin); B.quaternion.copy(Q1).multiply(Q2); }
      else if (b.mode === 'tee') { const h = m.kick?.face || 0; V3.set(...axis('place', h)); B.quaternion.setFromUnitVectors(UP, V3); this.off = null; }
      else if ((b.mode === 'kick' || b.mode === 'goal') && b.style) { // off the boot: a punt spirals along its flight, a place or drop kick turns over end on end
        const h = Math.atan2(b.vx, b.vz); if (this.off?.style !== b.style || b.spin < this.off.s) this.off = { style: b.style, s: b.spin }; const a = (b.spin - this.off.s) * (b.style === 'punt' ? 2.2 : 1.3);
        if (b.style === 'punt') { V3.set(b.vx, b.vy * .8, b.vz).normalize(); Q1.setFromUnitVectors(UP, V3); B.quaternion.slerp(Q1.multiply(Q2.setFromAxisAngle(UP, a)), a < 1.5 ? .35 : 1); }
        else { V3.set(...axis('place', h)); Q1.setFromUnitVectors(UP, V3); B.quaternion.setFromAxisAngle(V3.set(-Math.cos(h), 0, Math.sin(h)), a).multiply(Q1); }
      }
      else if (b.mode === 'ground') { Q1.setFromAxisAngle(V3.set(1, 0, .2).normalize(), Math.PI / 2); B.quaternion.slerp(Q1, .3); }
      else B.quaternion.setFromAxisAngle(V3.set(1, .1, 0).normalize(), b.spin);
    }
  }

  spot(i, p, h) { const [r, t] = this.spots[i]; r.visible = t.visible = !!p; if (!p) return; r.position.x = t.position.x = p.x; r.position.z = t.position.z = p.z; r.scale.setScalar(p.r); t.scale.set(p.r, h, p.r); }
  placeMarkers(m, dt) {
    const c = m.control && !['try', 'halftime', 'fulltime', 'goalkick', 'scrum', 'kickoff'].includes(m.phase) ? this.actors[m.control.id] : null, R = this.ring; R.visible = !!c; if (c) { R.position.x = c.x; R.position.z = c.z; const s = 1 + Math.sin(performance.now() / 180) * .04; R.scale.setScalar(s); }
    const b = m.ball, land = m.aim || (b.mode === 'kick' && b.kick ? b.land : null); this.spot(0, land && m.phase !== 'goalkick' ? { x: land.x, z: land.z, r: 2.1 } : null, 4); this.spot(1, m.mark, 4.2);
    const T = m.targets(); this.targets = T; T.forEach((t, i) => { const a = t && this.actors[t.id], o = this.arrows[i]; o.visible = !!a; if (a) { o.position.x = a.x; o.position.z = a.z; o.rotation.y += dt * (i ? -1.6 : 1.6); } });
  }

  // ------------------------------------------------------------ cameras (always looking up-field from behind the user's team)
  setMode(mode) { if (this.mode !== mode) { this.mode = mode; this.modeT = 0; this.cut = true; } }
  matchCamera(m, dt) {
    this.modeT += dt; const b = this.ball.position, port = this.aspect < .8, P = this.wantP ||= new THREE.Vector3(), T = this.wantT ||= new THREE.Vector3(); let fov = port ? 58 : this.h < 500 ? 37 : 41, k = 3.6, back = port ? 12.5 : this.h < 500 ? 10.2 : 10.8, up = port ? 6.4 : 4.3;
    const att = m.poss === 0, held = m.ball.held; let fz = b.z, fx = b.x;
    if (m.phase === 'goalkick') {
      const K = m.kick, a = K.face, d = m.dir(K.team), s = Math.sin(a), c = Math.cos(a), fly = (m.ball.mode === 'goal' && K.t > 1.6) || K.done;
      const e = K.locked ? clamp(K.t / .9, 0, 1) : 0, in_ = e * e * (3 - 2 * e); // the camera comes in behind the kicker as he runs up, so the strike is seen from close by
      if (d > 0) { const bk = lerp(11.4, port ? 5.6 : 5.2, in_), rt = lerp(.3, port ? -.35 : -1.0, in_); P.set(K.x - s * bk + c * rt, lerp(3.6, 1.75, in_), K.z - c * bk - s * rt); T.set(lerp(lerp(K.x, 0, .5), K.x + s * 8, in_), lerp(port ? 3.2 : 2.2, port ? 1.5 : 1.0, in_), lerp(lerp(K.z, 50, .5), K.z + c * 8, in_)); fov = lerp(port ? 60 : 38, port ? 58 : 40, in_); if (fly) { T.set(b.x * .8, clamp(b.y * .7, 3, 9), 50); } }
      else { P.set(clamp(K.x * .35, -9, 9), 5.2, -58.5); T.set(K.x * .8, 2.2, K.z); fov = lerp(port ? 62 : 40, port ? 34 : 20, in_); if (fly) fov = port ? 62 : 40; if (fly) T.set(lerp(K.x, b.x, .6), clamp(b.y * .6, 2, 7), Math.max(b.z, -46)); } k = K.locked && !fly ? 6 : 2.6;
      if (K.back) { // the kick is over: a wide shot while both sides walk back
        if (d > 0) { if (!this.wide) { this.wide = true; this.cut = true; } P.set(K.x * .45, port ? 7.5 : 5.6, K.z - (port ? 27 : 25)); T.set(K.x * .4, 1, K.z + 4); fov = port ? 60 : 38; } else { T.set(K.x * .4, 1.5, -26); fov = port ? 62 : 42; k = 1.6; }
      } else this.wide = false;
    } else if (m.phase === 'try') {
      const s = m.scorer, t = m.pt, d = m.dir(s.team), side = s.x > 0 ? -1 : 1, face = t > 2.3; // first from behind the dive, then the scorer's face
      if (face !== this.faceCut) { this.faceCut = face; this.cut = true; }
      if (!face) { const zb = Math.abs(s.x) < 9 && d > 0 ? Math.max(s.z - 6, 51) : s.z - 6; P.set(s.x + side * (3.2 + t * .5), 1.8 + t * .15, d > 0 ? zb : s.z - 8.5); T.set(s.x, .9, s.z + .3); fov = port ? 60 : 38; }
      else { const h = this.actors[s.id].h, a = h + side * .45, r = (port ? 3.9 : 3.3) + (t - 2.3) * .12; P.set(s.x + Math.sin(a) * r, 1.62, s.z + Math.cos(a) * r); T.set(s.x - Math.cos(a) * (port ? 0 : .55), 1.38, s.z + Math.sin(a) * (port ? 0 : .55)); fov = port ? 44 : 32; }
      k = 4;
    } else {
      const kp = m.players.find(p => p.team === 0 && p.kick && m.time - p.kick.at < .34); // stay with the kicker until his boot has gone through the ball, then follow the kick
      if (kp && m.phase !== 'kickoff' && m.phase !== 'dropout') { back = port ? 9.6 : 8.4; up = port ? 4.2 : 3; fz = kp.z; fx = lerp(kp.x, kp.kick.c.x, .5); k = 4.5; }
      else if (m.phase === 'kickoff' || m.phase === 'dropout') { const own = m.kickTeam === 0; back = own ? port ? 10.5 : 9 : 17; up = own ? port ? 3.8 : 2.9 : 5.8; if (own) { fz = m.kicker?.kick ? m.kicker.kick.c.z : m.phase === 'kickoff' ? 0 : -28; fx = 0; } else fz = Math.min(fz, 0) - 6; }
      else if (m.ball.mode === 'kick') { back = 15; up = 6.4; fz = lerp(b.z, m.ball.land?.z ?? b.z, .45); fx = lerp(b.x, m.ball.land?.x ?? b.x, .45); }
      else if (m.phase === 'scrum' || m.phase === 'lineout') { const l = m.phase === 'lineout'; back = !l ? 12.5 : port ? 14.8 : 11.4; up = !l ? 5.2 : port ? 5.9 : 4.9; fx = m.spot.x * (l ? .74 : .95) - (l && !port && m.spot.x < 0 ? 3.2 : 0); /* clear of the buttons on the right */ fz = m.spot.z; k = 2.4; }
      else if (!att) { back = port ? 16 : 15; up = port ? 7 : 5.8; } else if (held && Math.hypot(held.vx, held.vz) > 8) { fov += 3; back -= .8; }
      if (['ruck', 'base', 'tackled'].includes(m.phase)) { k = 2.6; back += 1; up += .5; }
      const lx = clamp(fx * (port ? .93 : .84), -31, 31); P.set(lx, up, Math.max(fz - back, -67)); T.set(lerp(lx, fx, .55), port ? .6 : 1.1, fz + (port ? 6 : 6.5));
      if (P.z <= -66.9) P.y += clamp(back - (fz + 67), 0, 9) * .5;
    }
    this.drive(P, T, fov, k, dt);
    if (!['ruck', 'base', 'tackled', 'open', 'try', 'goalkick'].includes(m.phase) && this.lastPhase !== m.phase && ['goalkick', 'try'].includes(this.lastPhase)) this.cut = true; if (m.phase === 'goalkick' && this.lastPhase !== 'goalkick') this.cut = true; if (['kickoff', 'dropout', 'touchkick', 'scrum', 'lineout'].includes(m.phase) && this.lastPhase !== m.phase) this.cut = true; this.lastPhase = m.phase;
  }
  drive(P, T, fov, k, dt) {
    if (this.cut) { this.camP.copy(P); this.camT.copy(T); this.fov = fov; this.cut = false; } else { const c = this.camP, t = this.camT; c.x = damp(c.x, P.x, k * .8, dt); c.y = damp(c.y, P.y, k * .6, dt); c.z = damp(c.z, P.z, k, dt); t.x = damp(t.x, T.x, k, dt); t.y = damp(t.y, T.y, k, dt); t.z = damp(t.z, T.z, k * 1.1, dt); this.fov = damp(this.fov, fov, 2, dt); }
    this.shake = Math.max(0, this.shake - dt * 2.4); const s = this.shake * this.shake * .12, n = performance.now() / 1000; this.cam.position.copy(this.camP); this.cam.position.x += Math.sin(n * 47) * s + Math.sin(n * .8) * .02; this.cam.position.y += Math.sin(n * 39 + 1) * s + Math.sin(n * 1.1) * .015; this.cam.lookAt(this.camT); if (Math.abs(this.cam.fov - this.fov) > .01) { this.cam.fov = this.fov; this.cam.updateProjectionMatrix(); }
  }

  /** keep the shadow map tight on what the camera sees */
  fitShadow(focus, r) { const low = this.quality === 'low'; if (low && r > 14) r *= .72; /* fewer texels: spend them near the ball so legs still cast */ this.sun.shadow.radius = r < 14 ? 4 : low ? .8 : 1.5; const s = this.sun, c = s.shadow.camera, texel = 2 * r / this.q.shadow, x = Math.round(focus.x / texel) * texel, z = Math.round(focus.z / texel) * texel; s.target.position.set(x, 0, z); s.target.updateMatrixWorld(); s.position.copy(this.sunDir).multiplyScalar(60).add(s.target.position); if (c.right !== r) { c.left = -r; c.right = r; c.top = r; c.bottom = -r; c.near = 5; c.far = 110; c.updateProjectionMatrix(); } }

  render(dt, excite = .1) {
    const f = this.fx; let any = false; for (let i = 0; i < f.N; i++) if (f.life[i] > 0) { any = true; f.life[i] -= dt; f.v[i * 3 + 1] -= 9.8 * dt; for (let k = 0; k < 3; k++) f.p[i * 3 + k] += f.v[i * 3 + k] * dt; if (f.p[i * 3 + 1] < .01) { f.p[i * 3 + 1] = .01; f.v.fill(0, i * 3, i * 3 + 3); } } this.grassFx.visible = any; if (any) { this.grassFx.geometry.attributes.position.needsUpdate = true; this.grassFx.geometry.attributes.aL.needsUpdate = true; }
    this.db.budget = 6; if (this.envDirty) this.bakeEnv(); this.stadium.update(dt, this.cam, excite); this.r.info.reset(); const F = this.focus, d = this.camP.distanceTo(this.camT), close = clamp((13 - d) / 6, 0, 1); /* a long lens on a close-up throws the stands further out of focus */ F[0] = lerp(48, d + 2.5, close); F[1] = lerp(120, d + 28, close); F[4] = lerp(.42, 1, close);
    if (this.post.ok) this.post.render(this.scene, this.cam, F, dt); else this.r.render(this.scene, this.cam); this.frames++;
  }
  /** lower or raise internal resolution to hold the frame rate */
  adapt(dt) {
    this.avg = this.avg ? this.avg * .95 + dt * .05 : dt; if ((this.nAdapt = (this.nAdapt || 0) + 1) < 45) return; this.nAdapt = 0; const fps = 1 / this.avg; let s = this.scale; if (this.held > 0) { this.held--; return; }
    if (this.dropped && fps < this.dropped * 1.03) { if (++this.vain >= 2) { s = 1; this.vain = 0; this.dropped = 0; this.held = 40; } } else this.vain = 0; // fewer pixels did not help: something else is the limit, so keep the picture sharp
    if (this.held > 0) ; else if (fps < 50) { this.dropped = s > .56 ? fps : 0; s = Math.max(.55, s * (fps < 35 ? .84 : .93)); } else { this.dropped = 0; if (fps > 57.5) s = Math.min(1, s * 1.04); } if (Math.abs(s - this.scale) > .015) { this.scale = s; this.resize(); }
  }
  /** move the picture off-centre (fractions of the screen) so panels do not cover it */
  setShift(x, y) { this.shift = [x, y]; this.applyShift(); }
  applyShift() { const [x, y] = this.shift || [0, 0]; if (x || y) this.cam.setViewOffset(this.w, this.h, -x * this.w, -y * this.h, this.w, this.h); else this.cam.clearViewOffset(); }
  resize() { const e = this.r.domElement, w = e.clientWidth || innerWidth, h = e.clientHeight || innerHeight; this.aspect = w / h; const pr = Math.min(devicePixelRatio || 1, this.q.dpr); this.r.setPixelRatio(this.post.ok ? pr : pr * this.scale); this.r.setSize(w, h, false); if (this.post.ok) this.post.setSize(Math.floor(w * pr), Math.floor(h * pr), this.scale); this.cam.aspect = this.aspect; this.cam.updateProjectionMatrix(); this.w = w; this.h = h; this.applyShift(); if (this.grassFx) this.grassFx.material.uniforms.uH.value = h * this.r.getPixelRatio() * (this.post.ok ? this.scale : 1); }
  /** world point to CSS pixels, or null when behind the camera */
  project(x, y, z) { V3.set(x, y, z).project(this.cam); return V3.z > 1 ? null : { x: (V3.x + 1) / 2 * this.w, y: (1 - V3.y) / 2 * this.h }; }
  headOf(id) { const a = this.actors[id]; if (!a) return null; const j = a.rig.p; return this.project(j[15], j[16] + .34, j[17]); }
}
const WEIGHTY = new Set(['fall', 'fallL', 'tackle', 'dive']), DOWN = new Set(['fall', 'fallL', 'down', 'downL', 'prone', 'dive', 'getup', 'scrum', 'ruck']), LEAPS = new Set(['jump', 'tackle']), LOOKS = new Set(['passL', 'passR', 'kick', 'punt', 'throw', 'tackle', 'cheer', 'fist', 'anthem']);
const V1 = new THREE.Vector3(), V2 = new THREE.Vector3(), V3 = new THREE.Vector3(), V4 = new THREE.Vector3(), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
