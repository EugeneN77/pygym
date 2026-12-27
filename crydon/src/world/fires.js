import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { GeoBuilder, rectProfile } from '../core/geo.js';
import { noise3, TAU, damp } from '../core/rng.js';
import { U } from '../render/materials.js';

/**
 * Torches, braziers and the vigil fires the player can kindle. Any number of flames may
 * burn, but only the nearest few own a real PointLight; slots fade out before moving.
 */
export class Fires {
  constructor(rng, S, mats, col, props, ground, slots) {
    this.list = []; this.group = new THREE.Group(); this.group.name = 'fires'; const b = new GeoBuilder();
    const add = (o, bowl, scale, lit, vigil = false) => { this.list.push({ x: o.x, y: bowl, z: o.z, s: scale, lit, k: lit ? 1 : 0, vigil, ph: rng.range(0, 99), rnd: rng.next() }); };
    for (const t of props.torches) {
      if (t.stand) { const s = t.big ? 1.35 : 1; this.brazier(b, t.x, t.y, t.z, s, rng); col.circle(t.x, t.z, 0.45 * s, t.y + 1.4 * s); add(t, t.y + 1.32 * s, 0.95 * s, true); }
      else { b.push(t.x, t.y, t.z, Math.atan2(t.wall[0], t.wall[1])); b.sweep([[0, -0.5, -0.25], [0, -0.35, 0.05], [0, -0.05, 0.12]], rectProfile(0.06, 0.06), [1, 0, 0]); b.loft([[-0.12, 0.05], [0.0, 0.13], [0.14, 0.18]].map(([y, r]) => ({ c: [0, y, 0.12], r })), 9); b.pop(); add({ x: t.x + t.wall[0] * 0.12, z: t.z + t.wall[1] * 0.12 }, t.y + 0.12, 0.6, true); }
    }
    // Vigil fires: cold until the player lights them
    const k = S.court; for (const [x, z, y] of [[-4.6, k.z0 + 11], [4.8, k.z0 + 28], [-4.7, k.z1 - 9], [0, S.naveStart - 20, S.floorY], [2.9, S.naveEnd + 6.5, S.floorY]]) { const gy = y ?? Math.max(ground(x, z), S.water - 0.1); this.brazier(b, x, gy, z, 1.2, rng); col.circle(x, z, 0.55, gy + 1.6); add({ x, z }, gy + 1.32 * 1.2, 1.15, false, true); }
    const iron = new THREE.Mesh(b.build(), mats.rust); iron.castShadow = iron.receiveShadow = true; iron.name = 'iron'; this.group.add(iron);

    const n = this.list.length, q = new THREE.PlaneGeometry(1, 1); q.translate(0, 0.5, 0);
    const g = new THREE.InstancedBufferGeometry(); g.index = q.index; g.attributes.position = q.attributes.position; g.attributes.uv = q.attributes.uv;
    this.aP = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); this.aK = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2); this.aK.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aP', this.aP); g.setAttribute('aK', this.aK); g.instanceCount = n;
    this.list.forEach((f, i) => this.aP.setXYZW(i, f.x, f.y, f.z, f.s));
    const flame = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...U },
      vertexShader: `attribute vec4 aP; attribute vec2 aK; varying vec2 vU; varying float vK,vS; uniform vec4 uWind; uniform float uTime; void main(){ vU=uv; vK=aK.x; vS=aK.y; vec3 V=cameraPosition-aP.xyz; vec3 R=normalize(vec3(V.z,0.,-V.x)); float s=aP.w*(.35+.65*aK.x); vec3 p=aP.xyz+R*position.x*s*.95+vec3(0.,position.y*s*1.55-.12*s,0.); p.xz+=uWind.xy*uWind.z*.030*uv.y*uv.y*s*(1.+.4*sin(uTime*7.+aK.y*30.)); p+=normalize(V)*.12; gl_Position=aK.x>.01?projectionMatrix*viewMatrix*vec4(p,1.):vec4(2.,2.,2.,1.); }`,
      fragmentShader: `varying vec2 vU; varying float vK,vS; uniform sampler2D uNoise; uniform float uTime; void main(){ vec2 p=vec2(vU.x-.5,vU.y); float t=uTime*.85+vS*9.; float n=texture2D(uNoise,vec2(p.x*.55+vS,p.y*.38-t*.42)).g*.7+texture2D(uNoise,vec2(p.x*1.3-vS,p.y*.8-t*.8)).g*.45; p.x+=(n-.55)*.36*p.y;
        float w=.21*pow(max(0.,1.-p.y),.75)*smoothstep(-.02,.16,p.y)+.012; float d=abs(p.x)/w; float f=smoothstep(1.25,.05,d+max(0.,n-.35)*p.y*2.4)*smoothstep(1.,.55,p.y+n*.35); float core=smoothstep(.75,.0,d)*smoothstep(.55,.0,p.y); vec3 c=vec3(1.,.27,.045)*f*2.6+vec3(1.,.62,.22)*f*f*3.4+vec3(1.,.86,.6)*core*f*4.; gl_FragColor=vec4(c*vK*1.25,1.); }` })); flame.frustumCulled = false; flame.renderOrder = 15; flame.name = 'flames'; this.group.add(flame);

    // Embers ride the wind; unlit vigil fires emit slow motes that say "touch me"
    const per = 16, sd = new Float32Array(n * per * 4), op = new Float32Array(n * per * 3), id = new Float32Array(n * per); for (let i = 0; i < n * per; i++) { const f = this.list[Math.floor(i / per)]; op.set([f.x, f.y, f.z], i * 3); sd.set([rng.next(), rng.next(), rng.next(), rng.next()], i * 4); id[i] = Math.floor(i / per); }
    const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.BufferAttribute(op, 3)); eg.setAttribute('aS', new THREE.BufferAttribute(sd, 4)); this.eK = new THREE.BufferAttribute(new Float32Array(n * per * 2), 2); eg.setAttribute('aK', this.eK); this.per = per;
    this.embers = new THREE.Points(eg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...U, uH: { value: 900 } },
      vertexShader: `attribute vec4 aS; attribute vec2 aK; uniform float uTime,uH; uniform vec4 uWind; varying vec3 vC; void main(){ float hint=step(aK.x,.01)*aK.y; float r=hint>0.?.28:.55; float t=fract(uTime*r*(.6+.6*aS.w)+aS.x); vec3 p=position; float a=aS.y*6.28+uTime*(hint>0.?.7:0.); if(hint>0.){ p+=vec3(cos(a),0.,sin(a))*(.55-.35*t)+vec3(0.,t*1.5-.2,0.); vC=vec3(1.,.62,.25)*sin(t*3.14)*1.8*hint; } else { p+=vec3(cos(a),0.,sin(a))*.12*(1.+t)+vec3(uWind.x*uWind.z*.16*t*t,t*(1.5+1.6*aS.z),uWind.y*uWind.z*.16*t*t)+vec3(sin(uTime*5.+aS.x*40.),0.,cos(uTime*4.+aS.y*40.))*.09*t; vC=vec3(1.,.36,.08)*(1.-t)*(1.-t)*aK.x*4.5; } vec4 v=viewMatrix*vec4(p,1.); gl_PointSize=clamp(uH*(hint>0.?.030:.022)/-v.z,1.,14.); gl_Position=dot(vC,vC)>.0001?projectionMatrix*v:vec4(2.,2.,2.,1.); }`,
      fragmentShader: 'varying vec3 vC; void main(){ float d=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(vC*max(0.,1.-d),1.); }' })); this.embers.frustumCulled = false; this.embers.renderOrder = 16; this.embers.name = 'embers'; this.group.add(this.embers);

    this.lights = Array.from({ length: slots }, () => { const l = new THREE.PointLight(new THREE.Color(...CONFIG.light.torchColor), 0, 24, 2); l.userData.f = null; l.userData.k = 0; this.group.add(l); return l; });
    this.hot = null;
  }
  brazier(b, x, y, z, s, rng) {
    b.push(x, y, z, rng.range(0, 3), 0, 0, s); b.loft([[0.86, 0.10], [0.92, 0.24], [1.06, 0.38], [1.24, 0.45], [1.30, 0.46], [1.30, 0.40], [1.16, 0.34]].map(([v, r]) => ({ c: [0, v, 0], r })), 14, null, { cap: true });
    for (let i = 0; i < 3; i++) { const a = i / 3 * TAU, c = Math.cos(a), d = Math.sin(a); b.sweep([[c * 0.42, -0.08, d * 0.42], [c * 0.16, 0.5, d * 0.16], [c * 0.30, 1.0, d * 0.30], [c * 0.46, 1.36, d * 0.46], [c * 0.56, 1.52, d * 0.56]], rectProfile(0.055, 0.055), [-d, 0, c]); }
    b.sweep(Array.from({ length: 12 }, (_, i) => [Math.cos(i / 12 * TAU) * 0.2, 0.42, Math.sin(i / 12 * TAU) * 0.2]), rectProfile(0.04, 0.04), [0, 1, 0], { closed: true }); b.pop();
  }
  get remaining() { return this.list.filter((f) => f.vigil && !f.lit).length; }
  nearestCold(p, r = 2.1) { let best = null, d = r; for (const f of this.list) if (f.vigil && !f.lit) { const q = Math.hypot(f.x - p.x, f.z - p.z); if (q < d && Math.abs(f.y - p.y) < 3) { d = q; best = f; } } return best; }
  kindle(f) { f.lit = true; f.k = 0.02; }
  update(t, dt, eye) {
    this.list.forEach((f, i) => { if (f.lit && f.k < 1) f.k = Math.min(1, f.k + dt * 0.9); this.aK.setXY(i, f.k, f.rnd); const h = f === this.hot ? 1.7 : 1, hint = f.vigil && !f.lit ? h : 0; for (let j = 0; j < this.per; j++) this.eK.setXY(i * this.per + j, f.k, hint); }); this.aK.needsUpdate = this.eK.needsUpdate = true;
    const lit = this.list.filter((f) => f.k > 0.01).map((f) => [Math.hypot(f.x - eye.x, f.y - eye.y, f.z - eye.z) - (f.vigil ? 2 : 0), f]).sort((a, b) => a[0] - b[0]).slice(0, this.lights.length).map((v) => v[1]), held = new Set(this.lights.map((l) => l.userData.f)), F = CONFIG.light.torchFlicker;
    const want = lit.filter((f) => !held.has(f));
    this.lights.forEach((l, i) => { const u = l.userData, keep = u.f && lit.includes(u.f); u.k = damp(u.k, keep ? 1 : 0, keep ? 5 : 9, dt); if (!keep && u.k < 0.04) { u.f = want.shift() ?? null; if (u.f) l.position.set(u.f.x, u.f.y + 0.45 * u.f.s, u.f.z); }
      const f = u.f, fl = f ? 1 + F * (noise3(t * 7 + f.ph, 1, 1) * 0.7 + noise3(t * 17 + f.ph, 5, 2) * 0.5) : 0; l.intensity = f ? CONFIG.light.torchIntensity * u.k * f.k * f.s * fl : 0; U.uL.value[i].set(l.position.x, l.position.y, l.position.z, l.intensity / 60); U.uLC.value[i].set(l.color.r, l.color.g, l.color.b); });
    for (let i = this.lights.length; i < 6; i++) U.uL.value[i].w = 0;
  }
}
