// Dev-only contact sheets: window.shot({...}) renders players in given poses.
import * as THREE from 'three';
import { TEAMS } from './data/teams.js';
import { PlayerAssets } from './render/playerAssets.js';
import { playerMaterials } from './render/playerMaterials.js';
import { noiseTexture, kitOverlay, numberAtlas } from './render/textures.js';
import { Rig, NB } from './render/rig.js';
import { Animator } from './render/anim.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const blank = () => { const t = new THREE.DataTexture(new Uint8Array(4), 1, 1); t.needsUpdate = true; return t; };
window.init = async (w, h) => {
  await Promise.all(['600', '700', '800'].map(x => document.fonts.load(`${x} 20px "Barlow Condensed"`)));
  const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: true }); r.setSize(w, h); document.body.append(r.domElement);
  r.shadowMap.enabled = true; r.toneMapping = THREE.AgXToneMapping; r.toneMappingExposure = 1.25;
  const sc = new THREE.Scene(); sc.background = new THREE.Color('#8fa3b5');
  sc.environment = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), .04).texture; sc.environmentIntensity = .5;
  const sun = new THREE.DirectionalLight('#fff1dc', 3.4); sun.position.set(6, 9, 7); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 6, bottom: -6 }); sun.shadow.bias = -.0004; sun.shadow.normalBias = .02; sc.add(sun);
  const g = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ color: '#4d7a35', roughness: 1 })); g.rotation.x = -Math.PI / 2; g.receiveShadow = true; sc.add(g);
  const A = await PlayerAssets.load('assets/'), noise = noiseTexture();
  const cam = new THREE.PerspectiveCamera(30, w / h, .05, 200);
  window.shot = o => {
    for (const m of [...sc.children]) if (m.userData.p) sc.remove(m);
    const n = o.players.length, data = new Float32Array(NB * 3 * 4 * n), bones = new THREE.DataTexture(data, NB * 3, n, THREE.RGBAFormat, THREE.FloatType);
    const mats = {}; sc.background = o.clear ? null : new THREE.Color('#8fa3b5'); g.visible = !o.clear; r.setClearColor(0, 0); sun.castShadow = !o.clear;
    o.players.forEach((q, i) => {
      const team = TEAMS.find(t => t.id === q.team), p = team.players[q.no - 1], b = A.build(p, i), kit = q.alt ? team.alt : team.kit;
      const M = mats[q.team + !!q.alt] ||= (() => { const pm = playerMaterials(A, noise, bones, { fabric: true, msaa: true }); return { ...pm, body: pm.body(o.plain ? { ...kit, style: 'plain', main: '#dcdcdc', trim: '#c8c8c8', shorts: '#26282c' } : kit, o.plain ? blank() : kitOverlay(team, kit), numberAtlas(team, 512)) }; })();
      const body = new THREE.Mesh(b.body[o.lod || 0], M.body), hair = new THREE.Mesh(b.hair, M.hair);
      body.customDepthMaterial = M.depth; body.castShadow = body.receiveShadow = true; hair.receiveShadow = true;
      for (const m of [body, hair]) { m.frustumCulled = false; m.userData.p = 1; sc.add(m); }
      const rig = new Rig(b.joints), an = new Animator(q.ph || 0); let P; for (let k = 0; k < 2; k++) { an.first = true; an.ph = q.ph || 0; P = an.update(0, { speed: q.v || 0, fwd: 1, action: q.a, at: q.at || 0, carry: q.carry || 0, ready: q.ready }); }
      rig.solve(P, q.x, q.z || 0, q.h || 0, data, i);
    });
    bones.needsUpdate = true; cam.fov = o.fov || 30; cam.updateProjectionMatrix(); cam.position.set(...o.cam); cam.lookAt(...o.at); r.render(sc, cam);
    return { info: r.info.render };
  };
  return true;
};
