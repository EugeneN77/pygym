# Touchline Rugby 27 · Stage 0 Phone Test Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An installable APK that shows 30 realistic, animated players under full match lighting on a Galaxy S24 Ultra, measures frame rate, and lets the owner copy the results.

**Architecture:** An offline TypeScript pipeline turns MakeHuman bodies and CMU motion capture into two compact binary packs. At runtime, a CPU animator writes every player's bone matrices into one texture, and a custom Three.js renderer draws all players of a detail level in one instanced call. A scripted benchmark drives it, and a small Java WebView activity wraps it. All of it is kept for stage 1.

**Tech Stack:** TypeScript 7.1.2, Three.js 0.188.0, esbuild 0.28.2, vitest 5.1.2, tsx 4.23.16, meshoptimizer 1.3.0, sharp 0.35.6, @fontsource/barlow 6.0.1, preinstalled Playwright 1.63.0, Gradle 8.14.9 with Android Gradle Plugin 8.13.2, Java 21.

**Spec:** `docs/superpowers/specs/2026-12-27-touchline-rugby-27-design.md`

## Global Constraints

- The game lives in `touchline27/`. All paths below are relative to it unless they start with `docs/`. Run all commands from it.
- WebGL 2 only, through `THREE.WebGLRenderer`. No WebGPU.
- Only free assets that allow commercial use. No paid assets or services.
- Offline: no network, no account, **no Android permissions**.
- Android minimum API 26, target and compile API 36, app ID `game.touchline.rugby27`, landscape.
- Budgets: 120 draw calls and 600,000 triangles with shadows, 200 MB textures, 5 ms per frame for simulation and animation, APK 80 MB, cold start 8 s.
- Detail levels: near 12,000 triangles and 71 bones, middle 4,500 and 32, far 1,200 and 22.
- A planted foot moves less than 2 cm while on the ground.
- Every tunable value lives in `src/config/`, typed, commented with units, and range-checked.
- The signing key and its passwords are never committed.
- The repository is public: no real player names, no owner details.
- **World axes:** metres, Y up, X across the pitch (screen right is +X), attack is towards −Z. Heading `h` in radians faces `(sin h, 0, −cos h)`.
- **Model space:** faces −Z, feet at y = 0, metres.
- Runtime frame loops allocate nothing: reuse typed arrays and temporaries.

## Review Focus

1. **The phone locks, a call arrives or the app is swiped away mid-test.** The interrupted case restarts. It never reports a false low frame rate. *(Task 10)*
2. **WebView is too old, or the graphics context is lost.** A readable message appears, not a black screen. *(Task 10)*
3. **Clipboard access is refused.** The results stay on screen as selectable text. *(Task 10)*
4. **The display runs at 120 Hz, or a frame takes half a second.** Players move at the same speed and don't teleport or snap a leg. *(Task 5)*
5. **Back gesture, camera cut-out or 180° rotation during a test.** Back returns to the menu, then exits. No button sits under the cut-out, and rotation does not restart the app. *(Task 11)*

## File Structure

| Path | Responsibility |
| --- | --- |
| `pipeline/sources.ts` | Pinned downloads into `pipeline/cache/` (ignored by git) |
| `pipeline/makehuman.ts` | Read base mesh, shape targets, skeleton, weights, clothes. Shape six builds |
| `pipeline/players.ts` | Assemble body, kit, boots and hair. Reduce to three levels. Write `assets/players.bin` |
| `pipeline/textures.ts` | Resize skins, cloth, boots and hair into `assets/*.webp` |
| `pipeline/bvh.ts`, `retarget.ts`, `loops.ts` | Motion capture to `assets/clips.bin` |
| `src/core/` | `rng.ts`, `pack.ts` (binary container), `math.ts` (array-based quaternion and matrix helpers) |
| `src/config/` | `define.ts`, `quality.ts`, `anim.ts`, `stadium.ts`, `match.ts` |
| `src/anim/` | `skeleton.ts`, `playerPack.ts`, `clips.ts`, `locomotion.ts`, `inertia.ts`, `footlock.ts`, `animator.ts` |
| `src/render/` | `levels.ts`, `players.ts`, `playerMaterial.ts`, `kits.ts`, `lighting.ts`, `weather.ts`, `post.ts`, `resolution.ts` |
| `src/world/` | `pitch.ts`, `stadium.ts`, `crowd.ts` |
| `src/bench/` | `agents.ts`, `runner.ts`, `report.ts`, `ui.ts`, `support.ts` |
| `src/main.ts`, `index.html` | Start-up and frame loop |
| `android/` | WebView wrapper, Gradle build, scripts |
| `tests/unit/*.test.ts`, `tests/browser/*.cjs` | Vitest and Playwright checks |

Generated files in `assets/` are committed, so the app builds without re-downloading sources.

---

### Task 1: Project, config and seeded randomness

**Files:**
- Create: `package.json`, `tsconfig.json`, `.gitignore`, `index.html`, `scripts/build.mjs`, `scripts/serve.mjs`, `src/main.ts`, `src/core/rng.ts`, `src/core/pack.ts`, `src/config/{define,quality,anim,stadium,match}.ts`
- Test: `tests/unit/core.test.ts`

**Interfaces:**
- Produces:
  - `createRng(seed: number): Rng` with `next(): number` in [0,1), `range(min, max)`, `int(min, max)` inclusive, `pick<T>(items: readonly T[]): T`, `fork(label: string): Rng`
  - `writePack(meta: object, arrays: Record<string, TypedArray>): Uint8Array`, `readPack(buffer: ArrayBuffer): { meta: any; arrays: Record<string, TypedArray> }`. Arrays are 4-byte aligned views, not copies.
  - `defineConfig<T>(name: string, values: T, ranges: Partial<Record<keyof T, [number, number]>>): Readonly<T>`
  - `QUALITY: Record<'performance' | 'balanced' | 'high' | 'max', QualityPreset>` where `QualityPreset = { maxPixels, shadowMap, softShadows, msaa, nearPlayers, grassRadius, crowd, bloom, lightShafts }`. `grassRadius` is in metres, 0 for off
  - npm scripts `test` (`vitest run`), `typecheck` (`tsc --noEmit`), `build` (to `dist/`), `serve` (port 4173), `assets` (`tsx pipeline/run.ts`)

- [ ] **Step 1: Write the failing tests**

```ts
test('same seed repeats, different seed differs', () => {
  const take = (s: number) => { const r = createRng(s); return [r.next(), r.next(), r.next()]; };
  expect(take(27)).toEqual(take(27));
  expect(take(27)).not.toEqual(take(28));
});
test('a fork is independent of how much its parent was used', () => {
  const a = createRng(27); const b = createRng(27); b.next();
  expect(a.fork('crowd').next()).toBe(b.fork('crowd').next());
});
test('config rejects a value outside its range and names it', () => {
  expect(() => defineConfig('stadium', { towerHeight: 900 }, { towerHeight: [25, 70] }))
    .toThrow('stadium.towerHeight = 900 is outside 25–70');
});
test('pack round-trips typed arrays', () => {
  const out = readPack(writePack({ v: 1 }, { a: new Float32Array([1, 2]), b: new Uint8Array([3, 4, 5]) }).buffer);
  expect(out.meta).toEqual({ v: 1 });
  expect([...out.arrays.a]).toEqual([1, 2]);
  expect([...out.arrays.b]).toEqual([3, 4, 5]);
});
test('presets match the spec', () => {
  expect(QUALITY.performance).toMatchObject({ maxPixels: 650_000, shadowMap: 1024, msaa: 0, nearPlayers: 2, crowd: 6000, grassRadius: 0, bloom: false, lightShafts: false });
  expect(QUALITY.balanced).toMatchObject({ maxPixels: 1_550_000, shadowMap: 2048, msaa: 4, nearPlayers: 4, crowd: 12000, grassRadius: 12, bloom: false, lightShafts: true });
  expect(QUALITY.high).toMatchObject({ maxPixels: 3_000_000, shadowMap: 2048, msaa: 4, nearPlayers: 6, crowd: 20000, grassRadius: 20, softShadows: true, bloom: true, lightShafts: true });
  expect(QUALITY.max.maxPixels).toBe(4_500_000);
});
```

- [ ] **Step 2: Run them.** `npm install && npm test`. Expected: FAIL, modules not found.
- [ ] **Step 3: Implement.** Pin the exact versions from the header. `max` is `high` with more pixels and exists only for the test app. `anim.ts` holds the spec's blend times (run 0.20, ball 0.12, contact 0.08, getUp 0.30), `maxLeanDeg: 35`, `footLock: true`. `stadium.ts` holds `tiers` 1–3, `roof`, `towerHeight` 25–70. `match.ts` holds `seed: 27` and `weather`. `main.ts` clears the canvas to a colour for now.
- [ ] **Step 4: Verify.** `npm test && npm run typecheck && npm run build`. Expected: all pass, `dist/index.html` and `dist/main.js` exist.
- [ ] **Step 5: Commit** `feat: scaffold touchline27 with config and seeded rng`

---

### Task 2: Six player bodies

**Files:**
- Create: `pipeline/sources.ts`, `pipeline/makehuman.ts`, `src/anim/skeleton.ts`
- Test: `tests/unit/bodies.test.ts`

**Interfaces:**
- Produces:
  - `fetchSource(id: 'makehuman' | 'mhAssets' | `cmu/${string}`): Promise<string>` returning a local path
  - `BONES: readonly { name: string; parent: number }[]` (71, parents before children), `BONE: Record<string, number>`, `LEVEL_BONES: readonly [number[], number[], number[]]`
  - `loadBase(): Base`, `BUILDS: readonly BuildSpec[]`, `shapeBody(base: Base, build: BuildSpec): { positions: Float32Array; bindPositions: Float32Array }` in model space, with one bind position per bone
  - `fitClothes(mhcloPath: string, positions: Float32Array): FittedPart`
  - `gameWeights(base: Base): { index: Uint8Array; weight: Float32Array }`, four per vertex

**Sources, pinned by SHA-256:**

| id | URL | sha256 |
| --- | --- | --- |
| makehuman | `https://codeload.github.com/makehumancommunity/makehuman/zip/refs/heads/master` | `d1eda624cc0f5a13f23ac6a938fc3dd58f0819121ba086d6d98daf89a758f486` |
| mhAssets | `https://files.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip` | `b542127a8e25547c7c29c19f2d1d2adb9a664c80396ecd694095dbc8028a0107` |
| cmu/SS_CC | `https://raw.githubusercontent.com/una-dinosauria/cmu-mocap/master/data/0SS/SS_CC.bvh` | record on first download |

**Bone order:** `root, pelvis, spine1–4, neck1, neck2, head, jaw`, then for each side L and R `clavicle, upperArm, upperArmTwist, foreArm, foreArmTwist, hand, thumb1–3, index1–3, middle1–3, ring1–3, little1–3`, then for each side `thigh, thighTwist, calf, foot, toe`, then `ballSocket` (child of handR), then `hemFront, hemBack, hemL, hemR` (children of pelvis), `shortsFrontL, shortsBackL, shortsFrontR, shortsBackR` (children of the thighs). Sided bones end in L or R: `handR`, `thumb1L`.

**From MakeHuman bones:** pelvis ← root, pelvis.L/R · spine1 ← spine05 · spine2 ← spine04 · spine3 ← spine03, spine02, breasts · spine4 ← spine01 · neck1 ← neck01 · neck2 ← neck02, neck03 · jaw ← jaw and its descendants · head ← every other face bone · clavicle ← clavicle, shoulder01 · upperArm/Twist ← upperarm01/02 · foreArm/Twist ← lowerarm01/02 · hand ← wrist, metacarpals · thumb…little ← finger1…finger5 · thigh/Twist ← upperleg01/02 · calf ← lowerleg01, 02 · foot ← foot · toe ← all toes.

**Builds** (muscle, weight and height macro run 0–1, with 0.5 as MakeHuman's "average"):

| id | Height m | Muscle | Weight | Height macro |
| --- | --- | --- | --- | --- |
| prop | 1.85 | 0.90 | 0.95 | 0.5 |
| hookerFlanker | 1.87 | 0.90 | 0.70 | 0.5 |
| lock | 1.99 | 0.85 | 0.65 | 0.8 |
| eightCentre | 1.89 | 0.95 | 0.60 | 0.5 |
| halfBack | 1.77 | 0.75 | 0.40 | 0.35 |
| wingFullback | 1.84 | 0.85 | 0.45 | 0.5 |

- [ ] **Step 1: Write the failing tests**

```ts
test('source mesh is the one this pipeline was designed for', () => {
  expect(base.positions.length / 3).toBe(19158);
  expect(base.groups.body.triangles).toBe(26756);
  expect(Object.keys(base.bones).length).toBe(163);
});
test('skeleton levels are 71, 32 and 22 bones and closed under parents', () => {
  expect(BONES.length).toBe(71);
  expect(LEVEL_BONES.map(l => l.length)).toEqual([71, 32, 22]);
  BONES.forEach((b, i) => expect(b.parent).toBeLessThan(i));
  for (const level of LEVEL_BONES) for (const b of level)
    if (BONES[b].parent >= 0) expect(level).toContain(BONES[b].parent);
});
test.each(BUILDS)('$id stands on the ground at the right height, facing -Z', build => {
  const { minY, maxY } = bodyBounds(shapeBody(base, build));
  expect(minY).toBeCloseTo(0, 3);
  expect(maxY).toBeCloseTo(build.heightM, 3);
  expect(bind(build, 'toeL').z).toBeLessThan(bind(build, 'footL').z);
  expect(bind(build, 'handR').x).toBeGreaterThan(0);
});
test('a prop is visibly wider than a wing', () => {
  expect(waistWidth('prop') / waistWidth('wingFullback')).toBeGreaterThan(1.08);
});
test('weights are normalised over the 62 body bones', () => {
  const { index, weight } = gameWeights(base);
  for (let v = 0; v < 13380; v++) expect(sum4(weight, v)).toBeCloseTo(1, 4);
  expect(Math.max(...index)).toBeLessThan(62);
});
```

- [ ] **Step 2: Run.** `npm test -- bodies`. Expected: FAIL.
- [ ] **Step 3: Implement the readers and `shapeBody`.** Start from `macrodetails/caucasian-male-young.target`, the plain male base. Blend `universal-male-young-{muscle}-{weight}` bilinearly over min, average and max, then `height/` and `proportions/…-idealproportions` at 0.6 the same way. Rotate to face −Z, convert decimetres to metres, drop feet to 0, and scale uniformly to the exact height. Bone positions come from the skeleton's joint vertex groups after shaping. Kit bones carry no body weight and get theirs in Task 3.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: shape six rugby builds from MakeHuman`

---

### Task 3: Dressed player meshes in three detail levels

**Files:**
- Create: `pipeline/players.ts`, `pipeline/textures.ts`, `pipeline/run.ts`, `src/anim/playerPack.ts`, `assets/players.bin`, `assets/{skin0,skin1,skin2,skin3,cloth,boots,hair}.webp`
- Test: `tests/unit/players-pack.test.ts`

**Interfaces:**
- Consumes: Task 2 exports, `writePack`
- Produces `players.bin`. Meta: `{ builds: string[], levels: [{ vertices, triangles }] }`. Arrays for each level `L` in 0–2: `position{L}` (mean build), `uv{L}`, `kitUv{L}`, `part{L}` (u8), `skinIndex{L}` (u8×4), `skinWeight{L}` (unorm8×4), `index{L}` (u32), `delta{L}` (six builds × vertices × 4 floats: xyz offset from the mean, w = packed octahedral normal). Also `inverseBind` (6 × 71 × 12 floats, 3×4 row-major) and `bindLocal` (6 × 71 × 3).
- `loadPlayers(buffer: ArrayBuffer): PlayerPack` in `src/anim/playerPack.ts`, a typed view of the arrays above
- `PART = { skin: 0, shirt: 1, shorts: 2, sock: 3, boot: 4, hair: 5, eye: 6 }`, exported from `src/anim/skeleton.ts`

**Parts (all CC0, from `mhAssets`):** shirt = the shirt faces of `clothes/male_casualsuit04`. Shorts = its trouser faces cut at mid-thigh, with the hem moved out 2.5 cm. Boots and socks = `clothes/shoes05`, with socks extended to just below the knee from the body's `helper-tights` faces. Hair = `hair/short04`. The other hairstyles and head shapes wait for stage 1.

- [ ] **Step 1: Write the failing tests**

```ts
test('levels stay inside the triangle budget and are not needlessly thin', () => {
  [12000, 4500, 1200].forEach((max, l) => {
    expect(meta.levels[l].triangles).toBeLessThanOrEqual(max);
    expect(meta.levels[l].triangles).toBeGreaterThan(max * 0.8);
  });
});
test.each([0, 1, 2])('level %i only uses its own bones', l => expect(usedBones(l).filter(b => !LEVEL_BONES[l].includes(b))).toEqual([]));
test.each([0, 1, 2])('level %i has skin, shirt, shorts, socks, boots and hair', l => expect([...new Set(arrays['part' + l])]).toEqual(expect.arrayContaining([0, 1, 2, 3, 4, 5])));
test('no body skin is left under the shirt', () => expect(skinVerticesInBox({ level: 0, y: [1.15, 1.35], absX: 0.12 })).toBe(0));
test.each(BUILDS)('$id is reproduced from the mean plus its delta', b => expect(maxErrorAgainstShapeBody(b)).toBeLessThan(0.001));
```

- [ ] **Step 2: Run.** `npm test -- players-pack`. Expected: FAIL.
- [ ] **Step 3: Implement.** Assemble parts, delete covered body faces, and give kit vertices the weights of the nearest body vertices, sharing hem and shorts-edge weight with the kit bones. Simplify the mean build with meshoptimizer's `simplifyWithAttributes`, locking part borders, so all six builds keep one topology. Fold removed bones' weights into their nearest kept parent. `kitUv` is a flat front/back projection of the mean pose: front half in u 0–0.5, back half in 0.5–1, v from hem to collar.
- [ ] **Step 4: Textures.** `skin0–3` from `young_african_male`, `middleage_african_male`, `young_caucasian_male`, `young_asian_male` at 1024². `cloth` at 1024² packs normal X, normal Y and ambient occlusion. `boots` and `hair` (with alpha) at 512².
- [ ] **Step 5: Verify.** `npm run assets && npm test -- players-pack`. Expected: PASS. Total size of `assets/` under 15 MB.
- [ ] **Step 6: Commit** `feat: build dressed player meshes and textures`

---

### Task 4: Running loops from motion capture

**Files:**
- Create: `pipeline/bvh.ts`, `pipeline/retarget.ts`, `pipeline/loops.ts`, `assets/clips.bin`
- Test: `tests/unit/clips.test.ts`

**Interfaces:**
- Consumes: `fetchSource`, `BONES`, `BUILDS`, `writePack`
- Produces `clips.bin`. Meta: `{ fps: 60, clips: [{ name, frames, speed, cycle }] }`. Arrays per clip: `{name}.rot` (frames × 71 × 4 quaternions, local), `{name}.root` (frames × 3, with forward travel removed), `{name}.contact` (frames × 2 u8, left and right foot planted). Every moving loop starts at a left-foot landing and has the right-foot landing at half its length.

| Clip | CMU source | Nominal speed |
| --- | --- | --- |
| idle | 111_28 | 0 |
| walk | 07_01 | 1.5 m/s |
| jog | 16_45 | 3.5 m/s |
| run | 143_01 | 5.5 m/s |

- [ ] **Step 1: Write the failing tests**

```ts
test.each(moving)('$name joins its own start without a visible seam', c => expect(maxJointStepDeg(c, c.frames - 1, 0)).toBeLessThan(maxInnerStepDeg(c) * 1.25));
test('step rates are human', () => {
  expect(stepsPerSecond('walk')).toBeCloseTo(1.9, 0);
  expect(Math.abs(stepsPerSecond('jog') - 2.7)).toBeLessThan(0.35);
  expect(Math.abs(stepsPerSecond('run') - 3.1)).toBeLessThan(0.35);
});
test('running has flight, walking does not', () => {
  expect(framesWithNoContact('run')).toBeGreaterThan(0);
  expect(framesWithNoContact('walk')).toBe(0);
});
test.each(clips)('$name knees and elbows only bend the right way', c => {
  expect(minFlexionDeg(c)).toBeGreaterThan(-2);
  expect(maxFlexionDeg(c)).toBeLessThan(150);
});
```

- [ ] **Step 2: Run.** `npm test -- clips`. Expected: FAIL.
- [ ] **Step 3: Implement.** Frame 0 of these files is the T-pose. Map each joint's rotation relative to it onto the game skeleton's bind pose. BVH units are 0.05644 m. Scale root travel by leg length. Resample 120 to 60 fps. `cutLoop` finds two matching left-foot landings. If a clip lacks a full cycle (`run` lasts 0.8 s), cut one step and append its mirror image. Retime to nominal speed. Split upper-arm, forearm and thigh twist half onto the twist bones. Fingers hold a relaxed curl.
- [ ] **Step 4: Verify.** `npm run assets && npm test -- clips`. Expected: PASS. `clips.bin` under 1 MB.
- [ ] **Step 5: Commit** `feat: retarget CMU running loops`

---

### Task 5: Animator with blending and planted feet

**Files:**
- Create: `src/core/math.ts`, `src/anim/{clips,locomotion,inertia,footlock,animator}.ts`
- Test: `tests/unit/animator.test.ts`

**Interfaces:**
- Consumes: `readPack`, `PlayerPack`, `BONES`, `LEVEL_BONES`, `anim` config
- Produces:
  - `loadClips(buffer: ArrayBuffer): ClipSet`
  - `type AgentState = { x: number; z: number; heading: number; speed: number; turnRate: number; accel: number; level: 0 | 1 | 2; build: number }`
  - `class Animator { constructor(clips: ClipSet, players: PlayerPack, count: number, seed: number); update(dt: number, agents: readonly AgentState[]): void; readonly pose: Float32Array; jointWorld(agent: number, bone: number, out: Float32Array): void }`. `pose` holds count × 71 × 12 floats: 3×4 row-major world × inverse-bind.
  - `MAX_STEP = 1 / 15`: longer frames are split into sub-steps of at most this, and at most 0.25 s is simulated

- [ ] **Step 1: Write the failing tests**

```ts
test.each([1.5, 3.5, 5.5])('planted feet hold still at %s m/s', v => expect(maxFootSlide({ speed: v, seconds: 5 })).toBeLessThan(0.02));
test('feet hold while speeding up from 0 to 5.5 m/s in 3 s', () => expect(maxFootSlide({ ramp: [0, 5.5], seconds: 3 })).toBeLessThan(0.02));
test('no joint jumps while speed and turn change', () => expect(maxJointStepDeg({ script: 'zigzag', seconds: 10 })).toBeLessThan(25));
test('30, 60 and 120 Hz agree', () => {
  for (const hz of [30, 120]) expect(phaseAfter(4, hz)).toBeCloseTo(phaseAfter(4, 60), 2);
});
test('a half-second stall does not break the pose', () => {
  step(1 / 60, 60); step(0.5, 1); step(1 / 60, 60);
  expect(lastRun.anyNaN).toBe(false);
  expect(lastRun.maxFootSlideAfterStall).toBeLessThan(0.02);
});
test('teammates at the same speed are not in step', () => expect(phaseSpread(15, 3.5)).toBeGreaterThan(0.6)); // of a cycle
test('a hard turn leans into the curve, capped at 35 degrees', () => {
  expect(leanDeg({ speed: 5.5, turnRate: 1.2 })).toBeGreaterThan(15);
  expect(leanDeg({ speed: 5.5, turnRate: 9 })).toBeLessThanOrEqual(35);
});
```

- [ ] **Step 2: Run.** `npm test -- animator`. Expected: FAIL.
- [ ] **Step 3: Implement locomotion.** Pick the two loops around the current speed, blend by speed with a shared phase, then set playback rate so stride matches ground travel. Per-player seeded phase offset, ±6% rhythm and small arm-carriage offsets. Turning lean is `atan(speed × turnRate / 9.81)`.
- [ ] **Step 4: Implement transitions.** On any clip-set change, record each bone's rotation offset and angular velocity against the new pose, and decay both to zero with a quintic over the configured time.
- [ ] **Step 5: Implement foot lock.** When a contact flag turns on, store the foot's world position, solve thigh and calf with two-bone IK to hold it, and release over 0.08 s. Skip it at level 2. If the leg cannot reach, let go of the lock instead of stretching.
- [ ] **Step 6: Run.** Expected: PASS. Print the time for 30 agents and record it in the commit message.
- [ ] **Step 7: Commit** `feat: animate players with planted feet`

---

### Task 6: Many-player renderer

**Files:**
- Create: `src/render/levels.ts`, `src/render/players.ts`, `src/render/playerMaterial.ts`
- Test: `tests/unit/levels.test.ts`, `tests/browser/players.cjs`

**Interfaces:**
- Consumes: `players.bin`, `Animator.pose`, `QualityPreset.nearPlayers`
- Produces:
  - `pickLevels(distances: Float32Array, priority: Uint8Array, nearCap: number, previous: Uint8Array, out: Uint8Array): void`
  - `type PlayerLook = { build: number; team: 0 | 1; number: number; skin: 0 | 1 | 2 | 3; hairColor: number; bald: boolean }`
  - `loadPlayerTextures(): Promise<PlayerTextures>` where `PlayerTextures = { skin: THREE.DataArrayTexture; cloth, boots, hair: THREE.Texture }`
  - `class PlayerRenderer { constructor(pack: PlayerPack, textures: PlayerTextures, maxPlayers: number); readonly group: THREE.Group; setLooks(looks: readonly PlayerLook[]): void; update(pose: Float32Array, levels: Uint8Array, dt: number): void; dispose(): void }`
  - `window.__tl27.stats(): { calls, triangles, textureBytes }` for browser tests

- [ ] **Step 1: Write the failing unit tests**

```ts
test('near detail goes to priority players first, then the closest, never above the cap', () => {
  expect(levelsFor({ distances: [5, 6, 7, 28, 60], priority: [0, 0, 0, 1, 0], nearCap: 2 })).toEqual([0, 1, 1, 0, 2]);
});
test('a player hovering at 30 m does not flicker between levels', () => {
  expect(changesWhile([29.5, 30.5, 29.5, 30.5, 29.5])).toBe(0);
});
```

- [ ] **Step 2: Run.** `npm test -- levels`. Expected: FAIL. Implement with a 30 m boundary and 10% hysteresis. Expected: PASS.
- [ ] **Step 3: Implement the renderer.** One `InstancedBufferGeometry` per level. Poses go in an RGBA32F texture, 213 texels wide with one row per player. Deltas go in one RGBA32F texture per level. Extend `MeshStandardMaterial` through `onBeforeCompile`: read delta and pose with `texelFetch`, skin position and normal, then light normally. A matching `customDepthMaterial` casts shadows. A level change draws the player at both levels for 0.25 s with complementary dither patterns. Cull players outside the view before filling instance data.
- [ ] **Step 4: Browser check.** `node tests/browser/players.cjs` loads `?scene=players&count=30`, then asserts: no console errors, at most 8 draw calls for all players with shadows (12 during cross-fades), at most 160,000 player triangles at `nearCap` 6 before shadows, and the 30 projected player boxes each contain non-background pixels. It saves `out/players.png`.
- [ ] **Step 5: Look at `out/players.png`.** No exploded vertices, gaps between shirt and skin, inside-out faces or feet below ground. Fix before going on.
- [ ] **Step 6: Commit** `feat: draw 30 skinned players in a handful of calls`

---

### Task 7: Kits, numbers and skin

**Files:**
- Create: `src/render/kits.ts`
- Modify: `src/render/playerMaterial.ts`
- Test: `tests/unit/kits.test.ts`, `tests/browser/kits.cjs`

**Interfaces:**
- Produces: `type Kit = { shirt: string; accent: string; pattern: 'plain' | 'hoops' | 'stripes'; collar: string; shorts: string; socks: string; number: string }`, `KITS: { RSA: Kit; NZL: Kit }`, `drawKitLayer(kit: Kit): HTMLCanvasElement` (1024², in `kitUv` space), `drawNumberAtlas(): HTMLCanvasElement` (Barlow Bold, 1–23), `contrast(a: string, b: string): number`

- [ ] **Step 1: Write the failing test**

```ts
test.each(Object.entries(KITS))('%s numbers are readable', (_, k) => expect(contrast(k.shirt, k.number)).toBeGreaterThan(4.5));
test('the two teams cannot be confused', () => expect(contrast(KITS.RSA.shirt, KITS.NZL.shirt)).toBeGreaterThan(1.8));
```

- [ ] **Step 2: Run, then implement.** RSA: green `#0B7A3B` shirt, gold collar and numbers, white shorts, green socks. NZL: black `#111214` shirt, shorts and socks, white collar and numbers. No real crests, sponsors or maker's marks.
- [ ] **Step 3: Extend the material by `part`.** Cloth: roughness 0.85, normal map from `cloth.webp`, ambient occlusion. Skin: roughness 0.55, soft light wrap of 0.25 tinted red at the shadow edge, and a `sweat` value that lowers roughness to 0.35. Boots: roughness 0.4. Hair: alpha-tested, tinted by `hairColor`. A `wet` uniform darkens cloth by 25% and lowers its roughness to 0.45.
- [ ] **Step 4: Browser check.** `node tests/browser/kits.cjs` saves front, back and side close-ups of all six builds in both kits, dry and wet. Inspect them: numbers centred on the back, faces look human, skin not shiny plastic, prop and wing clearly different.
- [ ] **Step 5: Commit** `feat: add kits, numbers and skin shading`

---

### Task 8: Pitch, stadium and crowd

**Files:**
- Create: `src/world/pitch.ts`, `src/world/stadium.ts`, `src/world/crowd.ts`
- Test: `tests/unit/world.test.ts`

**Interfaces:**
- Produces:
  - `PITCH = { halfLength: 50, halfWidth: 34, inGoal: 7, twentyTwo: 28 }`, `pitchLines(): Line[]`, `createPitch(seed: number, quality: QualityPreset): { mesh: THREE.Object3D; setWet(v: number): void }`
  - `planStadium(seed: number, config: StadiumConfig): StadiumPlan` (pure data), `buildStadium(plan: StadiumPlan): THREE.Group`
  - `createCrowd(plan: StadiumPlan, count: number, seed: number): { mesh: THREE.InstancedMesh; setMood(v: number): void; update(t: number): void }`

- [ ] **Step 1: Write the failing tests**

```ts
test('line markings are where the laws put them', () => {
  for (const z of [-50, -28, 0, 28, 50]) expect(hasSolidLineAcross(z)).toBe(true);
  for (const z of [-10, 10]) expect(hasDashedLineAcross(z)).toBe(true);
  expect(POSTS).toEqual({ gap: 5.6, crossbar: 3.0, height: 16 });
});
test('ten seeds give ten different stadiums that all make sense', () => {
  const plans = range(10).map(s => planStadium(s, stadium));
  expect(new Set(plans.map(p => JSON.stringify(p))).size).toBe(10);
  for (const p of plans) {
    expect(p.minDistanceToTouchline).toBeGreaterThanOrEqual(5);
    expect(p.seats).toBeGreaterThanOrEqual(20000);
    expect(p.towers.every(t => t.height >= 25 && t.height <= 70)).toBe(true);
  }
});
test('the same seed gives the same stadium', () => expect(planStadium(3, stadium)).toEqual(planStadium(3, stadium)));
test.each([6000, 12000, 20000])('%i spectators all get a seat', n => expect(new Set(seatsFor(n)).size).toBe(n));
```

- [ ] **Step 2: Run, then implement the pitch.** One plane with a custom fragment pass on `MeshStandardMaterial`: tiling grass colour and normal generated from seeded noise at 1024², 5 m mowing bands that change brightness with view direction, worn patches, and analytic anti-aliased lines with grass showing through. `setWet` darkens turf and lowers roughness in noise-shaped puddles. Instanced blades within `grassRadius` of the camera.
- [ ] **Step 3: Implement the stadium.** Merge static geometry by material: at most 8 draw calls. Fictional sponsor names on hoardings.
- [ ] **Step 4: Implement the crowd.** One instanced mesh of two crossed quads with a generated atlas of 16 people in two poses. Clothing colour per instance, 60% in team colours. Movement happens in the vertex shader.
- [ ] **Step 5: Run.** `npm test -- world`. Expected: PASS. Commit `feat: add pitch, seeded stadium and crowd`

---

### Task 9: Light, weather and quality presets

**Files:**
- Create: `src/render/lighting.ts`, `src/render/weather.ts`, `src/render/post.ts`, `src/render/resolution.ts`
- Test: `tests/unit/resolution.test.ts`, `tests/browser/shots.cjs`

**Interfaces:**
- Produces:
  - `type Weather = 'clear' | 'floodlit' | 'rain'` (overcast arrives in stage 1)
  - `createLighting(scene, renderer, plan: StadiumPlan, weather: Weather, q: QualityPreset): { update(focus: THREE.Vector3): void; dispose(): void }`
  - `createWeather(scene, weather): { update(dt: number, camera): void; readonly wet: number; dispose(): void }`
  - `createPost(renderer, scene, camera, q): { render(): void; setSize(w: number, h: number): void; dispose(): void }`
  - `class ResolutionScaler { constructor(targetMs: number); push(frameMs: number): number }` returning a scale from 0.6 to 1
  - `SHOTS: Record<'behindCarrier' | 'closeUp' | 'conversion' | 'cornerFlag' | 'establishing', CameraShot>`

- [ ] **Step 1: Write the failing tests**

```ts
test('holds full size when fast', () => expect(run(Array(300).fill(14))).toBe(1));
test('drops when slow but never below 60%', () => expect(run(Array(3000).fill(40))).toBe(0.6));
test('one long frame changes nothing', () => expect(run([...Array(100).fill(14), 200, ...Array(100).fill(14)])).toBe(1));
test('recovers slowly without bouncing', () => expect(scaleChanges([...Array(120).fill(25), ...Array(1200).fill(12)])).toBeLessThan(12));
```

- [ ] **Step 2: Run, then implement the scaler.** `npm test -- resolution`. Expected: FAIL, then PASS.
- [ ] **Step 3: Implement lighting.** Clear: warm sun at 22° elevation, with stand shade across half the pitch. Floodlit and rain: one shadow-casting key light plus four faint shadow blobs per player, pointing away from the towers. The shadow camera fits a 45 m square around the focus and snaps to texels so edges don't crawl. Reflections and ambient light come from one PMREM capture of the stadium and sky. Soft contact patch under each foot.
- [ ] **Step 4: Implement weather and post.** Rain: 4,000 instanced streaks around the camera, brighter near floodlights, plus splash sprites. It sets `wet` to 1 on pitch and players. Post: half-float target with MSAA from the preset (fast edge filter when 0), AgX tone mapping, a mild broadcast grade, bloom only when enabled. Light shafts are additive cones on the towers.
- [ ] **Step 5: Browser check.** `node tests/browser/shots.cjs` captures all five shots in all three weathers at 1920×1080 into `out/shots/`. It asserts no console errors, at most 120 draw calls, 600,000 triangles and 200 MB of textures in every shot at `high`.
- [ ] **Step 6: Inspect all fifteen images** against the spec's bar: "each reads as a broadcast frame", shadows anchor every player, wet turf reflects lights. Fix what fails.
- [ ] **Step 7: Commit** `feat: add lighting, weather and quality presets`

---

### Task 10: Benchmark, results and look-around mode

**Files:**
- Create: `src/bench/{agents,runner,report,ui,support}.ts`
- Modify: `src/main.ts`, `index.html`
- Test: `tests/unit/bench.test.ts`, `tests/browser/bench.cjs`

**Interfaces:**
- Produces:
  - `window.__tl27.back(): boolean`, true when the page handled Back
  - `createAgents(count: 14 | 30, seed: number): { states: AgentState[]; looks: PlayerLook[]; update(dt: number): void }`. Players run support lines and defensive drift between 0 and 5.5 m/s and never overlap.
  - `CASES: BenchCase[]`, `class BenchRunner { start(): void; frame(nowMs: number, cpuMs: number): void; interrupt(): void; readonly done: boolean; readonly results: CaseResult[] }`
  - `summarise(frameMs: readonly number[]): { medianFps: number; low1Fps: number }`, where `low1Fps` is 1000 divided by the mean of the slowest 1% of frames
  - `formatReport(results: CaseResult[], device: DeviceInfo): string`
  - `checkSupport(): string | null`, a message for the player or null

**Cases**, each 2 s warm-up and 15 s measured, resolution fixed at 100%:

| # | Preset | Players | Weather |
| --- | --- | --- | --- |
| 1 | performance | 30 | floodlit |
| 2 | balanced | 14 | floodlit |
| 3 | balanced | 30 | floodlit |
| 4 | high | 14 | rain |
| 5 | high | 30 | rain |
| 6 | max | 30 | rain |

- [ ] **Step 1: Write the failing unit tests**

```ts
test('frame statistics', () => {
  const s = summarise([...Array(99).fill(16), 40]);
  expect(s.medianFps).toBeCloseTo(62.5, 1);
  expect(s.low1Fps).toBeCloseTo(25, 1);
});
test('an interrupted case starts again and keeps none of its frames', () => {
  const r = startedRunner(); feed(r, 5); r.interrupt(); feed(r, 17);
  expect(r.results).toHaveLength(1);
  expect(r.results[0].frames).toBeLessThanOrEqual(15 * 60 + 1);
  expect(r.results[0].low1Fps).toBeGreaterThan(55);
});
test('report states the verdict against the spec', () => {
  const text = formatReport(sample({ preset: 'high', players: 30, medianFps: 60, low1Fps: 52 }), device);
  expect(text).toContain('High · 30 players · rain: 60 fps, slowest 1% 52 fps, PASS');
});
test('agents never overlap', () => expect(minPairDistance(createAgents(30, 27), 60)).toBeGreaterThan(0.6));
```

- [ ] **Step 2: Run, then implement.** The report lists, per case, median and slowest-1% fps, CPU ms for animation and for drawing, GPU ms when `EXT_disjoint_timer_query_webgl2` exists, draw calls, triangles and pixel size. It also lists GPU name, WebView version, screen refresh rate and load time. High passes at 60 and 50 fps. Balanced passes at 60 and 45. Performance passes when no frame-rate figure is below 30.
- [ ] **Step 3: Implement the screens.** Menu: **Run test** (about 2 minutes), **Long test** (14 minutes on High, 30 players, rain, scaler on, fps for each minute to show heat, and memory at the start and end), **Look around** (five camera shots, three weathers, four presets, slow motion at 25%). The results screen has **Copy results** and the full text in a selectable box. A hidden page calls `interrupt()`.
- [ ] **Step 4: Implement failure messages.** No WebGL 2: "This phone's web component is too old. Update Android System WebView in the Play Store, then try again." Context lost: "The graphics were reset. Tap to restart." Copy refused: select the text and show "Press and hold to copy."
- [ ] **Step 5: Browser check.** `node tests/browser/bench.cjs` runs with `?fast=1` (1 s cases) and asserts that: all six results appear, hiding the page mid-case restarts that case, a rejected `clipboard.writeText` shows the fallback, a forced `WEBGL_lose_context` shows the restart message, `getContext` stubbed to null shows the WebView message, every button is at least 48 px and inside `env(safe-area-inset-*)`, and `__tl27.back()` returns true from a test or results screen (landing on the menu) and false from the menu.
- [ ] **Step 6: Commit** `feat: add phone benchmark and look-around mode`

---

### Task 11: Android app

**Files:**
- Create: `android/settings.gradle`, `android/build.gradle`, `android/app/build.gradle`, `android/app/src/main/AndroidManifest.xml`, `android/app/src/main/java/game/touchline/rugby27/MainActivity.java`, `android/app/src/main/res/` (icon, name, theme), `android/install-sdk.sh`, `android/make-key.sh`, `android/build-apk.sh`, `android/check-apk.sh`

**Interfaces:**
- Consumes: `dist/`, `window.__tl27.back()` from Task 10
- Produces: `out/touchline27-stage0.apk`, version name `0.1.0`, version code 1. Page origin `https://appassets.androidplatform.net/`, served from the APK.

- [ ] **Step 1: Write `check-apk.sh` first.** It fails unless `apksigner verify` succeeds, and `aapt2 dump badging` shows package `game.touchline.rugby27`, `sdkVersion:'26'`, `targetSdkVersion:'36'` and **no `uses-permission` line**. It also requires every file in `dist/` to be in the APK, an APK under 80 MB, and `aapt2 dump xmltree` to show `configChanges` covering orientation, screenSize, smallestScreenSize, screenLayout and density. Run it. Expected: FAIL, no APK.
- [ ] **Step 2: SDK.** `install-sdk.sh` downloads `commandlinetools-linux-17093898_latest.zip` to `$ANDROID_HOME` (default `$HOME/android-sdk`) and installs `platforms;android-36` and `build-tools;36.0.0`.
- [ ] **Step 3: Key.** `make-key.sh` creates a 4096-bit RSA key valid for 30 years in `$TL27_KEYS` (default `$HOME/tl27-keys`, outside the repository) with a random password file. It refuses to overwrite an existing key. `build-apk.sh` stops with a clear message if the key is missing.
- [ ] **Step 4: Activity.** Plain Java, no AndroidX, so no extra permission appears. `shouldInterceptRequest` serves APK assets with correct types for `.js`, `.bin`, `.webp`, `.woff2` and 404 for everything else, and other origins are refused. JavaScript on. File access, content access and external navigation off. Immersive full screen, `sensorLandscape`, screen kept on, content drawn into the cut-out area. `configChanges` covers orientation, screen size and density, so rotation does not restart the page. Pause and resume call the WebView's own. Back uses `OnBackInvokedCallback` on API 33 and newer, and `onBackPressed` below. If `__tl27.back()` returns false, the app closes.
- [ ] **Step 5: Build and check.** `npm run build && android/build-apk.sh && android/check-apk.sh out/touchline27-stage0.apk`. Expected: PASS.
- [ ] **Step 6: Check the packaged page.** Unzip the APK's assets into a new empty folder, serve that folder and run `tests/browser/bench.cjs` against it. Expected: PASS.
- [ ] **Step 7: Confirm no secrets.** `git status --ignored` shows no key or password file inside the repository. Commit `feat: package touchline27 for Android`

---

### Task 12: Visual review, README and handover

**Files:**
- Create: `README.md`, `CREDITS.md`, `tests/browser/clip.cjs`
- Modify: `docs/superpowers/specs/2026-12-27-touchline-rugby-27-design.md` (only once the owner's phone results arrive)

- [ ] **Step 1: Record clips.** `clip.cjs` steps the scene at a fixed 1/60 s, captures frames, and joins them with ffmpeg into two 8 s 720p videos: match camera, and a side view of jog-to-run at 25% speed.
- [ ] **Step 2: Watch them frame by frame** at landings and level changes. Look for sliding feet, popping, stiff arms, marching in step, floating players and kit poking through skin. Fix, then record again.
- [ ] **Step 3: Write `README.md`:** what this build is, controls, how to read the results, config table, rebuilding assets and the APK, supported devices, and what has not been tested. `CREDITS.md` carries the CMU wording from the spec exactly, plus MakeHuman, Three.js and Barlow licences.
- [ ] **Step 4: Full check.** `npm run typecheck && npm test && npm run build`, all browser checks, and `check-apk.sh`. Expected: all pass.
- [ ] **Step 5: Commit, push, and send the owner:** the APK, both videos, three best stills, and the key with its password file and a note to keep them safe. Include install steps for the S24 Ultra: open the APK, allow installs from that app, and turn off Auto Blocker (Settings → Security and privacy) if Samsung blocks it.
- [ ] **Step 6: Stop and wait for the phone results.** Then record them in the spec's section 8, confirm or lower the budgets, and plan stage 1.

## Not in this stage

Hand-built sprints (7.5 and 9.5 m/s), passes, kicks, tackles, physics falls, the ball, rules, sound, overcast weather, extra hairstyles and touch controls. The report cannot include the cost of physics falls, so the plan for stage 1 must keep part of the 5 ms budget free for them.
