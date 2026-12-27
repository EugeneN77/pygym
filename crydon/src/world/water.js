import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { U, WORLD_GLSL } from '../render/materials.js';
import { SKY_GLSL } from '../render/sky.js';

const RES = 384, DROPS = 8;

/**
 * Flooded courtyard: a GPU height-field wave simulation (rain, wading, sword strikes)
 * driving a surface with planar reflections, depth absorption, duckweed and rain rings.
 */
export class Water {
  constructor(S, bed, quality) {
    this.S = S; this.rect = bed.rect; this.q = quality; this.acc = 0; this.queue = [];
    const opt = { type: THREE.HalfFloatType, format: THREE.RGFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    this.a = new THREE.WebGLRenderTarget(RES, RES, opt); this.b = this.a.clone();
    // Verlet-integrated wave equation: h' = 2h - h_prev + c^2 laplacian(h), damped
    this.sim = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false,
      uniforms: { t: { value: null }, bed: { value: bed.tex }, px: { value: 1 / RES }, c: { value: 0.2 }, k: { value: 0.99 }, lv: U.uWater, tm: U.uTime, rain: U.uRain, d: { value: Array.from({ length: DROPS }, () => new THREE.Vector4()) } },
      vertexShader: 'in vec3 position; in vec2 uv; out vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }',
      fragmentShader: `precision highp float; in vec2 v; out vec4 o; uniform sampler2D t,bed; uniform float px,c,k,lv,tm,rain; uniform vec4 d[${DROPS}];
        float h(vec2 p){ return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5); }
        void main(){ vec2 s=texture(t,v).rg; float L=texture(t,v+vec2(px,0.)).r+texture(t,v-vec2(px,0.)).r+texture(t,v+vec2(0.,px)).r+texture(t,v-vec2(0.,px)).r-4.*s.r;
          float n=(2.*s.r-s.g+c*L)*k; for(int i=0;i<${DROPS};i++){ vec2 q=(v-d[i].xy)/d[i].z; n+=d[i].w*exp(-dot(q,q)*4.); }
          vec2 cell=floor(v*48.); float r=h(cell+floor(tm*30.)*.37); if(r>1.-.0035*rain){ vec2 q=(fract(v*48.)-.5)*6.; n-=.010*exp(-dot(q,q)*3.); }
          float dep=lv-texture(bed,v).r; n*=smoothstep(-.02,.05,dep); o=vec4(clamp(n,-.35,.35),s.r,0.,1.); }` });
    this.scene = new THREE.Scene(); this.cam = new THREE.Camera(); const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.sim); q.frustumCulled = false; this.scene.add(q); this.owned = [q.geometry, bed.tex, this.sim];

    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }); this.vcam = new THREE.PerspectiveCamera(); this.tm = new THREE.Matrix4();
    const g = new THREE.PlaneGeometry(bed.rect.z, bed.rect.w); g.rotateX(-Math.PI / 2); g.translate(bed.rect.x + bed.rect.z / 2, 0, bed.rect.y + bed.rect.w / 2);
    this.mat = new THREE.ShaderMaterial({ transparent: true, premultipliedAlpha: true, depthWrite: true,
      uniforms: { ...U, tR: { value: this.rt.texture }, tS: { value: null }, tBed: { value: bed.tex }, uRect: { value: bed.rect }, uTM: { value: this.tm }, uMurk: { value: new THREE.Vector3(...CONFIG.water.murk) }, uRefl: { value: CONFIG.water.reflection }, tSun: { value: null }, uSunM: { value: new THREE.Matrix4() } },
      vertexShader: `uniform mat4 uTM; varying vec3 vP; varying vec4 vR; void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; vR=uTM*w; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `precision highp sampler2DShadow; varying vec3 vP; varying vec4 vR; ${WORLD_GLSL} ${SKY_GLSL}
        uniform sampler2D tR,tS,tBed; uniform vec4 uRect; uniform vec3 uMurk; uniform float uRefl; uniform sampler2DShadow tSun; uniform mat4 uSunM; uniform vec4 uL[6]; uniform vec3 uLC[6];
        float hh(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        // expanding rain rings on a jittered grid; returns the slope of the ring profile
        vec2 rings(vec2 p,float t){ vec2 g=vec2(0.); for(int l=0;l<2;l++){ vec2 q=p*(l==0?2.6:4.3)+float(l)*7.; vec2 id=floor(q); for(int i=0;i<4;i++){ vec2 c=id+vec2(i&1,i>>1)-step(fract(q),vec2(.5)); float r=hh(c+3.1); float ph=t*(.9+.5*r)+r*9.; float n=floor(ph), f=fract(ph); if(hh(c+n)>uRain) continue; vec2 o=c+.5+(vec2(hh(c+n*1.3),hh(c+n*2.1))-.5)*.7; vec2 v=q-o; float d=length(v); float w=d-f*.95; g+=v/(d+1e-3)*sin(w*30.)*exp(-w*w*120.)*(1.-f)*.34; } } return g; }
        void main(){ vec2 uv=(vP.xz-uRect.xy)/uRect.zw; float bed=texture2D(tBed,uv).r, dep=uWater-bed; if(dep<.004) discard;
          vec3 V=cameraPosition-vP; float dist=length(V); V/=dist; float px=1./${RES}.; vec2 cs=uRect.zw/${RES}.;
          vec2 g=vec2(texture2D(tS,uv-vec2(px,0.)).r-texture2D(tS,uv+vec2(px,0.)).r,texture2D(tS,uv-vec2(0.,px)).r-texture2D(tS,uv+vec2(0.,px)).r)/(2.*cs)*1.4;
          float open=exposure(vP+vec3(0.,.1,0.)), near=smoothstep(26.,6.,dist); g+=rings(vP.xz,uTime)*open*near;
          vec2 w=uWind.xy*uTime; float a=texture2D(uNoise,vP.xz*.21-w*.022).g, b=texture2D(uNoise,vP.xz*.21-w*.022+vec2(.013,0.)).g, c=texture2D(uNoise,vP.xz*.21-w*.022+vec2(0.,.013)).g; g+=vec2(a-b,a-c)*.55*(.5+uWind.w)*smoothstep(70.,10.,dist);
          vec3 N=normalize(vec3(g.x,1.,g.y));
          float ndv=clamp(dot(N,V),.02,1.), F=.02+.98*pow(1.-ndv,5.); vec4 r=vR; r.xy+=N.xz*r.w*.075*smoothstep(0.,.25,dep); vec3 R=texture2DProj(tR,r).rgb;
          float sv=skyVis(vP,vec3(0.,1.,0.)); vec4 q=uSunM*vec4(vP,1.); float sh=texture(tSun,vec3(q.xy,q.z-.0006));
          vec3 H=normalize(V+uSunDir); float sp=pow(max(dot(N,H),0.),420.)*46.; vec3 col=R*F*uRefl+uSunCol*sp*sh*F*3.;
          for(int i=0;i<6;i++){ if(uL[i].w<=0.) continue; vec3 l=uL[i].xyz-vP; float d2=dot(l,l); l*=inversesqrt(d2); col+=uLC[i]*uL[i].w*60./(d2+1.)*pow(max(dot(N,normalize(V+l)),0.),190.)*7.*(F+.03); }
          float ab=1.-exp(-dep*(2.6+2.2/ndv*.35)); vec3 body=uMurk*(sv*1.4+.15)+uMurk*uSunCol*sh*.38+caustic(vP.xz)*uMurk*uSunCol*sh*.10;
          // duckweed rafts gather in still corners and part around ripples
          float dm=texture2D(uNoise,vP.xz*.027+.3).r*.75+texture2D(uNoise,vP.xz*.24).g*.36+smoothstep(4.,15.,abs(vP.x))*.13-smoothstep(.35,.0,dep)*.05; float sim=abs(texture2D(tS,uv).r); float weed=smoothstep(.72,.78,dm-sim*3.)*step(.03,dep);
          float sp2=texture2D(uNoise,vP.xz*2.7).a; vec3 wc=mix(vec3(.028,.052,.010),vec3(.105,.150,.030),smoothstep(.5,.1,sp2))*(sv*.42+uSunCol*sh*.24+.03); weed*=smoothstep(.62,.42,sp2)*.94+.02;
          F*=1.-weed*.85; col*=1.-weed*.85; vec3 o=col+body*ab*(1.-F)*(1.-weed)+wc*weed; float al=1.-(1.-ab)*(1.-F)*(1.-weed); float edge=smoothstep(.0,.05,dep); gl_FragColor=vec4(o*edge,al*edge); }` });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.position.y = S.water; this.mesh.name = 'water'; this.mesh.renderOrder = 5;
    this._n = new THREE.Vector3(0, 1, 0);
  }
  /** Disturb the surface at world x, z. Radius in metres; negative strength pushes down. */
  drop(x, z, radius, strength) { if (this.queue.length < 32) this.queue.push([(x - this.rect.x) / this.rect.z, (z - this.rect.y) / this.rect.w, radius / this.rect.z, strength]); }
  step(renderer, dt) {
    this.acc = Math.min(this.acc + dt, 0.05); const u = this.sim.uniforms; u.c.value = CONFIG.water.waveSpeed; u.k.value = CONFIG.water.damping;
    while (this.acc >= 1 / 60) { this.acc -= 1 / 60; for (let i = 0; i < DROPS; i++) { const d = this.queue.shift(); d ? u.d.value[i].set(...d) : u.d.value[i].set(0, 0, 1, 0); }
      u.t.value = this.a.texture; renderer.setRenderTarget(this.b); renderer.render(this.scene, this.cam); [this.a, this.b] = [this.b, this.a]; }
    this.mat.uniforms.tS.value = this.a.texture;
  }
  /** Mirror the camera in the flood plane, clipping everything below it (oblique near plane). */
  reflect(renderer, scene, camera, w, h, sun, hide) {
    this.mat.uniforms.tSun.value = sun.shadow.map.depthTexture; this.mat.uniforms.uSunM.value.copy(sun.shadow.matrix);
    const y = this.S.water, e = camera.matrixWorld.elements; if (e[13] < y) return;
    const W = Math.max(8, Math.round(w * this.q.reflection)), H = Math.max(8, Math.round(h * this.q.reflection)); if (this.rt.width !== W || this.rt.height !== H) this.rt.setSize(W, H);
    const v = this.vcam, p = new THREE.Vector3(e[12], 2 * y - e[13], e[14]), f = new THREE.Vector3(-e[8], e[9], -e[10]);
    v.position.copy(p); v.up.set(e[4], -e[5], e[6]); v.lookAt(p.clone().add(f)); v.near = camera.near; v.far = camera.far; v.updateMatrixWorld(); v.projectionMatrix.copy(camera.projectionMatrix);
    this.tm.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(v.projectionMatrix).multiply(v.matrixWorldInverse);
    const pl = new THREE.Plane(this._n, -y + 0.02).applyMatrix4(v.matrixWorldInverse), c = new THREE.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), m = v.projectionMatrix.elements;
    const q = new THREE.Vector4((Math.sign(c.x) + m[8]) / m[0], (Math.sign(c.y) + m[9]) / m[5], -1, (1 + m[10]) / m[14]); c.multiplyScalar(2 / c.dot(q)); m[2] = c.x; m[6] = c.y; m[10] = c.z + 1; m[14] = c.w; v.projectionMatrixInverse.copy(v.projectionMatrix).invert();
    const vis = hide.map((o) => o.visible); this.mesh.visible = false; hide.forEach((o) => { o.visible = false; }); const au = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(this.rt); renderer.clear(); renderer.render(scene, v);
    renderer.shadowMap.autoUpdate = au; this.mesh.visible = true; hide.forEach((o, i) => { o.visible = vis[i]; });
  }
}
