/* ============================================================================
   Tilt Vector. Pinball on the deck of a carrier under attack.
     core.js   config, layout, physics, rules (no rendering, runs in Node)
     themes.js palette, materials and lights of each table
     art.js    painted artwork: playfield, plastics, backglass, posters
     toys.js   corner toys and turrets
     gfx.js    renderer, space, hull textures, geometry helpers
     table.js  the table, ship, hostiles and lamps
     fx.js     particles, bolts, balls, pop-ups
     ui.js     dot-matrix display and synthesised sound
     main.js   post-processing, camera, input, loop, Android bridge
   ========================================================================== */
import { CONFIG, Game, clamp, lerp } from './core.js';
import { THREE, TOUCH, LITE, $, boot, CALM, look, applyTheme, HOSTILE, renderer, scene, camera, root, V, buildSpace, planet } from './gfx.js';
import { THEMES, THEME_IDS } from './themes.js';
import { pick, paintPoster } from './art.js';
import { buildTable, syncTable } from './table.js';
import { fx, pop, syncFx, ballMat } from './fx.js';
import { Dmd, Sound, best, saveBest } from './ui.js';

const host = window.AndroidHost || null;                       // present only inside the Android app
const buzz = (ms, amp = 120) => { try { host ? host.haptic(ms, amp) : TOUCH && navigator.vibrate?.(ms); } catch { /* optional */ } };
const wanted = /[?&]seed=(\d+)/.exec(location.search); let seed = wanted ? +wanted[1] : CONFIG.seed;
const kept = (k, v) => { try { return v === undefined ? localStorage.getItem(k) : localStorage.setItem(k, v); } catch { return null; } };   // storage can be blocked
let theme = [(/[?&]theme=(\w+)/.exec(location.search) || [])[1], kept('tilt-vector-theme'), THEME_IDS[0]].find(k => THEMES[k]);
if (TOUCH) document.body.dataset.touch = '';

/* ---- post-processing ---- */
const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: LITE ? 2 : 4 }), composer = new THREE.EffectComposer(renderer, target); composer.addPass(new THREE.RenderPass(scene, camera));
const bloom = new THREE.UnrealBloomPass(new THREE.Vector2(256, 256), 0.5, 0.55, CONFIG.light.bloomThreshold); composer.addPass(bloom); composer.addPass(new THREE.OutputPass());

/* ---- camera: fit the table into whatever space the panels leave. On touch the fire button sits below the table, never over the flippers ---- */
const cam = { mode: 'table', d: 40, dir: new THREE.Vector3(), look: new THREE.Vector3(), pos: new THREE.Vector3(), at: new THREE.Vector3(), region: null, shot: null, off: [0, 0] };
const SHOTS = { establish: [[-21, 15, 25], [0, -1, -3]], bow: [[0.4, 3.4, -4.6], [0, 1.4, -15]], flippers: [[0, 2.5, 13.6], [0, 0.3, 3]], bumpers: [[3.7, 3.6, -1], [-0.6, 0.5, -7]], statue: [[7.5, 6.5, -14.5], [-1.5, 0, 0]], top: [[0, 34, 0.5], [0, 0, 0]] };
function fit() {
  const w = innerWidth, h = innerHeight, side = w / h > 1.2, C = CONFIG.camera; document.body.dataset.lay = side ? 'side' : 'bar'; const cs = getComputedStyle(document.documentElement), ib = parseFloat(cs.getPropertyValue('--ib')) || 0, hud = $('hud').getBoundingClientRect(), sd = $('side').getBoundingClientRect();
  const R = side ? { x0: hud.right + 6, x1: (sd.width ? sd.left : w) - 6, y0: 0, y1: h } : { x0: 0, x1: w, y0: hud.bottom + 2, y1: h - ib - (TOUCH ? 62 : 6) }; cam.region = R; const p = (side ? C.pitchLandscape : C.pitchPortrait) * Math.PI / 180; camera.fov = side ? C.fov : C.fovPortrait; camera.aspect = w / h; camera.clearViewOffset(); camera.updateProjectionMatrix(); cam.dir.set(0, Math.sin(p), Math.cos(p)); cam.look.set(0, 0, 0.6);
  const pts = side ? [[-6.2, -11.9, 0], [7.2, -11.9, 0], [-6, 8, 0.6], [7, 8, 0.6], [0.5, 14.4, 3.2]] : [[-5.3, -11.2, 0], [6.3, -11.2, 0], [-5.2, 5.5, 0.6], [6.2, 5.5, 0.6], [0.5, 12.6, 1.4]], q = new THREE.Vector3(); let lo = 14, hi = 140, box;
  const measure = d => { camera.position.copy(cam.look).addScaledVector(cam.dir, d); camera.lookAt(cam.look); camera.updateMatrixWorld(); box = [1e9, -1e9, 1e9, -1e9]; for (const [x, y, z] of pts) { q.set(x - 0.5, z, -y).project(camera); const X = (q.x + 1) / 2 * w, Y = (1 - q.y) / 2 * h; box = [Math.min(box[0], X), Math.max(box[1], X), Math.min(box[2], Y), Math.max(box[3], Y)]; } return box[1] - box[0] <= R.x1 - R.x0 && box[3] - box[2] <= R.y1 - R.y0; };
  for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; measure(m) ? hi = m : lo = m; } measure(hi); cam.d = hi; cam.off = [(box[0] + box[1]) / 2 - (R.x0 + R.x1) / 2, side ? (box[2] + box[3]) / 2 - (R.y0 + R.y1) / 2 : box[3] - R.y1]; camera.setViewOffset(w, h, cam.off[0], cam.off[1], w, h); cam.pos.set(0, 0, 0);
}
let pr = Math.min(devicePixelRatio || 1, LITE ? CONFIG.quality.maxPixelRatioLite : CONFIG.quality.maxPixelRatio);
function size() { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(pr); renderer.setSize(w, h, false); composer.setPixelRatio(pr); composer.setSize(w, h); if (LITE) bloom.setSize(w * pr * 0.5, h * pr * 0.5); }
const resize = () => { size(); fit(); }; addEventListener('resize', resize);
function moveCamera(dt, t) {
  if (cam.shot) { const [p, l] = SHOTS[cam.shot]; camera.position.set(...p); camera.up.set(0, cam.shot === 'top' ? 0 : 1, cam.shot === 'top' ? -1 : 0); camera.lookAt(...l); return; }
  const b = game.world.balls.filter(q => !q.lane).sort((a, c) => a.y - c.y)[0], C = CONFIG.camera, chase = cam.mode === 'chase', bx = b ? clamp(b.x, -5, 5) : 0, by = b ? clamp(b.y, -8, 7) : chase ? -6 : 0; const k = Math.min(1, dt * (chase ? 3.2 : 2));
  if (!cam.pos.z) { cam.at.copy(cam.look); cam.pos.z = cam.d; } tmpA.copy(cam.look); if (chase) { tmpA.x += bx * 0.3; tmpA.z = -by * 0.62 + 0.6; } else { tmpA.x += bx * C.follow; tmpA.z -= by * C.follow * 0.4; } cam.at.lerp(tmpA, k); cam.pos.z = lerp(cam.pos.z, cam.d * (chase ? 0.62 : 1), k);
  camera.position.copy(cam.at).addScaledVector(cam.dir, cam.pos.z); if (!CALM && game.mode === 'attract') camera.position.x += Math.sin(t * 0.25) * 1.2; const s = fx.shakeV * 0.35; if (s > 0.002) { camera.position.x += Math.sin(t * 71) * s; camera.position.y += Math.sin(t * 83 + 1) * s; } camera.lookAt(cam.at);
}
const tmpA = new THREE.Vector3();

/* ---- world ---- */
let view = null, game = null, paused = false, time = 0, show = 0, frozen = false; const dmd = new Dmd($('dmd')), snd = new Sound();
const pmrem = new THREE.PMREMGenerator(renderer);
/** One reflection probe from mid-table. It gives the chrome ball the real mural, ramps and lamps to reflect. */
function probe() { const rt = new THREE.WebGLCubeRenderTarget(LITE ? 128 : 256, { type: THREE.HalfFloatType }), c = new THREE.CubeCamera(0.1, 400, rt); c.position.set(0, 1.5, 2.5); c.update(renderer, scene); probe.rt?.dispose(); probe.rt = pmrem.fromCubemap(rt.texture); ballMat.envMap = probe.rt.texture; ballMat.needsUpdate = true; rt.texture.dispose(); rt.dispose(); }
async function build() {
  await boot('Setting up ' + THEMES[theme].name); applyTheme(theme); skin(); buildSpace(seed); await boot('Painting the deck'); if (view?.dispose) { root.remove(view.group); view.dispose(); } view = buildTable(game); root.add(view.group); syncTable(view, game, 1, 0.016, time, 0); await boot('Polishing the ball'); renderer.info.reset(); probe();
}

/** Dress the panels to match the table. */
function skin() {
  const { T } = look, s = document.documentElement.style; for (const k in T.ui) s.setProperty('--' + k.replace(/[A-Z]/g, c => '-' + c.toLowerCase()), T.ui[k]); s.setProperty('--face', `"${T.font}"`); bloom.strength = T.light.bloom; dmd.tint = T.dmd;
  for (const e of $('tables').children) e.setAttribute('aria-pressed', e.dataset.id === theme);
}
for (const id of THEME_IDS) { const e = document.createElement('button'), n = document.createElement('span'); e.dataset.id = id; n.textContent = THEMES[id].name; e.append(paintPoster(id, THEMES[id]), n); e.onclick = () => choose(id); $('tables').append(e); }
async function choose(id) { if (id === theme || frozen) return; theme = id; kept('tilt-vector-theme', id); await reload(); }

/* ---- events: every rule event fans out to display, light, sound and haptics here ---- */
const REAL = () => game.mode === 'play' || game.mode === 'over';
function onEvent(k, d) {
  const real = REAL(); if (real) snd.play(k, d); const B = (...a) => real && buzz(...a);
  switch (k) {
    case 'score': if (d.label || d.points >= 1000) if (d.x !== undefined) pop(d.x, d.y, (d.label ? d.label + ' ' : '') + d.points.toLocaleString('en-US'), d.points >= 5000); break;
    case 'flipUp': if (d.live) B(9, 70); break;
    case 'bumper': view.bump[d.i] = 1; { const c = pick(look.T.mat.body, d.i); fx.ring(d.x, d.y, 0.5, c, 1.3, 0.28); fx.burst(d.x, d.y, 0.5, c, 7, 6); fx.flash(d.x, d.y, 1.1, c, 16); } fx.shake(0.08); B(14, 150); break;
    case 'sling': fx.burst(d.x, d.y, 0.3, '#fff0c8', 6, 7); fx.flash(d.x, d.y, 0.8, '#ffd9a0', 10); B(11, 120); break;
    case 'flipHit': if (d.v > 14) fx.burst(d.x, d.y, 0.2, '#ffe3b0', 4, 5, 40); break; case 'wall': if (d.v > 13) fx.burst(d.x, d.y, 0.3, '#ffe9c8', 4, 4, 38); break;
    case 'drop': fx.burst(d.x, d.y, 0.4, '#ffb52e', 12, 6); fx.chunks(d.x, d.y, 0.3, '#f4b63a', 5, 3); fx.flash(d.x, d.y, 1, '#ffb52e', 18); fx.shake(0.12); B(18, 180); break;
    case 'arm': fx.burst(d.x, d.y, 0.4, '#ffb52e', 8, 5); B(12, 130); break; case 'armed': dmd.show('Reloaded', 'Kickback lit', 1.6); show = 0.5; break;
    case 'spinner': view.spin[d.side < 0 ? 0 : 1].v = clamp(-d.v * 2.2, -70, 70); break; case 'orbit': dmd.show('Orbit', '+1,500', 1); break;
    case 'lit': dmd.show('Black hole lit', 'Shoot the centre', 2.4, { pri: 1, frame: true }); show = 1; break;
    case 'well': fx.ring(0, 3.55, 0.1, '#ff8a4a', 2, 0.6); fx.burst(0, 3.55, 0.3, '#ff7a3a', 22, 5); dmd.show('Slingshot', d.award, 1.5); break; case 'eject': view.pk = 1.6; fx.burst(d.x, d.y, d.h + 0.3, '#7ff2f2', 22, 6); fx.flash(d.x, d.y, d.h + 0.6, '#7ff2f2', 16); break;
    case 'multiball': dmd.show('Multiball', 'Ramps score jackpots', 3, { pri: 3, blink: true, frame: true }); show = 2; fx.shake(0.4); fx.flash(0, 3.5, 2, '#ff8a4a', 60); B(90, 200); break; case 'jackpot': dmd.show('Jackpot', d.points.toLocaleString('en-US'), 2, { pri: 3, blink: true, frame: true }); show = 1.4; fx.shake(0.3); B(70, 220); break;
    case 'railIn': fx.burst(2.3 * d.side, 2.3, 0.2, '#ff7b3d', 8, 5); break; case 'ramp': if (!game.multiball && d.warp < 3) dmd.show(d.label === 'Crossfire' ? 'Crossfire' : 'Warp ' + d.warp, d.label === 'Crossfire' ? 'Double score' : `${3 - d.warp} more for nova`, 1.5); show = Math.max(show, 0.35); break;
    case 'nova': dmd.show('Nova burst', 'All hostiles hit', 2, { pri: 2, blink: true }); for (let i = 0; i < 4; i++) fx.ring(0, 0, 0.3 + i * 0.1, i % 2 ? '#fff1cf' : '#ff7a3a', 7 + i * 1.6, 0.75 + i * 0.16, 2.4); fx.flash(0, 0, 3, '#ffb066', 120); fx.shake(0.7); show = 1.2; B(160, 255); break;
    case 'lane': fx.ring(d.x, d.y, 0.1, '#ffd27a', 0.8, 0.3); break; case 'skill': dmd.show('Skill shot', '7,500', 2, { pri: 2, blink: true, frame: true }); show = 1; B(40, 200); break; case 'mult': dmd.show('Bonus x' + d.m, 'Lanes complete', 1.7, { pri: 1 }); show = 0.6; break;
    case 'kickback': dmd.show('Kickback', '', 1.2); break; case 'kickFire': fx.burst(d.x, d.y, 0.3, '#7ff2f2', 22, 8); fx.flash(d.x, d.y, 1, '#7ff2f2', 30); fx.shake(0.2); B(40, 220); break;
    case 'launch': fx.burst(5.58, -9.3, 0.3, '#ffcf7a', 10, 5); fx.shake(0.1); B(25, 180); break; case 'nudge': fx.shake(0.5); if (d.tilt > CONFIG.rules.tiltLimit - 1.1) dmd.show('Careful', 'Close to tilt', 1, { pri: 1 }); B(30, 160); break; case 'tilt': dmd.show('Tilt', 'Flippers dead', 2.5, { pri: 4, blink: true }); B(300, 255); break;
    case 'kill': fx.boom(d.x, d.y, d.h + 0.1, HOSTILE[d.type], d.type === 'tank' ? 1.7 : 1); if (d.by === 'ball') { fx.shake(0.13); B(16, 160); } break; case 'hurt': fx.burst(d.x, d.y, 0.7, HOSTILE.gunner, 6, 5); if (d.boss && d.by === 'ball') { fx.shake(0.25); fx.flash(d.x, d.y, 1.4, HOSTILE.base, 26); B(24, 200); } break; case 'spark': fx.burst(d.x, d.y, 0.6, '#ffd36a', 4, 4, 40); break;
    case 'laser': view.turrets.forEach(h => h.userData.k = 1); break; case 'deflect': fx.burst(d.x, d.y, 0.4, HOSTILE.base, 10, 6); pop(d.x, d.y, 'Blocked', false); break; case 'foeFire': fx.burst(d.x, d.y, 0.4, HOSTILE.base, 4, 3, 45); break;
    case 'shieldHit': fx.ring(d.x, -8.6, 0.2, HOSTILE.base, 1.6, 0.4, 2); fx.burst(d.x, -8.4, 0.3, HOSTILE.base, 14, 6); fx.flash(d.x, -8.2, 1, HOSTILE.base, 24); fx.shake(0.22); alarm = 0.25; B(35, 200); break; case 'stun': dmd.show('Power down', 'Shield rebooting', 1.6, { pri: 4, blink: true }); alarm = CONFIG.rules.stunTime; fx.shake(0.6); B(250, 255); break; case 'reboot': fx.ring(0, -8.2, 0.2, '#7fe0e6', 5, 0.6, 2); dmd.show('Power on', '', 0.9, { pri: 4 }); break; case 'breach': fx.boom(d.x, d.y, 0.5, '#ff2b52', 1.4); dmd.show('Hull breach', '', 1.1); break;
    case 'wave': dmd.show('Wave ' + d.n, d.count + ' hostiles', 2.2, { pri: 1 }); break; case 'waveClear': dmd.show('Wave ' + d.n + ' clear', d.points.toLocaleString('en-US'), 2.2, { pri: 2 }); show = 1.2; break;
    case 'boss': dmd.show('Mothership', 'Break its shield', 3.2, { pri: 3, blink: true, frame: true }); alarm = 1.2; fx.shake(0.5); B(200, 200); break; case 'shielded': view.boss.shield.material.uniforms.hit.value = 1; fx.burst(d.x, d.y, 0.6, HOSTILE.gunner, 5, 5); break; case 'shieldDown': dmd.show('Shield down', 'Hit the core', 2.2, { pri: 3 }); fx.ring(d.x, d.y, 0.4, HOSTILE.base, 4, 0.7, 2.4); fx.burst(d.x, d.y, 0.8, HOSTILE.gunner, 50, 9); fx.shake(0.5); B(120, 220); break;
    case 'bossDown': for (let i = 0; i < 7; i++) setTimeout(() => fx.boom(d.x + (Math.random() - 0.5) * 2, d.y + (Math.random() - 0.5) * 1.6, 0.6, i % 2 ? HOSTILE.base : '#ffb35a', 2.4), i * 130); fx.ring(d.x, d.y, 0.3, '#fff1cf', 9, 1.1, 3); fx.shake(1.1); show = 3; dmd.show('Mothership down', d.points.toLocaleString('en-US'), 3.6, { pri: 5, blink: true, frame: true }); B(400, 255); break;
    case 'saved': dmd.show('Ball saved', 'Relaunching', 1.6, { pri: 2 }); break; case 'extra': dmd.show('Extra ball', 'Same pilot flies again', 2, { pri: 3, blink: true }); break; case 'drain': if (d.last) { fx.shake(0.15); B(80, 140); } break;
    case 'bonus': dmd.show(d.tilted ? 'No bonus' : d.total.toLocaleString('en-US'), d.tilted ? 'Tilted' : `Bonus ${d.base.toLocaleString('en-US')} x${d.mult}`, 2.6, { pri: 4 }); break; case 'nextBall': dmd.show('Ball ' + d.ball, 'Hold to launch', 2, { pri: 1 }); break; case 'start': dmd.now = null; dmd.shown = 0; dmd.show('Launch', 'Hold and release', 2.4, { pri: 1 }); break;
    case 'over': { const rec = saveBest(d.score, d.wave); dmd.show(rec ? 'New best' : 'Game over', d.score.toLocaleString('en-US'), 9, { pri: 6, blink: rec, frame: rec }); mode('over'); break; }
  }
}
let alarm = 0;

/* ---- screens ---- */
function mode(m) {
  document.body.dataset.mode = m; paused = m === 'pause'; $('go').textContent = { attract: 'Start game', pause: 'Resume', over: 'Play again' }[m] || ''; $('reseed').textContent = m === 'pause' ? 'End game' : 'New galaxy';
  $('pitch').textContent = m === 'pause' ? 'Paused. The invaders will wait.' : m === 'over' ? `You scored ${game.score.toLocaleString('en-US')} and reached wave ${game.wave}.` : 'Smash invaders with the ball and bring down the mothership on every fourth wave.';
  $('best').textContent = ''; $('best').append(...(m === 'pause' ? [] : best().slice(0, 3)).map((b, i) => { const li = document.createElement('li'), a = document.createElement('span'), c = document.createElement('b'); a.textContent = `${i + 1}. ${b.s.toLocaleString('en-US')}`; c.textContent = 'Wave ' + b.w; li.append(a, c); return li; })); fit();
}
function startGame() { snd.start(); snd.suspend(false); if (paused) { mode('play'); return; } game.start(); mode('play'); $('view').focus({ preventScroll: true }); }
function pause() { if (game?.mode === 'play' && !paused) { for (const s of [-1, 1]) game.flip(s, false); game.release(); mode('pause'); snd.roll(0); } }
async function reload() { $('boot').classList.remove('done'); frozen = true; await boot('Setting up ' + THEMES[theme].name); game.setSeed(seed); game.toAttract(); await build(); mode('attract'); frozen = false; $('boot').classList.add('done'); }
function reseed(n) { seed = n ?? 1 + Math.floor(Math.random() * 99998); return reload(); }
$('go').onclick = startGame; $('hold').onclick = pause; $('mute').onclick = () => { snd.start(); $('mute').textContent = snd.toggle() ? 'Sound on' : 'Sound off'; }; $('cam').onclick = () => { cam.mode = cam.mode === 'table' ? 'chase' : 'table'; $('cam').textContent = cam.mode === 'table' ? 'Table view' : 'Chase view'; };
$('reseed').onclick = () => { if (paused) { game.toAttract(); mode('attract'); } else reseed(); };

/* ---- input: touch, keys, gamepad, jolt ---- */
const playing = () => game?.mode === 'play' && !paused, held = new Map(), cv = $('view');
/* If a frame stalls, Chromium cancels touches whose finger is still down. The app knows how many fingers are really on the
   glass, so a cancelled hold is kept ("lost") until its finger lifts. */
const fingers = () => { try { return host?.fingers?.() ?? 0; } catch { return 0; } };
const dropLost = side => { for (const [id, h] of held) if (h.lost && (!side || h.s === side)) { held.delete(id); if (![...held.values()].some(q => q.s === h.s)) game.flip(h.s, false); } };
let fireLost = false; const checkLost = () => { if ((fireLost || [...held.values()].some(h => h.lost)) && !fingers()) { dropLost(0); if (fireLost) { fireLost = false; game.release(); } } };
cv.addEventListener('pointerdown', e => { e.preventDefault(); if (!playing()) return; try { cv.setPointerCapture(e.pointerId); } catch { /* synthetic */ } const s = e.clientX < innerWidth / 2 ? -1 : 1; for (const [id, h] of held) if (h.lost && h.s === s) held.delete(id); held.set(e.pointerId, { s, y: e.clientY, x: e.clientX, t: e.timeStamp }); game.flip(s, true); });
cv.addEventListener('pointermove', e => { const h = held.get(e.pointerId); if (h && !h.n && h.y - e.clientY > 64 && e.timeStamp - h.t < 260) { h.n = true; game.nudge(Math.sign(e.clientX - h.x) * 0.5, 1); } });
const lift = e => { const h = held.get(e.pointerId); if (!h) return dropLost(e.clientX < innerWidth / 2 ? -1 : 1); held.delete(e.pointerId); if (![...held.values()].some(q => q.s === h.s)) game.flip(h.s, false); }; cv.addEventListener('pointerup', lift); cv.addEventListener('pointercancel', e => { const h = held.get(e.pointerId); if (h && fingers()) h.lost = true; else lift(e); }); addEventListener('contextmenu', e => e.preventDefault());
$('fire').addEventListener('pointerdown', e => { e.preventDefault(); fireLost = false; if (playing()) game.press(); }); $('fire').addEventListener('pointerup', () => { fireLost = false; game?.release(); });
$('fire').addEventListener('pointercancel', () => { if (fingers()) fireLost = true; else game?.release(); }); $('fire').addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') game?.release(); });
const KEYS = { ArrowLeft: 'L', KeyA: 'L', KeyZ: 'L', ArrowRight: 'R', KeyD: 'R', Slash: 'R', Space: 'F', ArrowDown: 'F', KeyS: 'F' };
addEventListener('keydown', e => { const k = KEYS[e.code]; if (k && playing()) { e.preventDefault(); if (e.repeat) return; k === 'F' ? game.press() : game.flip(k === 'L' ? -1 : 1, true); return; } if (e.repeat || !game) return; if ((e.code === 'Space' || e.code === 'Enter') && !playing() && e.target.tagName !== 'BUTTON') { e.preventDefault(); startGame(); } else if (e.code === 'KeyQ') game.nudge(1, 0.4); else if (e.code === 'KeyE') game.nudge(-1, 0.4); else if (e.code === 'KeyW' || e.code === 'ArrowUp') game.nudge(0, 1); else if (e.code === 'KeyC') $('cam').click(); else if (e.code === 'KeyM') $('mute').click(); else if (e.code === 'KeyP' || e.code === 'Escape') paused ? startGame() : pause(); });
addEventListener('keyup', e => { const k = KEYS[e.code]; if (k && game && game.mode === 'play') k === 'F' ? game.release() : game.flip(k === 'L' ? -1 : 1, false); });
const pad = {}; function pads() { for (const p of navigator.getGamepads?.() || []) { if (!p) continue; const b = i => !!p.buttons[i]?.pressed, now = { L: b(4) || b(6) || b(14), R: b(5) || b(7) || b(15), F: b(0), S: b(9) }; for (const k in now) if (now[k] !== !!pad[k]) { pad[k] = now[k]; if (k === 'S') { if (now.S) playing() ? pause() : startGame(); } else if (playing()) k === 'F' ? (now.F ? game.press() : game.release()) : game.flip(k === 'L' ? -1 : 1, now[k]); else if (k === 'F' && now.F) startGame(); } break; } }
let joltT = 0; if (TOUCH) addEventListener('devicemotion', e => { const a = e.acceleration; if (!a || a.x === null || !playing()) return; const m = Math.hypot(a.x, a.y); if (m > 11 && e.timeStamp - joltT > 420) { joltT = e.timeStamp; game.nudge(clamp(-a.x / 14, -1, 1), clamp(Math.abs(a.y) / 14, 0, 1)); } });
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); snd.suspend(document.hidden); }); addEventListener('blur', () => { if (!host) pause(); });

/* ---- panels ---- */
const shownHud = {}; const setIf = (k, v, f) => { if (shownHud[k] !== v) { shownHud[k] = v; f(v); } };
function hud() {
  setIf('sh', Math.round(game.shield), v => { $('gShield').querySelector('i').style.transform = `scaleX(${v / 100})`; $('gShield').classList.toggle('low', v < 30); }); setIf('en', Math.round(game.energy), v => { $('gEnergy').querySelector('i').style.transform = `scaleX(${v / CONFIG.rules.energyMax})`; $('gEnergy').classList.toggle('low', v < 4); });
  for (const [id, a] of [['tDrops', game.drops], ['tArms', game.arms], ['tLanes', game.lanes], ['tWarp', [0, 1, 2].map(i => i < game.warp)], ['tWell', [game.lit || game.multiball]]]) setIf(id, a.map(Number).join(''), v => [...$(id).children].forEach((e, i) => e.classList.toggle('on', v[i] === '1'))); setIf('fire', game.waiting || game.charging ? 'Launch' : 'Fire', v => $('fire').textContent = v); setIf('al', alarm > 0, v => $('vig').classList.toggle('alarm', v));
}

/* ---- loop ---- */
const TICK = 1 / 120; let last = 0, acc = 0, qn = 0, qt = 0, settle = 90, lock = /[?&]lock/.test(location.search), ms = 16;
/** Resolution governor: drops render scale when frames run long, and restores it when there is clear headroom. */
function govern(raw) { ms = lerp(ms, raw, 0.08); if (lock || settle-- > 0 || raw > 200) return; qt += raw; if (++qn < 50) return; const a = qt / qn; qn = qt = 0; const Q = CONFIG.quality, top = Math.min(devicePixelRatio || 1, LITE ? Q.maxPixelRatioLite : Q.maxPixelRatio); if (a > Q.targetMs + 2 && pr > Q.minPixelRatio) { pr = Math.max(Q.minPixelRatio, pr * (a > 30 ? 0.75 : 0.88)); size(); settle = 30; } else if (a < 11 && pr < top) { pr = Math.min(top, pr * 1.1); size(); settle = 120; } }
function draw(dt, a) { syncTable(view, game, a, dt, time, show); moveCamera(dt, time); syncFx(game, a, dt, time); dmd.draw(game, view.sprites, dt, time); hud(); renderer.info.reset(); composer.render(dt); }
function advance(dt) { let sc = 1; if (game.slow > 0) { game.slow -= dt; sc = 0.3; } acc += dt * sc; let n = 0; while (acc >= TICK && n++ < 14) { game.tick(TICK); acc -= TICK; } if (n >= 14) acc = 0; time += dt * sc; show = Math.max(0, show - dt); alarm = Math.max(0, alarm - dt); }
function frame(now) {
  requestAnimationFrame(frame); const raw = Math.max(0, now - last), dt = clamp(raw / 1000, 0.001, 0.1); last = now; if (frozen) return; pads(); checkLost(); if (!paused) advance(dt); govern(raw); let v = 0; for (const b of game.world.balls) if (b.mode !== 'held' && !b.lane) v = Math.max(v, Math.hypot(b.vx, b.vy)); snd.roll(paused || !REAL() ? 0 : v); snd.mode = !REAL() || game.mode === 'over' ? 0 : game.boss ? 3 : game.multiball ? 2 : 1; draw(paused ? 0.0001 : dt, acc / TICK);
}

/** Hooks for the Android shell and for the automated checks. */
window.TV = {
  get game() { return game; }, get view() { return view; }, __cam: camera, cam, fx, CONFIG, renderer, reseed, choose, get theme() { return theme; }, mode, startGame, best,
  pause() { pause(); snd.suspend(true); }, resume() { if (!document.hidden) snd.suspend(false); },
  /** Android back: pause a running game, leave a paused or finished one, and report false when the app should close. */
  back() { if (playing()) { pause(); return true; } if (paused || game?.mode === 'over') { game.toAttract(); mode('attract'); return true; } return false; },
  insets(t, r, b, l) { const s = document.documentElement.style; for (const [k, v] of [['--it', t], ['--ir', r], ['--ib', b], ['--il', l]]) s.setProperty(k, v + 'px'); if (game) fit(); },
  freeze(v) { frozen = v; }, step(sec, shots = 1) { for (let i = 0; i < Math.round(sec * 60); i++) { advance(1 / 60); syncTable(view, game, 1, 1 / 60, time, show); moveCamera(1 / 60, time); syncFx(game, 1, 1 / 60, time); dmd.draw(game, view.sprites, 1 / 60, time); } for (let i = 0; i < shots; i++) draw(1 / 60, 1); }, shot(n) { cam.shot = n || null; camera.up.set(0, 1, 0); if (n) camera.clearViewOffset(); else fit(); if (n) { camera.fov = 42; camera.updateProjectionMatrix(); } },
  stats() { const i = renderer.info; return { calls: i.render.calls, triangles: i.render.triangles, geometries: i.memory.geometries, textures: i.memory.textures, pixelRatio: +pr.toFixed(2), ms: +ms.toFixed(1) }; },
};
// If the system takes the GPU context away, the baked textures go with it. Start again from the menu once it is back.
renderer.domElement.addEventListener('webglcontextlost', () => pause());
renderer.domElement.addEventListener('webglcontextrestored', () => location.reload());

(async () => {
  try {
    await boot('Fuelling the carrier'); await Promise.race([Promise.all(['100px Michroma', '100px Bungee', '100px "Titan One"', '500 20px "Barlow Semi Condensed"', '700 20px "Barlow Semi Condensed"'].map(f => document.fonts.load(f))), new Promise(r => setTimeout(r, 3500))]);
    game = new Game(seed); game.on(onEvent); view = { bump: [0, 0, 0] }; size(); await build(); mode('attract'); draw(0.016, 1); $('boot').classList.add('done'); last = performance.now(); requestAnimationFrame(frame); window.TV.ready = true; host?.ready?.();
  } catch (e) { console.error(e); window.bootFailed(); window.TV.error = String(e.stack || e); }
})();
