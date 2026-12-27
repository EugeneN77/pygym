import * as THREE from 'three';
import { CONFIG, QUALITY, applyOverrides } from './config.js';
import { RNG, noise3, smooth, damp } from './core/rng.js';
import { bakeTextures } from './render/textures.js';
import { buildMaterials, U } from './render/materials.js';
import { buildSky, sunDirection } from './render/sky.js';
import { Pipeline } from './render/pipeline.js';
import { World } from './world/world.js';
import { Hero, STATES } from './hero/hero.js';
import { CameraRig } from './game/camera.js';
import { Input } from './game/input.js';
import { Audio } from './game/audio.js';
import { UI } from './game/ui.js';

applyOverrides(location.search);
const params = new URLSearchParams(location.search), AUTO = params.has('auto');     // auto = scripted capture, no RAF
const Q = QUALITY[CONFIG.quality], canvas = document.getElementById('view');
let renderer, scene, camera, sun, heroSun, mats, sky, pipe, world, hero, rig, input, ui, title = true, time = 0, last = 0, busy = false, demo = null, frames = 0;
const audio = new Audio(), info = { calls: 0, tris: 0, ms: 0, cpu: 0 };
const frame = () => new Promise((r) => { let done = false; const f = () => { if (!done) { done = true; r(); } }; requestAnimationFrame(f); setTimeout(f, 60); });   // hidden tabs get no RAF

async function boot() {
  ui = new UI({ begin, rebuild, reseed, demo: setDemo });
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false }); }
  catch { ui.progress('This scene needs WebGL 2. Turn on hardware acceleration, or try a current Chrome, Edge, Firefox or Safari.', 0); return; }
  renderer.setPixelRatio(1); renderer.info.autoReset = false; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.NoToneMapping;
  scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(CONFIG.controls.fov, 1, 0.1, 900);
  await tick('Weathering stone, bark and steel', 0.05); const tex = bakeTextures(renderer, CONFIG.seed); U.uNoise.value = tex.noise.map;

  const L = CONFIG.light, d = sunDirection(); U.uSunDir.value.copy(d); U.uSunCol.value.fromArray(L.sunColor).multiplyScalar(L.sunIntensity);
  sky = buildSky(renderer); scene.add(sky.dome); scene.environment = sky.env; scene.environmentIntensity = L.ambientIntensity * 1.5; scene.add(new THREE.HemisphereLight(0x9fb8b4, 0x2a2a18, L.ambientIntensity * 1.1));
  const light = (color, size, map, near, far) => { const l = new THREE.DirectionalLight(color, L.sunIntensity); l.castShadow = true; l.shadow.mapSize.set(map, map); const c = l.shadow.camera; c.left = c.bottom = -size; c.right = c.top = size; c.near = near; c.far = far; scene.add(l, l.target); return l; };
  sun = light(new THREE.Color(...L.sunColor), 92, Q.shadow, 10, 330); sun.position.copy(d).multiplyScalar(170).add(new THREE.Vector3(0, 8, -8)); sun.target.position.set(0, 8, -8); sun.shadow.autoUpdate = false; sun.shadow.normalBias = 0.05; sun.shadow.bias = -0.0002; sun.shadow.radius = 1.6;
  heroSun = light(0x000000, 2.6, 1024, 0.5, 26); heroSun.shadow.camera.layers.set(1); heroSun.shadow.normalBias = 0.012; heroSun.shadow.bias = -0.0008; heroSun.shadow.radius = 1.8;    // black light: contributes only its shadow map

  mats = buildMaterials(tex); await construct(); pipe = new Pipeline(renderer, { sun }); resize(); addEventListener('resize', resize);
  input = new Input(canvas, { key, look: (x, y) => { if (!title) { if (rig.view) rig.view = 0; rig.rotate(x, y); } }, attack: () => !title && hero.act('attack'), any: () => { if (title && !ui.begin.hidden) begin(); audio.start(); } });
  renderFrame(1 / 60); ui.ready(); window.CRYDON.ready = true; if (!AUTO) requestAnimationFrame(loop);
}
const tick = async (t, k) => { ui.progress(t, k); if (!AUTO) await frame(); };

async function construct() {
  sun.visible = heroSun.visible = true; world = await new World().build(renderer, scene, mats, sun, tick);
  await tick('Waking Crydon', 0.92); hero = new Hero(new RNG(CONFIG.seed).fork('hero'), mats, scene, world); hero.spawn(0.6, world.S.court.z1 - 7); rig = new CameraRig(camera, world, world.S); rig.snap(hero); hero.on(onHero); world.fires.update(0, 1, hero.pos); ui.setMarks(5, 0);
}
async function rebuild() {
  if (busy) return; busy = true; ui.title.classList.remove('gone'); ui.load.hidden = false; ui.begin.hidden = true; document.body.classList.add('building'); await tick('Unmaking', 0.05);
  for (const m of [...hero.meshes, hero.cape.mesh]) { m.geometry.dispose(); m.skeleton.dispose(); } scene.remove(hero.root, hero.cape.mesh); world.dispose(); const was = rig.view; setDemo(null); await construct(); rig.view = was; ui.seed.value = CONFIG.seed; ui.dirty.hidden = true; document.body.classList.remove('building'); ui.load.hidden = true; ui.status.textContent = '';
  if (!title) { ui.title.classList.add('gone'); ui.say(`Seed ${CONFIG.seed}`); } else ui.ready(); busy = false; last = performance.now();
}
function reseed() { CONFIG.seed = 1 + Math.floor(Math.random() * 99999); return rebuild(); }
function begin() { if (!title || busy) return; title = false; ui.enter(); audio.start(); rig.snap(hero); rig.yaw = hero.yaw; ui.say('Find the cold braziers'); canvas.focus(); }

const VIEW_KEYS = { Digit1: 1, Digit2: 2, Digit3: 3, Digit4: 4, Digit5: 5, Digit0: 0, Escape: 0 };
function key(c, e) {
  if (c === 'Tab') { e.preventDefault(); ui.toggle(); return; } if (title) { if (c === 'Enter' || c === 'Space') begin(); return; } if (c in VIEW_KEYS) { rig.view = VIEW_KEYS[c]; if (rig.view) ui.say(rig.views[rig.view].n, false, 2200); return; }
  if (['KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(c)) { rig.view = 0; if (demo) setDemo(null); }
  switch (c) { case 'Space': hero.act('roll'); break; case 'KeyJ': hero.act('attack'); break; case 'KeyH': hero.act('hit'); break; case 'KeyX': hero.act('death'); break; case 'KeyV': hero.act('victory'); break; case 'KeyE': kindle(); break; case 'KeyR': reseed(); break; case 'KeyM': ui.say(audio.toggle() ? 'Sound off' : 'Sound on', false, 1200); break; case 'F3': case 'Backquote': e.preventDefault(); ui.stats.hidden = !ui.stats.hidden; break; case 'KeyP': document.body.classList.toggle('photo'); break; }
}
let pending = null; function kindle() { const f = world.fires.nearestCold(hero.pos); if (!f || !hero.can('kindle')) return; pending = f; hero.yaw = Math.atan2(f.x - hero.pos.x, f.z - hero.pos.z); hero.act('kindle'); }
function onHero(e, d) {
  const w = world.flood; switch (e) {
    case 'step': audio.play('step', d.wet); if (d.wet) w.drop(d.x, d.z, 0.42, d.run ? -0.075 : -0.045); break; case 'wade': if (frames % 2 === 0) w.drop(d.x, d.z, 0.36, -0.012 * Math.min(d.k, 4)); break; case 'cut': w.drop(d.x, d.z, 0.4, -0.04); break; case 'swing': audio.play('swing'); break;
    case 'slam': { audio.play('slam'); rig.shake = 1; const p = hero.tip.getWorldPosition(new THREE.Vector3()); w.drop(p.x, p.z, 1.0, -0.20); break; } case 'start': if (d === 'roll') { audio.play('roll'); w.drop(hero.pos.x, hero.pos.z, 0.9, -0.06); } if (d === 'hit') { audio.play('hit'); rig.shake = 0.7; hurt = 1; } break; case 'fall': audio.play('fall'); w.drop(hero.pos.x, hero.pos.z, 1.2, -0.12); break;
    case 'touch': if (pending) { world.fires.kindle(pending); pending = null; audio.play('kindle'); const left = world.fires.remaining; ui.setMarks(5, 5 - left); if (left) ui.say(`${left} cold`, false, 2600); else { ui.say('The vigil is kept', true, 7000); audio.play('vigil'); setTimeout(() => hero.act('victory'), 1600); } } break; }
}
let hurt = 0;

/** Animation review: play one state in place, or walk through all of them in order. */
function setDemo(s) { demo = s ? { all: s === '*', i: 0, t: 0, s: s === '*' ? STATES[0] : s } : null; hero.demo = demo; if (!demo) { if (hero.state !== 'idle') hero.anim.play('idle', { blend: 0.4 }); return; } if (title) begin(); hero.anim.play(demo.s); ui.say(demo.s, false, 1600); }
function stepDemo(dt) { if (!demo) return; demo.t += dt; const c = hero.clips[demo.s], hold = c.loop ? 2.4 : c.dur + 0.25; if (demo.t < hold) return; demo.t = 0; if (demo.all) { demo.i = (demo.i + 1) % STATES.length; demo.s = STATES[demo.i]; ui.say(demo.s, false, 1600); } hero.anim.play(demo.s, demo.all ? {} : { blend: 0.3 }); }

function simulate(dt) {
  time += dt; frames++; U.uTime.value = time; const k = !title && !demo ? input?.read(rig.yaw, dt) : null; hero.update(dt, k ?? { x: 0, z: 0, run: false, block: false }); stepDemo(dt);
  const f = !title && world.fires.nearestCold(hero.pos); world.fires.hot = f || null; ui.setPrompt(f && hero.state !== 'kindle' ? 'E   Kindle' : null); hurt = Math.max(0, hurt - dt * 1.6);
}
function renderFrame(dt) {
  rig.update(dt, hero, title); const w = canvas.width, h = canvas.height; camera.aspect = w / h; camera.updateProjectionMatrix(); sky.dome.position.setFromMatrixPosition(camera.matrixWorld); renderer.info.reset(); world.update(camera, dt, time, title || rig.view ? camera.position : hero.pos);
  heroSun.target.position.copy(hero.pos).y += 0.9; heroSun.position.copy(U.uSunDir.value).multiplyScalar(12).add(heroSun.target.position); heroSun.target.updateMatrixWorld(); heroSun.updateMatrixWorld();
  for (const p of [world.weather.fireflies, world.fires.embers]) p.material.uniforms.uH.value = pipe ? pipe.main.height : h; world.flood.step(renderer, dt); fr.setFromProjectionMatrix(pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); if (sun.shadow.map && fr.intersectsBox(world.box)) world.flood.reflect(renderer, scene, camera, w, h, sun, world.hideInReflection);
  if (!pipe) return; const cp = camera.position, S = world.S, inside = smooth(1.5, -7, cp.z) * smooth(S.aisleX + 1, S.aisleX - 2, Math.abs(cp.x)) * smooth(26, 16, cp.y), want = 1 + (CONFIG.light.interiorAdaptation - 1) * inside; pipe.adaptation = pipe.adaptation && !rig.view ? damp(pipe.adaptation, want, 1.6, dt) : want; pipe.comp.uniforms.uHurt.value = hurt; pipe.render(scene, camera); info.calls = renderer.info.render.calls; info.tris = renderer.info.render.triangles; audio.update(U.uWind.value.w, CONFIG.weather.rain, hero.pos.z < 0 && Math.abs(hero.pos.x) < world.S.aisleX);
}
const fr = new THREE.Frustum(), pm = new THREE.Matrix4();
function resize() { const k = Math.min(devicePixelRatio || 1, 1.5), w = Math.max(16, Math.round(innerWidth * k)), h = Math.max(16, Math.round(innerHeight * k)); renderer.setSize(w, h, false); pipe.setSize(w, h); }
let sAcc = 0, sN = 0; function loop(now) {
  requestAnimationFrame(loop); if (busy) return; const raw = Math.min((now - last) / 1000 || 1 / 60, 0.25); last = now; const dt = Math.min(raw, 1 / 20), t = performance.now(); simulate(dt); renderFrame(dt); info.cpu = info.cpu * 0.95 + (performance.now() - t) * 0.05; if (document.visibilityState === 'visible' && !params.has('fixed')) pipe.adapt(raw);
  sAcc += raw; sN++; if (sAcc > 0.5) { info.ms = (sAcc / sN) * 1000; sAcc = sN = 0; if (!ui.stats.hidden) ui.stats.textContent = report(); }
}
function report() { const m = renderer.info.memory; return `${(1000 / info.ms).toFixed(0)} fps   ${info.ms.toFixed(1)} ms   cpu ${info.cpu.toFixed(1)} ms\n${info.calls} draw calls   ${(info.tris / 1e6).toFixed(2)} M triangles\nscale ${pipe.scale.toFixed(2)}   ${pipe.main.width} x ${pipe.main.height}\n${m.geometries} geometries   ${m.textures} textures   ${(textureBytes() / 1048576).toFixed(0)} MB\nseed ${CONFIG.seed}   ${hero.state}`; }
/** Estimate GPU texture memory by walking every texture reachable from the app. */
function textureBytes() {
  const seen = new Set(); let b = 0; const bpp = (t) => ({ [THREE.UnsignedByteType]: 1, [THREE.HalfFloatType]: 2, [THREE.FloatType]: 4, [THREE.UnsignedIntType]: 4 }[t.type] ?? 1) * ({ [THREE.RedFormat]: 1, [THREE.RGFormat]: 2, [THREE.DepthFormat]: 1 }[t.format] ?? 4);
  const tex = (t, mult = 1) => { if (!t?.isTexture || seen.has(t)) return; seen.add(t); const i = t.image ?? {}; b += (i.width || 0) * (i.height || 0) * (i.depth || 1) * bpp(t) * (t.generateMipmaps ? 1.333 : 1) * mult; }, rt = (r) => { if (!r) return; const s = Math.max(1, r.samples || 0) + (r.samples ? 1 : 0); r.textures.forEach((t) => tex(t, s)); tex(r.depthTexture, s); };
  rt(pipe.main); rt(pipe.volA); rt(pipe.volB); pipe.mips.flat().forEach(rt); rt(world.flood.a); rt(world.flood.b); rt(world.flood.rt); rt(world.bakes.rainRT); rt(world.bakes.cmpRT); rt(world.bakes.vol); rt(sun.shadow.map); rt(heroSun.shadow.map); tex(scene.environment); for (const m of Object.values(mats)) for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap']) tex(m[k]); tex(U.uNoise.value); return b;
}
/** Vertices held in GPU buffers, and vertices submitted this frame counting instances. */
function vertexStats() { let stored = 0, drawn = 0; scene.traverse((o) => { const g = o.geometry; if (!g?.attributes?.position) return; const n = g.attributes.position.count; stored += n; if (o.visible) drawn += n * (o.isInstancedMesh ? o.count : g.isInstancedBufferGeometry ? g.instanceCount : 1); }); return { stored, drawn }; }

window.CRYDON = { CONFIG, STATES, rebuild, reseed, setDemo, info, ready: false, simulate, renderFrame, vertexStats, textureBytes, report, begin, get hero() { return hero; }, get rig() { return rig; }, get world() { return world; }, get pipe() { return pipe; }, get scene() { return scene; }, get camera() { return camera; }, get renderer() { return renderer; }, noise3 };
boot().catch((e) => { console.error(e); ui?.progress(`Something broke while building the world: ${e.message}`, 0); });
