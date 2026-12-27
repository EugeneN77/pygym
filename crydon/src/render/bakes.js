import * as THREE from 'three';
import { U } from './materials.js';

const FS = (frag, uniforms) => new THREE.RawShaderMaterial({
  glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, uniforms,
  vertexShader: 'in vec3 position; in vec2 uv; out vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }',
  fragmentShader: `precision highp float; in vec2 vUv; out vec4 o; ${frag}`,
});

/**
 * Looks straight down at the finished world once and derives two things:
 *  - a depth map used as a rain shield (dry vaults, splashes landing on roofs and canopy)
 *  - a 3D volume of sky visibility: for each voxel, rays are marched through that
 *    heightfield over 8 azimuths x 3 elevations. It is the ambient occlusion of the
 *    whole cathedral for the price of one texture fetch per pixel.
 */
export class WorldBakes {
  constructor() {
    this.size = 176; this.center = new THREE.Vector3(0, 0, -8); this.top = 100; this.bottom = -4;
    const r = 1536;
    this.rainRT = new THREE.WebGLRenderTarget(r, r, { depthTexture: new THREE.DepthTexture(r, r, THREE.UnsignedIntType) });
    this.depthCopy = null;
    this.vol = new THREE.WebGL3DRenderTarget(88, 88, 20, { format: THREE.RedFormat, type: THREE.UnsignedByteType, depthBuffer: false });
    const t = this.vol.texture; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.ClampToEdgeWrapping;
  }
  bake(renderer, scene) {
    const s = this.size / 2, cam = new THREE.OrthographicCamera(-s, s, s, -s, 0, this.top - this.bottom);
    cam.position.set(this.center.x, this.top, this.center.z); cam.up.set(0, 0, -1); cam.lookAt(this.center.x, 0, this.center.z);
    cam.updateMatrixWorld(); cam.updateProjectionMatrix();
    const dt = this.rainRT.depthTexture;
    dt.compareFunction = null; dt.minFilter = dt.magFilter = THREE.NearestFilter; dt.needsUpdate = true;
    renderer.setRenderTarget(this.rainRT); renderer.clear(); renderer.render(scene, cam);
    U.uRainMat.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    // Copy heights into a plain float target so one texture can be sampled both ways
    const hRT = new THREE.WebGLRenderTarget(512, 512, { type: THREE.FloatType, format: THREE.RedFormat, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), sc = new THREE.Scene(), c = new THREE.Camera(); q.frustumCulled = false; sc.add(q);
    const range = this.top - this.bottom;
    q.material = FS(`uniform highp sampler2D d; void main(){ float m=0.; for(int y=0;y<3;y++) for(int x=0;x<3;x++) m+=texture(d,vUv+(vec2(x,y)-1.)/1536.).r; o=vec4(${this.top.toFixed(1)}-m/9.*${range.toFixed(1)}); }`, { d: { value: dt } });
    renderer.setRenderTarget(hRT); renderer.render(sc, c); q.material.dispose();
    const v = this.vol, volH = 50;
    U.uVolMin.value.set(this.center.x - s, -2, this.center.z - s); U.uVolSize.value.set(this.size, volH, this.size);
    q.material = FS(`uniform sampler2D h; uniform float y; void main(){ float open=0.; vec2 p=vec2(vUv.x,1.-vUv.y);
      for(int a=0;a<8;a++){ float an=(float(a)+.5)*.7854; vec2 d=vec2(cos(an),sin(an));
        for(int e=0;e<3;e++){ float el=e==0?.38:(e==1?.8:1.25); float tn=tan(el), w=e==0?.8:1.; float vis=1.;
          for(int i=1;i<=10;i++){ float t=pow(float(i)/10.,1.7)*(e==0?46.:(e==1?28.:9.)); vec2 q=p+d*t/${this.size.toFixed(1)}*vec2(1.,-1.); float H=texture(h,q).r; vis=min(vis,1.-smoothstep(-.5,1.5,H-(y+t*tn))); }
          open+=vis*w; } }
      o=vec4(pow(open/(8.*2.8),.8)); }`, { h: { value: hRT.texture }, y: { value: 0 } });
    for (let k = 0; k < v.depth; k++) {
      q.material.uniforms.y.value = -2 + ((k + 0.5) / v.depth) * volH;
      renderer.setRenderTarget(v, k); renderer.render(sc, c);
    }
    q.material.dispose(); q.geometry.dispose(); hRT.dispose();
    renderer.setRenderTarget(null);
    // Re-bind the depth map with hardware comparison for filtered rain tests. A second
    // render target is needed because sampler state belongs to the texture object.
    if (this.cmpRT) this.cmpRT.dispose();
    const r = this.rainRT.width;
    this.cmpRT = new THREE.WebGLRenderTarget(r, r, { depthTexture: new THREE.DepthTexture(r, r, THREE.UnsignedIntType) });
    const ct = this.cmpRT.depthTexture; ct.compareFunction = THREE.LessEqualCompare; ct.minFilter = ct.magFilter = THREE.LinearFilter;
    renderer.setRenderTarget(this.cmpRT); renderer.clear(); renderer.render(scene, cam); renderer.setRenderTarget(null);
    U.uRainMap.value = ct; U.uRainDepth.value = dt; this.range = range; U.uSkyVol.value = v.texture;
  }
}
