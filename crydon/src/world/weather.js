import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { U, WORLD_GLSL } from '../render/materials.js';
import { RAD, noise3 } from '../core/rng.js';

const inst = (base, attrs, n) => { const g = new THREE.InstancedBufferGeometry(); g.index = base.index; g.attributes.position = base.attributes.position; g.attributes.uv = base.attributes.uv; for (const [k, [arr, s]] of Object.entries(attrs)) g.setAttribute(k, new THREE.InstancedBufferAttribute(arr, s)); g.instanceCount = n; return g; };
const rnd = (rng, n, s) => { const a = new Float32Array(n * s); for (let i = 0; i < a.length; i++) a[i] = rng.next(); return a; };
const VSH = 'precision highp sampler2DShadow;';

/** Rain, splashes, drifting leaves and fireflies. All motion is evaluated in vertex shaders. */
export function buildWeather(rng, S, bakes, density) {
  const group = new THREE.Group(), quad = new THREE.PlaneGeometry(1, 1), W = CONFIG.weather; group.name = 'weather';
  const add = (name, g, m, order) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = order; o.name = name; group.add(o); return o; };
  const base = { transparent: true, depthWrite: false };
  // Streaks live in a box that wraps around the camera; each drop is dropped if a roof is above it
  const n = Math.round(W.rainDrops * density);
  add('rain', inst(quad, { aR: [rnd(rng, n, 4), 4] }, n), new THREE.ShaderMaterial({ ...base, uniforms: { ...U }, blending: THREE.AdditiveBlending,
    vertexShader: `${VSH} attribute vec4 aR; varying float vA; varying vec2 vU; varying vec3 vL; ${WORLD_GLSL} uniform vec4 uL[6]; uniform vec3 uLC[6];
      void main(){ vU=uv; vec3 B=vec3(30.,20.,30.); float sp=11.+4.*aR.w; vec3 v=vec3(uWind.x*uWind.z*(.55+.5*uWind.w),-sp,uWind.y*uWind.z*(.55+.5*uWind.w)); vec3 p=aR.xyz*B+v*uTime; vec3 c=cameraPosition; p=mod(p-c+B*.5,B)-B*.5+c;
        float e=exposure(p)*step(aR.w,uRain)*step(uWater,p.y); vec3 d=normalize(v), V=normalize(p-c); vec3 s=normalize(cross(d,V)); float ds=distance(p,c); float w=.0055+ds*.00075; vec3 q=p+d*(position.y)*(.42+.3*aR.w)+s*position.x*w;
        vA=e*smoothstep(.7,2.2,ds)*smoothstep(16.,8.,ds)*.30; vL=vec3(.26,.31,.29)*skyVis(p,vec3(0.,1.,0.))+uSunCol*.10*pow(max(dot(V,uSunDir),0.),4.); for(int i=0;i<6;i++){ vec3 l=uL[i].xyz-p; vL+=uLC[i]*uL[i].w*4./(dot(l,l)+1.5); }
        gl_Position=e>.05? projectionMatrix*viewMatrix*vec4(q,1.) : vec4(2.,2.,2.,1.); }`,
    fragmentShader: 'varying float vA; varying vec2 vU; varying vec3 vL; void main(){ float a=(1.-abs(vU.x*2.-1.))*smoothstep(0.,.25,vU.y)*smoothstep(1.,.6,vU.y); gl_FragColor=vec4(vL*a*vA*2.2,1.); }' }), 20);
  // Splashes read the landing height from the top-down depth map, so they hit steps, statues and roofs
  const m = Math.round(1500 * density);
  add('splashes', inst(quad, { aR: [rnd(rng, m, 4), 4] }, m), new THREE.ShaderMaterial({ ...base, uniforms: { ...U, uTop: { value: bakes.top }, uRange: { value: bakes.top - bakes.bottom }, uCourt: { value: new THREE.Vector4(S.court.x, S.court.z0 - 4, S.court.z1, 0) } }, blending: THREE.AdditiveBlending,
    vertexShader: `${VSH} attribute vec4 aR; varying float vA,vF; varying vec2 vU; varying vec3 vL; ${WORLD_GLSL} uniform sampler2D uRainDepth; uniform float uTop,uRange; uniform vec4 uCourt; uniform vec4 uL[6]; uniform vec3 uLC[6];
      float h(vec2 p){ return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5); }
      void main(){ vU=uv; float ph=uTime*(3.2+aR.w)+aR.z*17., k=floor(ph); vF=fract(ph); vec2 r=vec2(h(aR.xy+k*.13),h(aR.yx+k*.29)); vec2 x=cameraPosition.xz+(r-.5)*26.; vec4 q=uRainMat*vec4(x.x,0.,x.y,1.); float y=uTop-textureLod(uRainDepth,q.xy,0.).r*uRange;
        if(abs(x.x)<uCourt.x&&x.y>uCourt.y&&x.y<uCourt.z) y=max(y,uWater); vec3 p=vec3(x.x,y,x.y); float ds=distance(p,cameraPosition); float s=(.05+.09*aR.w)*(.5+vF*.9); vec3 R=normalize(cross(vec3(0.,1.,0.),cameraPosition-p)); p+=R*position.x*s*1.5+vec3(0.,(position.y+.5)*s*1.25*(1.-vF*.5),0.);
        vA=step(aR.w,uRain)*smoothstep(13.,5.,ds)*(1.-vF)*step(y,cameraPosition.y+4.); vL=vec3(.20,.24,.22)*skyVis(p,vec3(0.,1.,0.))+uSunCol*.05; for(int i=0;i<6;i++){ vec3 l=uL[i].xyz-p; vL+=uLC[i]*uL[i].w*3./(dot(l,l)+1.); }
        gl_Position=vA>.01? projectionMatrix*viewMatrix*vec4(p,1.):vec4(2.,2.,2.,1.); }`,
    fragmentShader: `varying float vA,vF; varying vec2 vU; varying vec3 vL; void main(){ vec2 p=vec2(vU.x*2.-1.,vU.y); float a=0.; for(int i=0;i<5;i++){ float f=(float(i)-2.)*.36; vec2 c=vec2(f*(.5+vF),.25+.55*sin(vF*3.1)*(1.-abs(f)*.6)); a+=smoothstep(.11,.0,length((p-c)*vec2(1.,.55))); } a+=smoothstep(.10,.0,abs(length(p*vec2(1.,2.6))-vF*.9))*.5; gl_FragColor=vec4(vL*a*vA*.5,1.); }` }), 21);
  // Leaves torn loose by gusts
  const l = Math.round(150 * density);
  add('leaves', inst(quad, { aR: [rnd(rng, l, 4), 4] }, l), new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...U },
    vertexShader: `${VSH} attribute vec4 aR; varying vec2 vU; varying vec3 vC; ${WORLD_GLSL}
      void main(){ vU=uv; vec3 B=vec3(44.,15.,44.); float t=uTime; vec3 v=vec3(uWind.x*uWind.z*.42,-.55-.4*aR.w,uWind.y*uWind.z*.42); vec3 p=aR.xyz*B+v*t+vec3(sin(t*1.3+aR.x*40.),sin(t*2.1+aR.y*30.)*.4,cos(t*1.1+aR.z*40.))*.8; vec3 c=cameraPosition+vec3(0.,3.,0.); p=mod(p-c+B*.5,B)-B*.5+c;
        float a=t*(2.+3.*aR.w)+aR.x*30., b=t*1.7+aR.y*20.; mat3 M=mat3(cos(a),0.,sin(a),0.,1.,0.,-sin(a),0.,cos(a))*mat3(1.,0.,0.,0.,cos(b),-sin(b),0.,sin(b),cos(b)); vec3 q=p+M*vec3(position.x*.07,position.y*.13,0.)*(.7+.8*aR.w)*smoothstep(.8,3.5,distance(p,cameraPosition));
        float e=exposure(p); vC=mix(vec3(.10,.12,.03),vec3(.22,.12,.03),step(.6,aR.w))*(skyVis(p,vec3(0.,1.,0.))*.45+uSunCol*.10); gl_Position=e>.4&&p.y>uWater? projectionMatrix*viewMatrix*vec4(q,1.):vec4(2.,2.,2.,1.); }`,
    fragmentShader: 'varying vec2 vU; varying vec3 vC; void main(){ float d=.5*sin(3.14*pow(vU.y,.7))-abs(vU.x-.5); if(d<0.) discard; gl_FragColor=vec4(vC*(.7+.3*step(.03,abs(vU.x-.5))),1.); }' }), 0);
  // Fireflies: the only living light left
  const f = Math.round(170 * density), pos = new Float32Array(f * 3); for (let i = 0; i < f; i++) { const s = rng.sign(), inside = rng.chance(0.16); pos.set(inside ? [rng.range(-12, 12), S.floorY + rng.range(0.4, 6), rng.range(S.naveEnd, -14)] : [s * rng.range(9, 38), S.water + rng.range(0.3, 4.5), rng.range(4, S.court.z1 + 12)], i * 3); }
  const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); const pts = new THREE.Points(fg, new THREE.ShaderMaterial({ ...base, blending: THREE.AdditiveBlending, uniforms: { ...U, uH: { value: 900 } },
    vertexShader: `uniform float uTime,uH; varying float vA; void main(){ vec3 p=position; float s=dot(p,vec3(1.7,3.1,2.3)), t=uTime*.45; p+=vec3(sin(t+s),sin(t*1.7+s*2.)*.5,cos(t*.8+s*1.3))*1.3; vec4 v=viewMatrix*vec4(p,1.); vA=pow(.5+.5*sin(uTime*1.6+s*7.),4.); gl_PointSize=clamp(uH*.055/-v.z,1.5,20.); gl_Position=projectionMatrix*v; }`,
    fragmentShader: 'varying float vA; void main(){ float d=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(vec3(.75,1.,.28)*(exp(-d*d*9.)*2.6+max(0.,1.-d)*.18)*vA,1.); }' })); pts.frustumCulled = false; pts.renderOrder = 22; pts.name = 'fireflies'; group.add(pts);

  return { group, fireflies: pts, update(t) { // gusts: slow noise shared by cape, foliage, rain and fog
    const g = Math.max(0, noise3(t * 0.17, 3.7, 1.1) * 0.9 + noise3(t * 0.61, 9.2, 4) * 0.45 + 0.35) * W.gustiness, a = (W.windDirection + noise3(t * 0.05, 1, 8) * 30) * RAD; U.uWind.value.set(Math.sin(a), Math.cos(a), W.windStrength * (0.55 + g), g); U.uRain.value = W.rain; } };
}
