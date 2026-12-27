import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { RAD } from '../core/rng.js';
import { U } from './materials.js';

/** Storm sky. The same function feeds the dome, the image-based light and the fog tint. */
export const SKY_GLSL = /* glsl */`
vec3 skyRadiance(vec3 d, vec3 sunDir, sampler2D noise, float t){
  float h = max(d.y, 0.0), s = max(dot(d, sunDir), 0.0);
  vec3 hor = vec3(0.225, 0.262, 0.225), zen = vec3(0.040, 0.062, 0.072);
  vec3 c = mix(hor, zen, 1.0 - exp(-h * 3.4));
  vec2 p = d.xz / (h + 0.22);
  float a = texture(noise, p * 0.055 + t * 0.0011).r, b = texture(noise, p * 0.15 - t * 0.0019).g;
  float cl = smoothstep(0.32, 0.74, a * 0.72 + b * 0.36);
  c = mix(c, c * 0.42 + vec3(0.006, 0.010, 0.011), cl * smoothstep(0.0, 0.25, h));
  float thin = 1.0 - cl * 0.75;
  c += vec3(1.0, 0.70, 0.40) * (pow(s, 5.0) * 0.20 + pow(s, 48.0) * 0.55 * thin + pow(s, 700.0) * 5.0 * thin);
  c += vec3(0.34, 0.24, 0.13) * cl * (1.0 - cl) * pow(s, 3.0) * 1.3;           // silver linings
  return c * smoothstep(-0.35, 0.02, d.y) + vec3(0.012, 0.016, 0.011) * step(d.y, 0.0);
}`;

export function sunDirection() {
  const a = CONFIG.light.sunAzimuth * RAD, e = CONFIG.light.sunElevation * RAD;
  return new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e));
}

export function buildSky(renderer) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { uNoise: U.uNoise, uSunDir: U.uSunDir, uTime: U.uTime },
    vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*vec4(mat3(modelViewMatrix)*position,1.); gl_Position=p.xyww; }',
    fragmentShader: `varying vec3 vD; uniform sampler2D uNoise; uniform vec3 uSunDir; uniform float uTime; ${SKY_GLSL}
      void main(){ gl_FragColor=vec4(skyRadiance(normalize(vD),uSunDir,uNoise,uTime),1.); }`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), mat);
  dome.frustumCulled = false; dome.renderOrder = -10; dome.name = 'sky';
  const pm = new THREE.PMREMGenerator(renderer), sc = new THREE.Scene(), d2 = dome.clone();
  d2.scale.setScalar(50); sc.add(d2);
  const env = pm.fromScene(sc, 0.02, 0.1, 100).texture; pm.dispose();
  return { dome, env };
}
