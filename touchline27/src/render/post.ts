import * as THREE from 'three';
import { FXAAShader } from 'three/examples/jsm/shaders/FXAAShader.js';
import type { QualityPreset } from '../config/quality';
import { dropSpareDepth } from './lean';
import { sharpen } from './resolution';

export interface Post {
  /** Draws the scene, then tone mapping, grading and glow. */
  render(): void;
  /** Size of the picture in pixels at full sharpness, and how many times it is stretched to fill the screen. */
  setSize(w: number, h: number, stretch?: number): void;
  /** Share of full width and height to draw, 0.7 to 1. The picture still fills the screen. */
  setScale(s: number): void;
  dispose(): void;
}

/** Smaller copies of the picture that make up the glow, from a quarter size down. */
const LEVELS = 5;

export function createPost(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, q: QualityPreset, look: { exposure: number; bloom: number }): Post {
  const packed = canPack(renderer, q.msaa), type = packed ? THREE.UnsignedInt101111Type : THREE.HalfFloatType, format = packed ? THREE.RGBFormat : THREE.RGBAFormat;
  const target = (depth: boolean, samples = 0) => new THREE.WebGLRenderTarget(4, 4, { type, format, depthBuffer: depth, samples, resolveDepthBuffer: false, stencilBuffer: false });
  const picture = target(true, q.msaa), glow = q.bloom ? Array.from({ length: LEVELS }, () => target(false)) : [];
  const smooth = q.msaa === 0 ? new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false }) : null;

  const quad = new THREE.Mesh(new THREE.BufferGeometry(), undefined as unknown as THREE.Material), flat = new THREE.Camera(), alone = new THREE.Scene();
  quad.geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  quad.geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
  quad.frustumCulled = false; alone.add(quad); alone.matrixWorldAutoUpdate = false;
  const pass = (material: THREE.Material, to: THREE.WebGLRenderTarget | null) => {
    quad.material = material; renderer.setRenderTarget(to); renderer.render(alone, flat);
  };

  const shrink = screen({ uFrom: { value: null }, uTexel: { value: new THREE.Vector2() }, uUsed: { value: 1 }, uFirst: { value: false } }, /* glsl */`
    uniform vec2 uTexel;
    uniform float uUsed;
    uniform bool uFirst;
    vec3 grab(vec2 o) { return min(texture2D(uFrom, min(vUv * uUsed, uUsed - uTexel) + o * uTexel).rgb, vec3(30.0)); }
    // Damps single bright pixels, which would make the glow flicker.
    float calm(vec3 c) { return uFirst ? 1.0 / (1.0 + max(c.r, max(c.g, c.b))) : 1.0; }
    void main() {
      vec3 sum = vec3(0.0); float all = 0.0;
      for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
        vec3 c = grab(vec2(x, y) * 1.5); float w = (x == 0 ? 2.0 : 1.0) * (y == 0 ? 2.0 : 1.0) * calm(c);
        sum += c * w; all += w;
      }
      gl_FragColor = vec4(sum / all, 1.0);
    }`);
  const grow = screen({ uFrom: { value: null }, uTexel: { value: new THREE.Vector2() } }, /* glsl */`
    uniform vec2 uTexel;
    void main() {
      vec3 sum = vec3(0.0);
      for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++)
        sum += texture2D(uFrom, vUv + vec2(x, y) * uTexel).rgb * (x == 0 ? 2.0 : 1.0) * (y == 0 ? 2.0 : 1.0);
      gl_FragColor = vec4(sum / 16.0, 1.0);
    }`);
  grow.blending = THREE.AdditiveBlending; grow.transparent = true;
  const finish = screen({
    uFrom: { value: picture.texture }, uGlow: { value: glow[0]?.texture ?? null }, uUsed: { value: 1 }, uEdge: { value: new THREE.Vector2() }, uSharp: { value: 0 },
    uBloom: { value: q.bloom ? look.bloom : 0 }, toneMappingExposure: { value: look.exposure },
  }, /* glsl */`
    #include <tonemapping_pars_fragment>
    uniform sampler2D uGlow;
    uniform float uUsed, uBloom, uSharp;
    uniform vec2 uEdge;
    // The square root is close to how bright the eye sees it.
    vec3 near(float x, float y) { return sqrt(max(texture2D(uFrom, clamp(vUv * uUsed + vec2(x, y) * 2.0 * uEdge, uEdge, uUsed - uEdge)).rgb, 0.0)); }
    void main() {
      vec3 c = texture2D(uFrom, min(vUv * uUsed, uUsed - uEdge)).rgb;
      if (uSharp > 0.0) {
        vec3 m = sqrt(max(c, 0.0)), a = near(-1.0, 0.0), b = near(1.0, 0.0), d = near(0.0, -1.0), e = near(0.0, 1.0);
        vec3 low = min(m, min(min(a, b), min(d, e))), high = max(m, max(max(a, b), max(d, e))), room = 0.25 * (high - low);
        // Only a little beyond what is around it, or edges get bright rims.
        m = clamp(m + (4.0 * m - a - b - d - e) * uSharp, max(low - room, 0.0), high + room); c = m * m;
      }
      ${q.bloom ? 'c = mix(c, texture2D(uGlow, vUv).rgb / float(' + LEVELS + '), uBloom);' : ''}
      vec2 middle = vUv - 0.5;
      c *= 1.0 - 0.42 * dot(middle, middle);
      c = AgXToneMapping(c);
      // Broadcast grade: deeper blacks, a little more colour, cool shadows against warm highlights.
      float grey = max(dot(c, vec3(0.2126, 0.7152, 0.0722)), 1e-4);
      c *= pow(grey, 0.16) * 1.16;
      c = max(mix(vec3(grey), c, 1.12), 0.0);
      c *= mix(vec3(0.95, 0.99, 1.07), vec3(1.02, 1.0, 0.97), smoothstep(0.02, 0.5, grey));
      c = sRGBTransferOETF(vec4(clamp(c, 0.0, 1.0), 1.0)).rgb;
      // Fine noise hides steps in dark skies.
      c += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
      gl_FragColor = vec4(c, 1.0);
    }`);
  const edges = smooth ? new THREE.ShaderMaterial({ ...FXAAShader, uniforms: { tDiffuse: { value: smooth.texture }, resolution: { value: new THREE.Vector2() } }, depthTest: false, depthWrite: false, toneMapped: false }) : null;

  let width = 4, height = 4, scale = 1, stretched = 1;
  const fit = () => {
    const w = Math.max(1, Math.round(width * scale)), h = Math.max(1, Math.round(height * scale));
    picture.viewport.set(0, 0, w, h); picture.scissor.set(0, 0, w, h); picture.scissorTest = scale < 1; finish.uniforms.uSharp.value = sharpen(stretched / scale);
  };
  return {
    setSize(w, h, stretch = 1) {
      width = w; height = h; stretched = stretch;
      renderer.setPixelRatio(1); renderer.setSize(w, h, false);
      picture.setSize(w, h); dropSpareDepth(renderer, picture); smooth?.setSize(w, h); edges?.uniforms.resolution.value.set(1 / w, 1 / h);
      glow.forEach((t, i) => t.setSize(Math.max(1, w >> (i + 2)), Math.max(1, h >> (i + 2))));
      fit();
    },
    setScale(s) { if (s !== scale) { scale = s; fit(); } },
    render() {
      renderer.setRenderTarget(picture); renderer.render(scene, camera);
      if (glow.length) {
        renderer.autoClear = false;
        glow.forEach((t, i) => {
          const from = i ? glow[i - 1] : picture, u = shrink.uniforms;
          u.uFrom.value = from.texture; u.uTexel.value.set(1 / from.width, 1 / from.height); u.uFirst.value = i === 0; u.uUsed.value = i ? 1 : scale;
          pass(shrink, t);
        });
        for (let i = LEVELS - 1; i > 0; i--) {
          grow.uniforms.uFrom.value = glow[i].texture; grow.uniforms.uTexel.value.set(1 / glow[i].width, 1 / glow[i].height);
          pass(grow, glow[i - 1]);
        }
        renderer.autoClear = true;
      }
      finish.uniforms.uUsed.value = scale; finish.uniforms.uEdge.value.set(0.5 / width, 0.5 / height);
      pass(finish, smooth);
      if (edges) pass(edges, null);
      renderer.setRenderTarget(null);
    },
    dispose() {
      for (const t of [picture, ...glow, ...(smooth ? [smooth] : [])]) t.dispose();
      for (const m of [shrink, grow, finish, ...(edges ? [edges] : [])]) m.dispose();
      quad.geometry.dispose();
    },
  };
}

function screen(uniforms: Record<string, THREE.IUniform>, main: string): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms, depthTest: false, depthWrite: false, toneMapped: false,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `varying vec2 vUv; uniform sampler2D uFrom;\n${main}`,
  });
}

/** Whether this phone can smooth edges in the packed colour format, which needs half the memory. */
function canPack(renderer: THREE.WebGLRenderer, samples: number): boolean {
  const gl = renderer.getContext() as WebGL2RenderingContext;
  if (!gl.getExtension('EXT_color_buffer_float')) return false;
  const most = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.R11F_G11F_B10F, gl.SAMPLES) as Int32Array | null;
  return samples === 0 || (most?.[0] ?? 0) >= samples;
}
