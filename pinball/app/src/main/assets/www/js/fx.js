/* ============================================================================
   11. EFFECTS. Fixed pools, so nothing is allocated while playing.
   ========================================================================== */
import { CONFIG, clamp, lerp } from './core.js';
import { THREE, LITE, CALM, look, HOSTILE, hdr, V, scene, root, camera, ballLight, flashA, flashB, SUN, tmpM, tmpQ, tmpE, tmpS, tmpC, tmpV, stars, rocks, planet, renderer, $ } from './gfx.js';

const dyn = (geo, mat, n) => { const m = new THREE.InstancedMesh(geo, mat, n); m.frustumCulled = false; m.count = 0; for (let i = 0; i < n; i++) m.setColorAt(i, tmpC.set('#fff')); root.add(m); return m; };
const put = (m, x, y, h, ry, rx, rz, sx, sy, sz, col) => { const i = m.count; if (i >= m.instanceMatrix.count) return; m.count++; tmpE.set(rx, ry, rz, 'YXZ'); tmpM.compose(V(x, y, h), tmpQ.setFromEuler(tmpE), tmpS.set(sx, sy, sz)); m.setMatrixAt(i, tmpM); if (col) m.setColorAt(i, col); };
const add = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false };

/* ---- sparks: one Points cloud, simulated on the CPU ---- */
const NP = LITE ? 700 : 1500, sp = { p: new Float32Array(NP * 3), v: new Float32Array(NP * 3), c: new Float32Array(NP * 3), a: new Float32Array(NP), s: new Float32Array(NP), l: new Float32Array(NP), m: new Float32Array(NP), i: 0 };
const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp.p, 3)); sg.setAttribute('color', new THREE.BufferAttribute(sp.c, 3)); sg.setAttribute('a', new THREE.BufferAttribute(sp.a, 1)); sg.setAttribute('s', new THREE.BufferAttribute(sp.s, 1));
const sparks = new THREE.Points(sg, new THREE.ShaderMaterial({ ...add, uniforms: { k: { value: 1 } }, vertexShader: 'attribute vec3 color;attribute float a,s;uniform float k;varying vec4 c;void main(){c=vec4(color,a);vec4 q=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*q;gl_PointSize=s*k/-q.z*(.4+.6*a);}', fragmentShader: 'varying vec4 c;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(c.rgb,smoothstep(.5,.05,d)*c.a);}' })); sparks.frustumCulled = false; root.add(sparks);

/* ---- other pools ---- */
const rings = Array.from({ length: 20 }, () => ({ l: 0 })), ringM = dyn(new THREE.RingGeometry(0.82, 1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ ...add }), 20);
const debris = Array.from({ length: LITE ? 150 : 320 }, () => ({ l: 0 })), debM = dyn(new THREE.BoxGeometry(0.1, 0.1, 0.1), new THREE.MeshStandardMaterial({ roughness: 0.5 }), debris.length); debM.castShadow = !LITE; let di = 0, ri = 0;
const bolt = new THREE.CapsuleGeometry(0.055, 0.62, 3, 8).rotateX(Math.PI / 2), mine = dyn(bolt, new THREE.MeshBasicMaterial(), 60), foe = dyn(new THREE.SphereGeometry(0.13, 12, 8).scale(1, 0.8, 1.9), new THREE.MeshBasicMaterial(), 60), foeG = dyn(new THREE.CircleGeometry(0.42, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ ...add, opacity: 0.3 }), 60);

/* ---- balls and their ribbons ---- */
export const ballMat = new THREE.MeshStandardMaterial({ color: '#ffffff', metalness: 0.92, roughness: 0.1, envMapIntensity: 1.5, emissive: '#cfe9ee', emissiveIntensity: 0.16 });
/** A soft glow behind each ball, so chrome never gets lost against the mural. */
const haloMat = new THREE.ShaderMaterial({ ...add, uniforms: { c: { value: new THREE.Color() } }, vertexShader: 'varying vec2 q;void main(){q=uv*2.-1.;vec4 m=modelViewMatrix*vec4(0.,0.,0.,1.);m.xy+=position.xy*length(modelMatrix[0].xyz);gl_Position=projectionMatrix*m;}', fragmentShader: 'uniform vec3 c;varying vec2 q;void main(){float d=length(q);float a=smoothstep(1.,.36,d)*smoothstep(.3,.46,d)+smoothstep(1.,.2,d)*.22;gl_FragColor=vec4(c*a,1.);}' });
const TR = 26, balls = Array.from({ length: 5 }, () => { const m = new THREE.Mesh(new THREE.SphereGeometry(CONFIG.physics.ballR, 40, 28), ballMat); m.castShadow = true; m.visible = false; root.add(m); const hl = new THREE.Mesh(new THREE.PlaneGeometry(1.36, 1.36), haloMat); hl.renderOrder = 4; m.add(hl);
  const g = new THREE.BufferGeometry(), p = new Float32Array(TR * 6), c = new Float32Array(TR * 6), ix = []; for (let i = 0; i < TR - 1; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setIndex(ix); const r = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ ...add, vertexColors: true, side: THREE.DoubleSide })); r.frustumCulled = false; r.visible = false; root.add(r); return { m, r, p, c, h: [], id: 0 }; });

export const fx = {
  shakeV: 0, fa: 0, fb: 0,
  burst(x, y, h, hex, n, sp0 = 6, size = 60, k = 2.2) { const c = hdr(hex, k); if (LITE) n = Math.ceil(n * 0.6); for (let j = 0; j < n; j++) { const i = sp.i = (sp.i + 1) % NP, a = Math.random() * 6.283, e = Math.random() * 1.3 - 0.15, v = sp0 * (0.25 + Math.random()); sp.p[i * 3] = x; sp.p[i * 3 + 1] = h; sp.p[i * 3 + 2] = -y; sp.v[i * 3] = Math.cos(a) * Math.cos(e) * v; sp.v[i * 3 + 1] = Math.sin(e) * v; sp.v[i * 3 + 2] = Math.sin(a) * Math.cos(e) * v; const w = 0.6 + Math.random() * 0.6; sp.c[i * 3] = c.r * w; sp.c[i * 3 + 1] = c.g * w; sp.c[i * 3 + 2] = c.b * w; sp.s[i] = size * (0.4 + Math.random() * 0.8); sp.l[i] = sp.m[i] = 0.25 + Math.random() * 0.55; } },
  ring(x, y, h, hex, r = 1.6, life = 0.4, k = 1.6) { Object.assign(rings[ri = (ri + 1) % rings.length], { x, y, h, r, l: life, m: life, c: hdr(hex, k) }); },
  chunks(x, y, h, hex, n, v0 = 5) { for (let j = 0; j < n; j++) { const d = debris[di = (di + 1) % debris.length], a = Math.random() * 6.283, v = v0 * (0.3 + Math.random()); d.x = x + (Math.random() - 0.5) * 0.7; d.y = y + (Math.random() - 0.5) * 0.6; d.h = h; d.vx = Math.cos(a) * v; d.vy = Math.sin(a) * v; d.vh = 2 + Math.random() * 6; d.r = Math.random() * 6; d.w = (Math.random() - 0.5) * 22; d.l = d.m = 0.7 + Math.random() * 0.7; d.s = 0.7 + Math.random() * 0.8; d.c = new THREE.Color(Math.random() < 0.15 ? '#ffffff' : hex); } },
  flash(x, y, h, hex, k) { const L = this.fa <= this.fb || LITE ? flashA : flashB; L.color.set(hex); L.position.copy(V(x, y, h)); if (L === flashA) this.fa = k; else this.fb = k; },
  shake(k) { if (!CALM) this.shakeV = Math.min(1.2, this.shakeV + k * CONFIG.camera.shake); },
  boom(x, y, h, hex, big = 1) { this.burst(x, y, h, hex, 16 * big | 0, 6 + big * 2, 55 + big * 10); this.burst(x, y, h, '#fff1cf', 7 * big | 0, 3 + big * 2, 90); this.ring(x, y, h * 0.6, hex, 1.1 + big * 0.7, 0.32 + big * 0.07); this.chunks(x, y, h, hex, 10 * big | 0, 3.5 + big); this.flash(x, y, 1.2, hex, 26 * Math.min(2.4, big)); },
};

/* ---- score pop-ups: a small DOM pool placed by projection ---- */
const pops = Array.from({ length: LITE ? 6 : 10 }, () => { const e = document.createElement('span'); $('pops').append(e); return { e, l: 0 }; }); let pi = 0;
export function pop(x, y, text, big) { const p = pops[pi = (pi + 1) % pops.length]; p.e.textContent = text; p.e.className = big ? 'big' : ''; p.x = x; p.y = y; p.l = p.m = big ? 1.3 : 0.75; }

/** Advance and draw every pool. */
export function syncFx(g, a, dt, t) {
  for (let i = 0; i < NP; i++) { if (sp.l[i] <= 0) { sp.a[i] = 0; continue; } sp.l[i] -= dt; const j = i * 3, k = 1 - 2.2 * dt; sp.v[j] *= k; sp.v[j + 1] = sp.v[j + 1] * k - 7 * dt; sp.v[j + 2] *= k; sp.p[j] += sp.v[j] * dt; sp.p[j + 1] += sp.v[j + 1] * dt; sp.p[j + 2] += sp.v[j + 2] * dt; if (sp.p[j + 1] < 0.03) { sp.p[j + 1] = 0.03; sp.v[j + 1] *= -0.5; } sp.a[i] = clamp(sp.l[i] / sp.m[i], 0, 1); }
  for (const k in sg.attributes) sg.attributes[k].needsUpdate = true; sparks.material.uniforms.k.value = renderer.domElement.height / 900 * 9;
  ringM.count = 0; for (const r of rings) { if (r.l <= 0) continue; r.l -= dt; const k = clamp(1 - r.l / r.m, 0, 1), s = r.r * (0.2 + 0.8 * (1 - (1 - k) ** 3)); put(ringM, r.x, r.y, r.h + 0.03, 0, 0, 0, s, 1, s, tmpC.copy(r.c).multiplyScalar((1 - k) ** 1.6)); }
  debM.count = 0; for (const d of debris) { if (d.l <= 0) continue; d.l -= dt; d.vh -= 18 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.h += d.vh * dt; if (d.h < 0.06) { d.h = 0.06; d.vh *= -0.45; d.vx *= 0.7; d.vy *= 0.7; d.w *= 0.6; } d.r += d.w * dt; const s = d.s * Math.min(1, d.l / d.m * 2.2); put(debM, d.x, d.y, d.h, d.r, d.r * 0.7, 0, s, s, s, d.c); }
  mine.count = foe.count = foeG.count = 0; const cm = hdr('#ffc648', 3.2), cf = hdr(HOSTILE.base, 3), cg = hdr(HOSTILE.base, 0.8); for (const q of g.bolts) { const an = Math.atan2(q.vx, q.vy), x = q.x - q.vx * dt * (1 - a) * 0.3, y = q.y - q.vy * dt * (1 - a) * 0.3; if (q.foe) { put(foe, x, y, 0.42, -an, 0, 0, 1, 1, 1, cf); put(foeG, x, y, 0.05, 0, 0, 0, 1, 1, 1, cg); } else put(mine, x, y, 0.85, -an, 0, 0, 1, 1, 1, cm); }
  for (const m of [ringM, debM, mine, foe, foeG]) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
  // Balls.
  haloMat.uniforms.c.value.copy(g.multiball ? hdr('#7ff2f2', 0.85) : hdr(look.T.ball, 0.8)); let lead = null; balls.forEach((o, i) => {
    const b = g.world.balls[i]; o.m.visible = !!b; if (!b) { o.r.visible = false; o.h.length = 0; o.id = 0; return; } const jump = Math.hypot(b.x - b.px, b.y - b.py) > 2, x = jump ? b.x : lerp(b.px, b.x, a), y = jump ? b.y : lerp(b.py, b.y, a), h = lerp(b.ph, b.h, a) + CONFIG.physics.ballR; if (o.id !== b.id || jump) { o.h.length = 0; o.id = b.id; } o.m.position.copy(V(x, y, h)); const sk = b.mode === 'held' ? clamp(1 + b.h * 1.9, 0.02, 1) : 1; o.m.scale.setScalar(sk); if (!b.lane && (!lead || b.y < lead.y)) lead = { x, y, h };
    o.h.unshift([x, y, h]); if (o.h.length > TR) o.h.pop(); const sp1 = Math.hypot(b.vx, b.vy), gl = clamp((sp1 - 9) / 26, 0, 1) * (b.lane ? 0.5 : 1); o.r.visible = o.h.length > 3 && gl > 0.01;
    if (o.r.visible) { const n = o.h.length, tc = g.multiball ? hdr('#7ff2f2', 1.9) : hdr(look.T.ball, 1.9), col = [tc.r, tc.g, tc.b]; for (let k = 0; k < TR; k++) { const q = o.h[Math.min(k, n - 1)], r = o.h[Math.min(k + 1, n - 1)], s = o.h[Math.max(0, Math.min(k, n - 1) - 1)]; let nx = -(s[1] - r[1]), ny = s[0] - r[0]; const l = Math.hypot(nx, ny) || 1, f = (1 - k / (TR - 1)), w = 0.21 * f; nx = nx / l * w; ny = ny / l * w; o.p.set([q[0] + nx, q[2], -(q[1] + ny), q[0] - nx, q[2], -(q[1] - ny)], k * 6); const e = f * f * gl * (k < 2 ? 0.2 : 0.62); for (let z = 0; z < 6; z++) o.c[k * 6 + z] = col[z % 3] * e; } o.r.geometry.attributes.position.needsUpdate = o.r.geometry.attributes.color.needsUpdate = true; }
  });
  if (lead) { ballLight.position.copy(V(lead.x, lead.y, lead.h + 0.9)); ballLight.intensity = 5; } else ballLight.intensity = 0;
  fx.fa *= Math.exp(-dt * 11); fx.fb *= Math.exp(-dt * 11); flashA.intensity = fx.fa; flashB.intensity = fx.fb; fx.shakeV *= Math.exp(-dt * 6);
  // Deep space.
  const fl = CALM ? 0.15 : 1; stars.material.uniforms.t.value = t * 13 * fl; stars.material.uniforms.px.value = renderer.getPixelRatio(); planet.rotation.y = t * 0.006;
  rocks.userData.d.forEach((d, i) => { d.z += dt * 5.5 * fl; if (d.z > 50) d.z -= 200; tmpE.set(t * d.v, d.a + t * d.v * 0.6, 0); tmpM.compose(tmpV.set(d.x, d.y, d.z), tmpQ.setFromEuler(tmpE), tmpS.setScalar(d.s)); rocks.setMatrixAt(i, tmpM); }); rocks.instanceMatrix.needsUpdate = true;
  for (const p of pops) { if (p.l <= 0) { if (p.on) { p.e.style.opacity = 0; p.on = false; } continue; } p.l -= dt; p.on = true; const k = 1 - p.l / p.m; tmpV.copy(V(p.x, p.y, 0.9 + k * 1.1)); tmpV.x += root.position.x; tmpV.project(camera); p.e.style.opacity = clamp(p.l / p.m * 2.4, 0, 1); p.e.style.transform = `translate(${((tmpV.x + 1) / 2 * innerWidth).toFixed(1)}px,${((1 - tmpV.y) / 2 * innerHeight).toFixed(1)}px) translate(-50%,-50%) scale(${(1 + 0.35 * Math.max(0, 1 - k * 6)).toFixed(3)})`; }
}
