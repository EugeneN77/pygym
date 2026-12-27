import * as THREE from 'three';
import { CONFIG, QUALITY } from '../config.js';
import { RNG } from '../core/rng.js';
import { sitePlan, makeHeight, buildTerrain, bedTexture } from './terrain.js';
import { Colliders } from './colliders.js';
import { buildCathedral } from './cathedral.js';
import { buildStatues, buildOrnament } from './statues.js';
import { buildJungle } from './jungle.js';
import { buildRuins } from './ruins.js';
import { Fires } from './fires.js';
import { Water } from './water.js';
import { buildWeather } from './weather.js';
import { WorldBakes } from '../render/bakes.js';
import { occluders } from './scatter.js';
import { U } from '../render/materials.js';

/** Everything that depends on the seed. Dispose and construct again to regenerate. */
export class World {
  async build(renderer, scene, mats, sun, tick) {
    const q = QUALITY[CONFIG.quality], rng = new RNG(CONFIG.seed), S = (this.S = sitePlan()), t0 = performance.now(); this.group = new THREE.Group(); this.group.name = 'world'; scene.add(this.group); this.scene = scene; this.shared = new Set(Object.values(mats));
    const ground = makeHeight(CONFIG.seed, S), col = (this.col = new Colliders()); col.ground = ground; this.water = S.water; U.uWater.value = S.water;
    await tick('Raising the cathedral', 0.15); const cath = buildCathedral(rng.fork('cathedral'), S, mats, col), props = cath.props; this.props = props;
    await tick('Carving saints', 0.35); const st = buildStatues(rng.fork('statues'), S, mats, col, props, ground);
    await tick('Letting it fall', 0.5); const ru = buildRuins(rng.fork('ruins'), S, mats, col, ground, props, q.density);
    await tick('Growing the jungle', 0.62); const ju = buildJungle(rng.fork('jungle'), S, mats, col, ground, props, q.density), orn = buildOrnament(props, mats), terrain = buildTerrain(ground, mats.ground);
    this.fires = new Fires(rng.fork('fires'), S, mats, col, props, ground, q.lights); this.scatters = [...st.scatters, ...ru.scatters, ...ju.scatters, ...orn]; const og = new THREE.Group(); for (const o of orn) og.add(o.group);
    this.group.add(terrain, cath.group, st.group, ru.group, ju.group, og, this.fires.group);
    // software occluders: aisles, nave and both towers, inset so nothing visible is lost
    const c = CONFIG.cathedral, x = S.towerX, h = S.towerSize / 2 - 0.6; occluders.length = 0; occluders.push([-S.aisleX + 1, 0, S.naveEnd + 1, S.aisleX - 1, c.aisleHeight - 1, S.naveStart - 1], [-c.naveHalf + 0.5, 0, S.naveEnd + 1, c.naveHalf - 0.5, c.naveHeight - 6, S.naveStart - 1], ...[-1, 1].map((s) => [s * x - h, 0, -9, s * x + h, c.towerHeight * 0.62, 0]));
    // limits of the walkable site
    this.contain = (p) => { const r = Math.hypot(p.x, p.z - 8); if (r > 88) { p.x *= 88 / r; p.z = 8 + ((p.z - 8) * 88) / r; } };

    await tick('Baking light and rain', 0.8); U.uRainMap.value = U.uRainDepth.value = U.uSkyVol.value = null; for (const s of this.scatters) s.showAll(0); sun.shadow.needsUpdate = true; this.bakes = new WorldBakes(); scene.updateMatrixWorld(true); this.bakes.bake(renderer, scene);
    this.flood = new Water(S, bedTexture(ground, S), q); this.weather = buildWeather(rng.fork('weather'), S, this.bakes, q.density); this.group.add(this.flood.mesh, this.weather.group);
    this.hideInReflection = [this.weather.group, ...this.scatters.filter((s) => ['ferns', 'grass', 'cobbles', 'broadleaf', 'crockets', 'rubble0', 'rubble1', 'rubble2', 'treeferns'].includes(s.group.name)).map((s) => s.group)]; this.box = new THREE.Box3().setFromObject(this.flood.mesh); this.buildMs = performance.now() - t0; return this;
  }
  update(camera, dt, t, focus) { this.weather.update(t); for (const s of this.scatters) s.update(camera); this.fires.update(t, dt, focus); }
  dispose() {
    this.group.traverse((o) => { o.geometry?.dispose(); if (o.isInstancedMesh) o.dispose(); if (o.material && !this.shared.has(o.material)) o.material.dispose(); }); this.scene.remove(this.group); for (const r of [this.bakes.rainRT, this.bakes.cmpRT, this.bakes.vol, this.flood.a, this.flood.b, this.flood.rt]) { r.depthTexture?.dispose(); r.dispose(); }
    for (const o of this.flood.owned) o.dispose();
  }
}
