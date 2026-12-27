import * as THREE from 'three';
import { CONFIG, QUALITY } from '../config.js';
import { U } from './materials.js';
import { SKY_GLSL } from './sky.js';
import { clamp } from '../core/rng.js';

const VS = 'in vec3 position; in vec2 uv; out vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
const pass = (frag, uniforms, defines = {}) => new THREE.RawShaderMaterial({
  glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, uniforms, defines, vertexShader: VS,
  fragmentShader: `precision highp float; precision highp sampler2DShadow; in vec2 vUv;\n${frag}`,
});
const v2 = () => new THREE.Vector2(), hdr = { type: THREE.HalfFloatType, depthBuffer: false };

/**
 * Frame graph:
 *   scene (HDR, MSAA) -> half-res [volumetric light + AO] -> bilateral blur x2
 *                     -> bloom pyramid -> composite, tone map, grade -> canvas
 */
export class Pipeline {
  constructor(renderer, lights) {
    this.r = renderer; this.q = QUALITY[CONFIG.quality]; this.scale = this.q.maxScale; this.lights = lights;
    this.scene = new THREE.Scene(); this.cam = new THREE.Camera();
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.scene.add(this.quad);
    const depth = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    this.main = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: this.q.msaa, depthTexture: depth });
    this.volA = new THREE.WebGLRenderTarget(4, 4, { ...hdr, count: 2 }); this.volB = new THREE.WebGLRenderTarget(4, 4, { ...hdr, count: 2 });
    for (const rt of [this.volA, this.volB]) rt.textures[1].minFilter = rt.textures[1].magFilter = THREE.NearestFilter;
    this.mips = Array.from({ length: 5 }, () => [new THREE.WebGLRenderTarget(4, 4, hdr), new THREE.WebGLRenderTarget(4, 4, hdr)]);
    const cam = { uNear: { value: 0.1 }, uFar: { value: 900 } };
    this.vol = pass(/* glsl */`
      layout(location=0) out vec4 oV; layout(location=1) out vec4 oA;
      uniform sampler2D tDepth; uniform mat4 uInvProj, uCamW, uShadowM; uniform sampler2DShadow tShadow; uniform vec3 uEye; uniform vec2 uRes, uFull;
      uniform float uNear, uFar, uTime, uDens, uFall, uG, uShafts, uMax, uAO, uWater; uniform vec3 uSunDir, uSunCol; uniform sampler2D uNoise; uniform vec4 uWind;
      uniform highp sampler3D uSkyVol; uniform vec3 uVolMin, uVolSize;
      uniform vec4 uL[6]; uniform vec3 uLC[6]; uniform vec4 uNave; uniform vec2 uNaveY;
      ${SKY_GLSL}
      float linZ(float d){ float z=d*2.-1.; return 2.*uNear*uFar/(uFar+uNear-z*(uFar-uNear)); }
      vec3 vpos(vec2 uv){ float d=texture(tDepth,uv).r; vec4 p=uInvProj*vec4(uv*2.-1.,d*2.-1.,1.); return p.xyz/p.w; }
      float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
      bool inNave(vec3 p){ return abs(p.x)<uNave.x&&p.z<uNave.y&&p.z>uNave.z&&p.y<uNaveY.y; }
      float dens(vec3 p){ if(inNave(p)){ float n=texture(uNoise,p.xz*.035+vec2(uTime*.006,p.y*.03)).r; return uDens*uNave.w*(.45+1.1*n); }  // still air, thick with dust
        float h=max(p.y-uWater,0.); vec2 w=uWind.xy*uTime*.55; float n=texture(uNoise,(p.xz-w)*.016+p.y*.011).r*.7+texture(uNoise,(p.xz-w*1.6)*.055-p.y*.03).g*.5;
        return uDens*(exp(-h*uFall)*(.35+1.25*n)+1.5*exp(-h*.75)*smoothstep(.42,.75,n)); }
      void main(){
        float d0=texture(tDepth,vUv).r; vec3 P=vpos(vUv); float dist=min(length(P),uFar); vec3 dir=normalize(mat3(uCamW)*P);
        bool sky=d0>=.99999; if(sky) dist=620.;
        float jit=ign(gl_FragCoord.xy); float mu=dot(dir,uSunDir), g=uG;
        float ph=(1.-g*g)/(12.566*pow(1.+g*g-2.*g*mu,1.5))+.030;               // Henyey-Greenstein + isotropic floor
        vec3 ambC=vec3(.104,.146,.150); vec3 L=vec3(0.); float T=1.; float end=min(dist,uMax); float t0=0.;
        for(int i=0;i<STEPS;i++){ // exponential step spacing: dense near the eye, sparse far away
          float k1=float(i+1)/float(STEPS); float t1=end*(exp(k1*2.6)-1.)/(12.4637); float dt=t1-t0; float t=t0+dt*jit; vec3 p=uEye+dir*t; t0=t1;
          float s=dens(p); vec4 q=uShadowM*vec4(p,1.); float lit=1.; if(all(lessThan(abs(q.xyz-.5),vec3(.499)))) lit=texture(tShadow,vec3(q.xy,q.z-.0008));
          vec3 vq=(p-uVolMin)/uVolSize; float sv=(any(greaterThan(abs(vq.xz-.5),vec2(.49))))?.8:texture(uSkyVol,clamp(vq.xzy,.001,.999)).r;
          vec3 sc=uSunCol; if(lit>.01&&inNave(p)){ // follow the beam back to the window it came through and pick up some of its colour
            float wx=sign(uSunDir.x)*uNaveY.x; vec3 e=p+uSunDir*((wx-p.x)/uSunDir.x); float h=texture(uNoise,vec2(e.z,e.y)*.045).r*2.2; sc*=mix(vec3(1.),.55+.75*cos(6.2832*(h+vec3(0.,.36,.70))),.42)*1.9; }
          vec3 S=sc*lit*ph*uShafts+ambC*(.10+.90*sv); float a=exp(-s*dt); L+=T*S*(1.-a); T*=a; }
        if(dist>uMax){ // closed-form tail of the exponential height fog
          float y0=max(uEye.y+dir.y*uMax-uWater,0.), ky=dir.y*uFall; float len=dist-uMax; float od=uDens*.95*exp(-y0*uFall)*(abs(ky)<1e-4?len:(1.-exp(-ky*len))/ky);
          float a=exp(-max(od,0.)); vec3 hc=skyRadiance(normalize(vec3(dir.x,max(dir.y,.03),dir.z)),uSunDir,uNoise,uTime); L+=T*mix(ambC,hc*.9,.65)*(1.-a); T*=a; }
        for(int i=0;i<6;i++){ if(uL[i].w<=0.) continue; // airlight integral of a point source along the view ray
          vec3 v=uL[i].xyz-uEye; float b=dot(v,dir); float h=sqrt(max(dot(v,v)-b*b,.05)); float I=(atan((dist-b)/h)+atan(b/h))/h; L+=uLC[i]*uL[i].w*I*uDens*(inNave(uL[i].xyz)?min(uNave.w,2.2):1.6)*.115; }
        // Ambient occlusion: horizon-weighted taps on a rotated spiral in view space
        float ao=0.; float z=-P.z;
        if(!sky&&z<90.){ vec2 px=1./uFull; vec3 r1=vpos(vUv+vec2(px.x,0.))-P,l1=P-vpos(vUv-vec2(px.x,0.)),u1=vpos(vUv+vec2(0.,px.y))-P,b1=P-vpos(vUv-vec2(0.,px.y));
          vec3 N=normalize(cross(abs(r1.z)<abs(l1.z)?r1:l1,abs(u1.z)<abs(b1.z)?u1:b1)); float R=mix(.55,2.2,smoothstep(4.,40.,z)); float rs=min(R/z*.95,.16);
          for(int i=0;i<9;i++){ float a=(float(i)+jit)*2.4+jit*6.28, r=(float(i)+.6)/9.*rs; vec3 v=vpos(vUv+vec2(cos(a)*uRes.y/uRes.x,sin(a))*r)-P; float vv=dot(v,v); ao+=max(0.,dot(v,N)-.012*z*.12-.008)/(vv+.02)*smoothstep(R*R*2.2,R*R*.3,vv); }
          ao=clamp(1.-ao*uAO*.30*R,0.,1.); ao=mix(ao,1.,smoothstep(50.,90.,z)); } else ao=1.;
        oV=vec4(L,T); oA=vec4(ao,sky?600.:z,0.,1.); }`, {
      tDepth: { value: depth }, tShadow: { value: null }, uShadowM: { value: new THREE.Matrix4() }, uInvProj: { value: new THREE.Matrix4() }, uCamW: { value: new THREE.Matrix4() },
      uEye: { value: new THREE.Vector3() }, uRes: { value: v2() }, uFull: { value: v2() }, ...cam, uTime: U.uTime, uWind: U.uWind, uWater: U.uWater,
      uDens: { value: 0 }, uFall: { value: 0 }, uG: { value: 0 }, uShafts: { value: 1 }, uMax: { value: 100 }, uAO: { value: 1 }, uSunDir: U.uSunDir, uSunCol: U.uSunCol,
      uNoise: U.uNoise, uSkyVol: U.uSkyVol, uVolMin: U.uVolMin, uVolSize: U.uVolSize,
      uL: U.uL, uLC: U.uLC, uNave: { value: new THREE.Vector4() }, uNaveY: { value: v2() },
    }, { STEPS: this.q.volSteps });
    this.blur = pass(/* glsl */`layout(location=0) out vec4 oV; layout(location=1) out vec4 oA; uniform sampler2D tV,tA; uniform vec2 uDir;
      void main(){ vec4 c=texture(tV,vUv); vec4 a=texture(tA,vUv); float W=1.; vec4 s=c; float ao=a.r;
        for(int i=-4;i<=4;i++){ if(i==0) continue; vec2 u=vUv+uDir*float(i); vec4 A=texture(tA,u); float w=exp(-float(i*i)*.08)*exp(-abs(A.g-a.g)/(a.g*.05+.05)); s+=texture(tV,u)*w; ao+=A.r*w; W+=w; }
        oV=s/W; oA=vec4(ao/W,a.g,0.,1.); }`, { tV: { value: null }, tA: { value: null }, uDir: { value: v2() } });
    this.down = pass(/* glsl */`out vec4 o; uniform sampler2D t; uniform vec2 px; uniform float first;
      vec3 S(vec2 d){ vec3 c=min(texture(t,vUv+d*px).rgb,vec3(24.)); return first>.5? c/(1.+max(c.r,max(c.g,c.b))) : c; }
      void main(){ vec3 c=S(vec2(0.))*.125+(S(vec2(-2,-2))+S(vec2(2,-2))+S(vec2(-2,2))+S(vec2(2,2)))*.03125+(S(vec2(0,-2))+S(vec2(-2,0))+S(vec2(2,0))+S(vec2(0,2)))*.0625+(S(vec2(-1,-1))+S(vec2(1,-1))+S(vec2(-1,1))+S(vec2(1,1)))*.125;
        if(first>.5) c=c/max(1.-max(c.r,max(c.g,c.b)),.04); o=vec4(c,1.); }`, { t: { value: null }, px: { value: v2() }, first: { value: 0 } });
    this.up = pass(/* glsl */`out vec4 o; uniform sampler2D t,b; uniform vec2 px; uniform float k;
      void main(){ vec3 c=texture(t,vUv).rgb*4.; for(int i=0;i<4;i++){ vec2 s=vec2(i&1,i>>1)*2.-1.; c+=texture(t,vUv+s*px).rgb; c+=texture(t,vUv+(i<2?vec2(s.x,0.):vec2(0.,s.x))*px).rgb*2.; }
        o=vec4(c/16.*k+texture(b,vUv).rgb,1.); }`, { t: { value: null }, b: { value: null }, px: { value: v2() }, k: { value: 1 } });
    this.comp = pass(/* glsl */`out vec4 o; uniform sampler2D tC,tV,tA,tB,tDepth; uniform vec2 uHalf,uFull; uniform float uNear,uFar,uBloom,uExp,uVig,uGrain,uSat,uCon,uTime,uFade,uHurt;
      float linZ(float d){ float z=d*2.-1.; return 2.*uNear*uFar/(uFar+uNear-z*(uFar-uNear)); }
      vec3 aces(vec3 v){ v=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*v; v=(v*(v+.0245786)-.000090537)/(v*(.983729*v+.4329510)+.238081);
        return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*v,0.,1.); }
      void main(){ vec2 px=1./uFull; vec3 c=texture(tC,vUv).rgb; 
        vec3 nb=(texture(tC,vUv+vec2(px.x,0.)).rgb+texture(tC,vUv-vec2(px.x,0.)).rgb+texture(tC,vUv+vec2(0.,px.y)).rgb+texture(tC,vUv-vec2(0.,px.y)).rgb)*.25;
        c=max(c+clamp((c-nb)*.35,-.12*c-.004,.12*c+.004),0.);                                        // gentle local sharpen
        float d=texture(tDepth,vUv).r, z=d>=.99999?600.:linZ(d); vec2 f=vUv*uHalf-.5, b=floor(f), w=f-b; vec4 V=vec4(0.); float ao=0.,W=0.;
        for(int i=0;i<4;i++){ vec2 k=vec2(i&1,i>>1); vec2 u=(b+k+.5)/uHalf; vec4 A=texture(tA,u); float q=mix(1.-w.x,w.x,k.x)*mix(1.-w.y,w.y,k.y)*(1./(.02+abs(A.g-z)/z))+1e-5; V+=texture(tV,u)*q; ao+=A.r*q; W+=q; }
        V/=W; ao/=W; c=c*mix(vec3(ao),vec3(1.),.12)*V.a+V.rgb; c=mix(c,texture(tB,vUv).rgb,uBloom); c*=uExp;
        vec2 q=vUv-.5; c*=1.-uVig*smoothstep(.16,.62,dot(q,q)*1.7); c=aces(c); float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,uSat);
        c=mix(c*vec3(.93,1.02,1.035),c*vec3(1.045,1.,.94),smoothstep(.06,.62,l));                     // teal shadows, ember highlights
        c=pow(max(c,0.),vec3(1./2.2)); c=mix(c,smoothstep(0.,1.,c),(uCon-1.)*3.);
        c=mix(c,vec3(l*.5+.03,0.,0.),uHurt*smoothstep(.08,.5,dot(q,q)));
        float n=fract(sin(dot(gl_FragCoord.xy+fract(uTime)*61.,vec2(12.9898,78.233)))*43758.5453); c+=(n-.5)*uGrain*(1.-l*.6); o=vec4(c*uFade,1.); }`, {
      tC: { value: this.main.texture }, tV: { value: null }, tA: { value: null }, tB: { value: null }, tDepth: { value: depth }, uHalf: { value: v2() }, uFull: { value: v2() }, ...cam,
      uBloom: { value: 0 }, uExp: { value: 1 }, uVig: { value: 0 }, uGrain: { value: 0 }, uSat: { value: 1 }, uCon: { value: 1 }, uTime: U.uTime, uFade: { value: 1 }, uHurt: { value: 0 },
    });
    this.camU = cam; this.acc = 0; this.n = 0; this.cool = 0;
  }
  setSize(w, h) {
    this.w = w; this.h = h; const W = Math.max(8, Math.round(w * this.scale)), H = Math.max(8, Math.round(h * this.scale));
    this.main.setSize(W, H); const hw = W >> 1, hh = H >> 1; this.volA.setSize(hw, hh); this.volB.setSize(hw, hh);
    let mw = hw, mh = hh; for (const m of this.mips) { m[0].setSize(mw, mh); m[1].setSize(mw, mh); mw = Math.max(2, mw >> 1); mh = Math.max(2, mh >> 1); }
  }
  blit(mat, target) { this.quad.material = mat; this.r.setRenderTarget(target); this.r.render(this.scene, this.cam); }

  render(scene, camera) {
    const r = this.r, V = this.vol.uniforms, F = CONFIG.fog, P = CONFIG.post, W = this.main.width, H = this.main.height;
    r.setRenderTarget(this.main); r.clear(); r.render(scene, camera);
    this.camU.uNear.value = camera.near; this.camU.uFar.value = camera.far;
    const sh = this.lights.sun.shadow;
    V.tShadow.value = sh.map.depthTexture; V.uShadowM.value.copy(sh.matrix); V.uInvProj.value.copy(camera.projectionMatrixInverse); V.uCamW.value.copy(camera.matrixWorld); V.uEye.value.setFromMatrixPosition(camera.matrixWorld);
    V.uRes.value.set(this.volA.width, this.volA.height); V.uFull.value.set(W, H); const K = CONFIG.cathedral, ax = K.naveHalf + K.aisleWidth; V.uNave.value.set(ax, -10, -10 - K.bays * K.bayLength, F.interior); V.uNaveY.value.set(ax, K.naveHeight); V.uDens.value = F.density; V.uFall.value = F.heightFalloff; V.uG.value = F.anisotropy; V.uShafts.value = F.shafts; V.uMax.value = F.maxDistance; V.uAO.value = P.ao;
    this.blit(this.vol, this.volA);
    const B = this.blur.uniforms;
    for (const [src, dst, x, y] of [[this.volA, this.volB, 1, 0], [this.volB, this.volA, 0, 1]]) {
      B.tV.value = src.textures[0]; B.tA.value = src.textures[1]; B.uDir.value.set(x / src.width, y / src.height); this.blit(this.blur, dst);
    }
    // bloom: 13-tap downsample pyramid (Karis-weighted first level), tent upsample
    const D = this.down.uniforms, Up = this.up.uniforms; let src = this.main;
    this.mips.forEach((m, i) => { D.t.value = src.texture; D.px.value.set(1 / src.width, 1 / src.height); D.first.value = i === 0 ? 1 : 0; this.blit(this.down, m[0]); src = m[0]; });
    for (let i = this.mips.length - 2; i >= 0; i--) { const lo = i === this.mips.length - 2 ? this.mips[i + 1][0] : this.mips[i + 1][1];
      Up.t.value = lo.texture; Up.b.value = this.mips[i][0].texture; Up.px.value.set(1 / lo.width, 1 / lo.height); Up.k.value = 0.9; this.blit(this.up, this.mips[i][1]); }
    const C = this.comp.uniforms; C.tV.value = this.volA.textures[0]; C.tA.value = this.volA.textures[1]; C.tB.value = this.mips[0][1].texture; C.uHalf.value.set(this.volA.width, this.volA.height); C.uFull.value.set(W, H);
    C.uBloom.value = P.bloom / 2.2; C.uExp.value = CONFIG.light.exposure * (this.adaptation ?? 1); C.uVig.value = P.vignette; C.uGrain.value = P.grain; C.uSat.value = P.saturation; C.uCon.value = P.contrast;
    this.blit(this.comp, null);
  }

  /** Dynamic resolution: average the frame time, then step the internal scale. */
  adapt(dt) {
    this.acc += dt; this.n++; this.cool -= dt;
    if (this.acc < 0.75) return;
    const ms = (this.acc / this.n) * 1000; this.acc = 0; this.n = 0;
    if (this.cool > 0) return;
    const s = this.scale; let t = s;
    if (ms > 18.5) t = s - (ms > 26 ? 0.15 : 0.07); else if (ms < 16.9 && s < this.q.maxScale) t = s + 0.05;
    t = clamp(t, this.q.minScale, this.q.maxScale);
    if (Math.abs(t - s) > 0.02) { this.scale = t; this.setSize(this.w, this.h); this.cool = t > s ? 4 : 1.2; }
  }
}
