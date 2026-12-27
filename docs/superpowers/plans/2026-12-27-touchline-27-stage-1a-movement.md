# Touchline Rugby 27 · Stage 1A Movement Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** All 71 moves of the spec's section 5.6, with a ball in the hands, paired tackles and physics falls, shown to the owner as clips before any match code depends on them.

**Architecture:** The offline pipeline cuts one-shot moves from motion capture and builds the rest from code-driven key poses, into `assets/moves.bin`. The existing `Animator` gains a layer that plays moves over the running loops, arm reach, head aim and partner alignment. Rapier takes over a player's skeleton for falls and hands it back to a get-up.

**Tech Stack:** As stage 0, plus `@dimforge/rapier3d-compat` 0.21.0 (Apache 2.0).

**Spec:** `docs/superpowers/specs/2026-12-27-touchline-rugby-27-design.md`, section 5 above all.

## Stage 1 in three plans

| Plan | Delivers | Needs |
| --- | --- | --- |
| **1A Movement** (this one) | 71 moves, viewer, clips for the owner | Stage 0 |
| [1B Simulation](2026-12-27-touchline-27-stage-1b-simulation.md) | A complete Sevens match without graphics, balanced over hundreds of games | `src/config/timing.ts`, `src/core/{hits,holds,kickPath}.ts` from 1A |
| [1C Playable match](2026-12-27-touchline-27-stage-1c-playable-match.md) | The game: camera, touch, display, menus, sound, looks, APK | 1A and 1B, and the owner's verdict on the 1A clips |

## Global Constraints

- The game lives in `touchline27/`. All paths are relative to it unless they start with `docs/`. Run all commands from it.
- WebGL 2 only. Only free assets that allow commercial use. Offline, **no Android permissions**.
- **World axes:** metres, Y up, screen right is +X, attack is towards −Z. Heading `h` faces `(sin h, 0, −cos h)`. **Model space** faces −Z with feet at y = 0.
- A planted foot moves less than 2 cm while on the ground.
- Ball within 3 cm of the carrying hand. Tackler's hands within 5 cm of the opponent during the hold. Overlap in contact under 4 cm. Boot meets ball within 2 cm on the launch frame.
- Blend times: 0.20 s running, 0.12 s ball actions, 0.08 s into contact, 0.30 s out of get-ups. Bodies align over 0.15 s.
- Simulation, animation and physics together stay under 5 ms per frame on the phone. At most 6 physics falls at once.
- Runtime frame loops allocate nothing. Tunable values live in `src/config/`, typed, with units, range-checked.
- Functions used in a test but not listed under **Produces** are test helpers. Write them with the test, in `tests/unit/helpers/`.
- Generated files in `assets/` are committed. Sources are pinned by address and sha256.
- The repository is public: no real player names, no owner details, no keys.
- **Change from the spec:** hand-built moves are key poses in the existing TypeScript pipeline, not in Blender. They stay regenerable from the repository, share the game's own bone and reach code, and need no extra program.

## Review Focus

1. **A move is cut short:** tackled mid-pass, passing mid-catch, caught by a second tackler. Nothing jumps, and no hand holds a ball that has gone. *(Task 3)*
2. **A fall goes wrong:** a seventh fall starts, a body never settles, or the physics explodes. The plain animated fall plays, and the player is on their feet within 3 s of hitting the ground. *(Task 9)*
3. **Very different bodies meet:** the smallest half-back tackles the largest lock. Hands still land on the opponent and nobody floats. *(Task 8)*
4. **The frame rate drops or stalls half a second during a kick or hit.** The move carries on from where it should be, not from where it stopped. *(Task 3)*
5. **The carrier is drawn at middle or far detail,** which leaves out fingers and the ball socket. The ball is still in the hand. *(Task 4)*

## File Structure

| Path | Responsibility |
| --- | --- |
| `pipeline/sources.ts`, `retarget.ts`, `loops.ts` | Extended: more CMU clips, 100STYLE files read out of the large zip, new loops |
| `pipeline/sprint.ts` | Turns the captured run into the fast and sprint loops |
| `pipeline/moves/poseKit.ts` | Key poses to motion: reach, steps, smoothing, overlap |
| `pipeline/moves/{captured,ball,kicks,evasion,tackles,holds,mood}.ts` | Move definitions by group |
| `pipeline/moves/pack.ts` | Writes `assets/moves.bin` |
| `src/config/timing.ts` | Durations that animation and simulation must agree on |
| `src/core/{hits,holds,kickPath}.ts` | Where bodies and ball stand in contact, binds and kicks. Pure: no graphics |
| `src/anim/moves.ts` | Move names, loading, sampling |
| `src/anim/actions.ts` | Which move each player is in, and how it mixes with running |
| `src/anim/{reach,bodyShape,pairs,falls}.ts` | Arm reach, body capsules, partner alignment, physics |
| `src/render/ball.ts` | The ball |
| `src/dev/moves.ts`, `tests/browser/moves.cjs` | Move viewer and its check |

---

### Task 1: Move catalogue, timing and captured moves

**Files:**
- Create: `src/config/timing.ts`, `src/anim/moves.ts`, `pipeline/moves/{captured,pack}.ts`
- Modify: `pipeline/{sources,retarget,loops,run}.ts`
- Test: `tests/unit/moves.test.ts`, `tests/unit/helpers/human.ts`

**Interfaces:**
- Consumes: `retarget(bvh, rig, from, to, facing)`, `placeBone(rig, rot, root, bone)`, `writePack`, `readPack`, `sampleClip`
- Produces:
  - `MOVE_IDS`: group name to list of ids. `type MoveId`. `LOOP_IDS`: the 11 that live in `clips.bin` (`idle idleReady idleHands walk jog run fast sprint shuffleL shuffleR backpedal`). The other 60 live in `moves.bin`
  - `interface Move { id: MoveId; seconds: number; part: 'full' | 'upper'; blend: 'run' | 'ball' | 'contact' | 'getUp'; marks: Readonly<Record<string, number>>; travel: Float32Array }`. `marks` are seconds from the start. `travel` is x, z and turn per frame at 60 fps
  - `loadMoves(buffer: ArrayBuffer): MoveSet` with `get(id: MoveId, track?: 'self' | 'partner'): Move`
  - `sampleMove(move: Move, t: number, bones: readonly number[], rot: Floats, root: Floats): void`, clamped to the ends
  - `timing` config: `align 0.15, fallAfter 0.35, dropKick 0.650, punt 0.416, followThrough 0.460, tackle 0.49, tackleLock 1.04, intercept 0.74, interceptLock 0.87, passShort 0.12, passLong 0.20, getUpFront 1.3, getUpBack 1.6, getUpSide 1.6` in seconds
  - `retarget(..., rest: 'firstFrame' | 'zero')`. 100STYLE's T-pose is its zero pose, CMU's is frame 0
  - Test helper `expectHuman(move)`: knees and elbows fold one way only, no joint turns faster than 1,800°/s, planted feet move under 2 cm, nothing sinks more than 1 cm into the ground

Ids by group:

| Group | Ids |
| --- | --- |
| locomotion | `idle idleReady idleHands walk jog run fast sprint start stop shuffleL shuffleR backpedal` |
| evasion | `cutL cutR sidestepL sidestepR spin fendL fendR stumble` |
| ball | `passShortL passShortR passLongL passLongR offloadL offloadR catchChest catchOverhead catchLow catchJump pickUp diveOnBall` |
| kicking | `chip punt dropKick placeKick` |
| tackling | `hitFrontLegs hitFrontWaist hitFrontChest hitLeftLegs hitLeftWaist hitRightLegs hitRightWaist hitBehindLegs hitBehindWaist hitBehindChest tackleMiss heldUp` |
| breakdown | `presentBall clearOut bindDrive stealAttempt digPass` |
| ground | `getUpFront getUpBack getUpLeft getUpRight` |
| mood | `diveScore touchDown celebrate1 celebrate2 celebrate3 dejected1 dejected2 kickerRoutine` |
| setPieces | `scrumBind scrumDrive lineoutThrow lineoutJump tapAndGo` |

Measured source frames (120 fps for CMU, 60 fps for 100STYLE):

| Move | Source |
| --- | --- |
| `getUpFront` | 139_16, 210–413 (1.69 s, played in 1.3 s) |
| `getUpBack` | 140_09, 147–523 (3.13 s, played in 1.6 s) |
| `getUpLeft`, `getUpRight` | 140_04, 413–785 (3.10 s, played in 1.6 s), and its mirror image |
| `stop` | 127_05, 26–224 (5.5 to 0.6 m/s) |
| `start` | 127_19, from its stop near 165 to the end |
| `idleReady` | 77_03, its stillest 2 s, closed like `idle` |
| `shuffleR`, `shuffleL` | 100STYLE `Neutral_SR` near 2715 and 2910, up to 1.6 m/s |
| `backpedal` | 100STYLE `Neutral_BR` near 535, 1.4 m/s |

- [ ] **Step 1: Write the failing tests**

```ts
test('the catalogue is the spec\'s list', () => {
  const counts = Object.fromEntries(Object.entries(MOVE_IDS).map(([g, ids]) => [g, ids.length]));
  expect(counts).toEqual({ locomotion: 13, evasion: 8, ball: 12, kicking: 4, tackling: 12, breakdown: 5, ground: 4, mood: 8, setPieces: 5 });
  expect(LOOP_IDS).toHaveLength(11);
});
// chestUp: 1 = chest faces the sky, −1 = the ground. chestSide: 1 = lying on the left side.
test.each([['getUpFront', 'chestUp', -1], ['getUpBack', 'chestUp', 1], ['getUpLeft', 'chestSide', 1], ['getUpRight', 'chestSide', -1]] as const)(
  '%s starts lying the right way and ends on both feet', (id, axis, sign) => {
    const m = moves.get(id);
    expect(facing(m, 0)[axis] * sign).toBeGreaterThan(0.7);
    expect(hipHeight(m, m.seconds)).toBeGreaterThan(0.9 * STANDING_HIP);
    expectHuman(m);
  });
test('get-ups take as long as the simulation expects', () => {
  expect(moves.get('getUpFront').seconds).toBeCloseTo(timing.getUpFront, 2);
  expect(moves.get('getUpBack').seconds).toBeCloseTo(timing.getUpBack, 2);
});
test('stop brings a run down to standing', () => {
  expect(speedAt(moves.get('stop'), 0.1)).toBeGreaterThan(4.5);
  expect(speedAt(moves.get('stop'), moves.get('stop').seconds)).toBeLessThan(0.7);
});
test.each([['shuffleR', 1, 0], ['shuffleL', -1, 0], ['backpedal', 0, 1]] as const)('%s travels the right way while facing forwards', (id, x, z) => {
  const d = travelDirection(loop(id)); // model space: +x right, +z backwards
  expect(d.x * x + d.z * z).toBeGreaterThan(0.97);
});
```

- [ ] **Step 2: Run** `npx vitest run tests/unit/moves.test.ts`. Expected: FAIL, no module `src/anim/moves`.
- [ ] **Step 3: Implement the sources.** Add the CMU clips above with their sha256. For 100STYLE, read the central directory of `https://zenodo.org/records/8127870/files/100STYLE.zip` (1,468,515,354 bytes) with HTTP ranges, then only the wanted entries: `Neutral_SR.bvh` (sha256 `804046d4d29109515fa3f6268f85873bab1dc3d08b87dabbe644eddbf00aec71`) and `Neutral_BR.bvh` (`5661951058a5ec50e02a6708a5f9d3ccd09ff768051584cac9611aee8402ea13`), about 3 MB together.
- [ ] **Step 4: Implement `packMoves(rig: Rig): Promise<Uint8Array>`.** 60 fps, the 32 middle-detail bones as 16-bit quaternions, two finger-curl bytes per frame, pelvis path without travel. `loops.ts` gains the three new loops with their own `direction`.
- [ ] **Step 5: Run** `npm run assets && npm test`. Expected: PASS, and a second `npm run assets` leaves `git status` unchanged.
- [ ] **Step 6: Commit** `feat: add move catalogue and captured moves`

---

### Task 2: Fast and sprint loops

**Files:**
- Create: `pipeline/sprint.ts`
- Modify: `pipeline/loops.ts`, `src/anim/{clips,locomotion}.ts`
- Test: `tests/unit/clips.test.ts`, `tests/unit/animator.test.ts`

**Interfaces:**
- Consumes: the captured `run` loop, `placeBone`
- Produces: `makeFaster(run: Loop, target: GaitTarget, rig: Rig): Loop & { contact: Uint8Array }` with `GaitTarget = { speed, stepsPerSecond, contact, leanDeg, kneeDeg }`. `ClipSet.loops` keeps the forward loops by speed (now up to 9.5). `ClipSet.sideways: { left: Clip; right: Clip; back: Clip }`, `ClipSet.idles: Clip[]`

| Loop | Steps/s | Step | Foot on ground | Lean | Peak knee bend |
| --- | --- | --- | --- | --- | --- |
| fast 7.5 | 3.75 | 2.00 m | 0.145 s | 7° | 115° |
| sprint 9.5 | 4.4 | 2.16 m | 0.11 s | 8° | 125° |

- [ ] **Step 1: Write the failing tests**

```ts
test.each([['fast', 3.75, 2.0, 0.145, 7, 115], ['sprint', 4.4, 2.16, 0.11, 8, 125]])('%s meets the spec', (id, rate, step, contact, lean, knee) => {
  const g = measureGait(loop(id));
  expect(Math.abs(g.stepsPerSecond - rate)).toBeLessThan(0.15);
  expect(Math.abs(g.step - step)).toBeLessThan(0.05);
  expect(Math.abs(g.contact - contact)).toBeLessThan(0.015);
  expect(Math.abs(g.leanDeg - lean)).toBeLessThan(2);
  expect(Math.abs(g.kneeDeg - knee)).toBeLessThan(6);
});
test('a sprinter drives with bent arms and a high knee', () => {
  const g = measureGait(loop('sprint'));
  expect(g.elbowDeg.min).toBeGreaterThan(55); expect(g.elbowDeg.max).toBeLessThan(125);
  expect(g.thighLiftDeg).toBeGreaterThan(65); // from hanging straight down
});
```

Add `fast` and `sprint` to every `test.each(moving)` in `clips.test.ts`, and 7.5, 8.5, 9.5 and 9.7 m/s to the planted-feet, hip-height and sinking tests in `animator.test.ts`. The acceleration test now runs 0 to 9.6 m/s in 3 s.

- [ ] **Step 2: Run.** Expected: FAIL, no loop named `fast`.
- [ ] **Step 3: Implement.** Set the foot path first: on the ground it moves back at the loop's speed for the contact time, then a swing whose heel height gives the wanted knee bend. Solve legs by reach. Scale the captured pelvis, spine, shoulder and arm swing about their own averages, so the sprint keeps the actor's rhythm.
- [ ] **Step 4: Run** `npm run assets && npm test`. Expected: PASS.
- [ ] **Step 5: Look.** Add a sprint row to `?scene=players`, screenshot 8 phases from the side and compare with the table. Fix stiffness now, since every later clip rides on this.
- [ ] **Step 6: Commit** `feat: add fast and sprint loops`

---

### Task 3: Moves over running

**Files:**
- Create: `src/anim/{actions,reach}.ts`
- Modify: `src/anim/animator.ts`, `src/assets.ts`, `src/bench/agents.ts`, `src/dev/*.ts`
- Test: `tests/unit/actions.test.ts`

**Interfaces:**
- Consumes: `MoveSet`, `sampleMove`, `Inertia.start`, `blend`
- Produces:
  - `new Animator(clips, moves, pack, count, seed)`, and `newAgent(from?: Partial<AgentState>): AgentState`
  - `AgentState` gains `drift` (radians from facing to direction of travel, 0 forwards), `crouch` (0–1, hips lowered and stride shortened for the tackle approach) and `tired` (0–1, looks only)
  - `play(agent, id: MoveId, options?: { at?: number; rate?: number }): void`. `at` is how many seconds of the move are already over. `stop(agent): void`, `current(agent): MoveId | null`
  - `look(agent, x, y, z, weight): void` and `reach(agent, hand: 0 | 1, x, y, z, weight): void`, both in world metres. They hold until changed
  - `bone(agent, bone: number, out: Float64Array): void`: world position and rotation, seven numbers

Rules: a `full` move owns the whole body and its feet are planted by its own steps. An `upper` move owns the spine upwards, and legs keep running. Every change goes through `Inertia` with the move's blend time. The moment a move ends or is replaced, the running pose takes over the same way.

- [ ] **Step 1: Write the failing tests**

```ts
test('an upper-body move leaves the running legs alone', () => {
  const a = running(7), b = running(7); a.animator.play(0, 'celebrate1');
  expect(largestGap(a, b, LEG_BONES, 0.5)).toBeLessThan(0.02);
  expect(footSlip(a, 0.8)).toBeLessThan(0.02);
});
test.each(pairsOf(['getUpFront', 'stop', 'start', 'celebrate1']))('%s cut short by %s does not jump', (first, second) => {
  const r = running(5); r.animator.play(0, first); advance(r, 0.23); r.animator.play(0, second);
  expect(largestJump(r, 0.5)).toBeLessThan(JUMP_LIMIT); // the limit the running tests use
});
test('a stalled frame lands where the move should be', () => {
  const smooth = playFor('stop', Array(45).fill(1 / 60)), stalled = playFor('stop', [0.1, 0.5, 0.15]);
  expect(poseGap(smooth, stalled)).toBeLessThan(0.02);
});
test('joining a move late equals having played it from the start', () =>
  expect(poseGap(playFor('stop', Array(60).fill(1 / 60)), playFrom('stop', 0.5, Array(30).fill(1 / 60)))).toBeLessThan(0.02));
test.each([Math.PI / 2, -Math.PI / 2, Math.PI])('moving at an angle of %s to the way they face, feet stay planted', drift =>
  expect(footSlip(moving({ speed: 2.5, drift }), 3)).toBeLessThan(0.02));
test('the head turns to a target, but no further than a neck can', () => {
  expect(headYaw(lookingAt(60))).toBeCloseTo(60, -1);
  expect(headYaw(lookingAt(150))).toBeLessThan(80);
});
test('a hand reaches a point within arm\'s length and stops short of one that is not', () => {
  expect(handGap(reachingFor(0.45))).toBeLessThan(0.005);
  expect(elbowDeg(reachingFor(1.4))).toBeGreaterThan(5); // never locked straight
});
```

- [ ] **Step 2: Run.** Expected: FAIL, `play` is not a function.
- [ ] **Step 3: Implement** `Actions` (per-player move, time and part) and `reach.ts` (`reachArm(q, p, side, target, weight)`, two bones with the elbow kept on its natural side). Shuffles and backpedal scale up to 2.5 m/s through the existing stride stretch. Until Task 11 builds the real `celebrate1`, a test helper supplies one: both arms raised over 0.4 s.
- [ ] **Step 4: Run** `npm test`. Expected: PASS, and the 30-player budget test stays under 2.5 ms.
- [ ] **Step 5: Commit** `feat: play moves over running, with look and reach`

---

### Task 4: Pose kit, ball and carrying

**Files:**
- Create: `pipeline/moves/poseKit.ts`, `src/render/ball.ts`
- Modify: `src/anim/animator.ts`, `pipeline/moves/pack.ts`
- Test: `tests/unit/poseKit.test.ts`, `tests/unit/ball.test.ts`

**Interfaces:**
- Produces:
  - `buildMove(rig: Rig, base: Loop | null, keys: Key[], options: { seconds: number; lag?: number }): Motion`
  - `Key = { t: number; exact?: boolean; pelvis?: Vec3; pelvisTurn?: Vec3; spine?: Vec3; chest?: Vec3; head?: Vec3; handL?: Reach; handR?: Reach; footL?: Step; footR?: Step; curl?: [number, number] }`. Turns are pitch, yaw and roll in degrees. `Reach = { at: Vec3; space: 'model' | 'chest' | 'ball'; elbow?: Vec3; palm?: Vec3 }`. `Step = { at: Vec3; heading: number; pitch?: number; down: boolean }`
  - `BALL = { length: 0.29, width: 0.19 }` in metres, and `createBall(): { mesh: THREE.Mesh; place(position, rotation): void; setWet(v): void; dispose(): void }`
  - `animator.carry(agent, how: 'none' | 'left' | 'right' | 'both'): void`, `animator.ball(agent, out: Float64Array): void` (world position and rotation of a carried ball), `animator.setHold(agent, hand: 0 | 1, on: boolean): void`

- [ ] **Step 1: Write the failing tests**

```ts
test('an exact key is hit exactly, the rest are smoothed', () => {
  const m = buildMove(rig, null, [{ t: 0, ...STAND }, { t: 0.4, exact: true, handR: { at: [0.3, 1.2, -0.5], space: 'model' } }, { t: 0.8, ...STAND }], { seconds: 0.8 });
  expect(distance(handAt(m, 0.4), [0.3, 1.2, -0.5])).toBeLessThan(0.005);
});
test('hands trail the body, as they do on a person', () => expect(peakTime(TWIST, 'hand') - peakTime(TWIST, 'pelvis')).toBeGreaterThan(0.03));
test('a planted foot stays put through any body movement', () => expect(slip(TWIST)).toBeLessThan(0.005));
test.each(gridOf(['left', 'right', 'both'], [0, 1, 2], [2, 9]))('ball held in %s hand(s) at level %i and %s m/s stays in the hand', (how, level, speed) => {
  const r = carrying({ how, level, speed });
  expect(worstOver(r, 2, () => ballToHand(r))).toBeLessThan(0.03);
});
test.each(BUILDS)('$id holds the ball outside their own body', b => expect(ballInsideChest(carrying({ how: 'both', build: b }))).toBeLessThan(0.01));
```

- [ ] **Step 2: Run.** Expected: FAIL, no module `poseKit`.
- [ ] **Step 3: Implement.** Channels a key leaves out keep the base clip or the last key. Interpolate with a non-uniform Catmull-Rom curve on each channel. `lag` (default 0.033 s) delays the chest behind the pelvis, then the arms and hands, except round `exact` keys. Limbs are solved by reach after the trunk.
- [ ] **Step 4: Implement carrying and the ball.** Three upper-body hold poses are mixed over any loop, with fingers curled round the ball and one arm free to swing in `left` and `right`. At middle and far detail the ball hangs off the hand bone with the socket's offset. The ball is one draw call: four panels, stitching, two-colour print, no maker's marks.
- [ ] **Step 5: Run** `npm test`. Expected: PASS. **Commit** `feat: add pose kit, ball and carrying`

---

### Task 5: Passing and catching

**Files:**
- Create: `pipeline/moves/ball.ts`
- Test: `tests/unit/moves-ball.test.ts`

**Interfaces:**
- Consumes: `buildMove`, `reach`, `BALL`, `timing.passShort`, `timing.passLong`
- Produces: the 12 ball moves, all `upper` except `catchJump`, `catchLow`, `pickUp`, `diveOnBall`. Marks: `release` on passes and offloads, `catch` on catches (0.30 s in), `gather` on `pickUp` and `diveOnBall`

- [ ] **Step 1: Write the failing tests**

```ts
test.each(PASSES)('%s leaves from the fingertips on time', id => {
  const m = moves.get(id);
  expect(m.marks.release).toBeCloseTo(id.startsWith('passLong') ? timing.passLong : timing.passShort, 2);
  expect(fingertipsToBall(m, m.marks.release)).toBeLessThan(0.03);
  expect(handDirection(m, m.marks.release).x * (id.endsWith('L') ? -1 : 1)).toBeGreaterThan(0.8);
});
test.each(['passLongL', 'passLongR'])('%s starts in the hips and ends in the hands', id =>
  expect(ordered(peakTimes(moves.get(id), ['pelvis', 'spine4', 'upperArm', 'hand']))).toBe(true));
test.each([['catchChest', 1.25], ['catchOverhead', 2.15], ['catchLow', 0.45], ['catchJump', 2.75]])('%s meets the ball at %s m', (id, height) => {
  const r = catching(id, height);
  expect(handsReadyBefore(r)).toBeGreaterThan(0.05);   // seconds before the ball arrives
  expect(handsToBall(r, 'catch')).toBeLessThan(0.03);
  expect(give(r)).toBeGreaterThan(0.08);               // metres the hands travel with the ball afterwards
});
test.each(MOVE_IDS.ball)('%s is humanly possible', id => expectHuman(moves.get(id)));
```

- [ ] **Step 2: Run.** Expected: FAIL, unknown move `passShortL`.
- [ ] **Step 3: Implement.** Right-hand versions are mirror images. `diveOnBall` starts from CMU 127_24, frames 70–133. During catches, `reach` steers both hands to 9.5 cm either side of the ball's real arrival point.
- [ ] **Step 4: Run** `npm run assets && npm test`. Expected: PASS. **Commit** `feat: add passes, offloads and catches`

---

### Task 6: Kicks

**Files:**
- Create: `pipeline/moves/kicks.ts`, `src/core/kickPath.ts`
- Test: `tests/unit/moves-kick.test.ts`

**Interfaces:**
- Consumes: `buildMove`, `timing`, CMU 10_03 (fastest foot at frame 136), 10_06 (409) and 11_01 (405) as swing references
- Produces: `chip`, `punt`, `dropKick`, `placeKick` with marks `drop` and `contact`. `ballInKick(kind: KickKind, t: number, out: Float64Array): boolean`: ball centre in the kicker's own frame from the drop to contact, false while still in the hands. `launchPoint(kind: KickKind): Vec3`. `type KickKind = 'chip' | 'punt' | 'dropKick' | 'placeKick'`

- [ ] **Step 1: Write the failing tests**

```ts
test.each([['punt', timing.punt], ['chip', timing.punt], ['dropKick', timing.dropKick]] as const)('%s meets the ball on time', (id, t) => {
  const m = moves.get(id);
  expect(m.marks.contact).toBeCloseTo(t, 2);
  expect(m.seconds - m.marks.contact).toBeGreaterThanOrEqual(timing.followThrough - 0.01);
});
test.each(gridOf(MOVE_IDS.kicking, BUILDS))('%s: boot and ball meet for build %s', (id, b) => expect(bootToBall(id, b)).toBeLessThan(0.02));
test.each(MOVE_IDS.kicking)('%s swings hip, knee, then foot, at a kicker\'s speed', id => {
  const m = moves.get(id);
  expect(ordered(peakTimes(m, ['thighR', 'calfR', 'footR']))).toBe(true);
  expect(footSpeed(m, m.marks.contact)).toBeGreaterThan(id === 'chip' ? 9 : 15);
  expect(footSpeed(m, m.marks.contact)).toBeLessThan(24);
  expectHuman(m);
});
test('a dropped ball falls freely', () => expect(accelerationOf(ballPath('punt'))).toBeCloseTo(-9.81, 1));
test('a drop kick is struck just after the bounce', () => {
  const height = (t: number) => { const p = new Float64Array(3); ballInKick('dropKick', t, p); return p[1]; };
  expect(lowestTime(height)).toBeGreaterThan(timing.dropKick - 0.08);
  expect(lowestTime(height)).toBeLessThan(timing.dropKick);
});
```

- [ ] **Step 2: Run.** Expected: FAIL. **Step 3: Implement.** The last 0.1 s before contact steers the foot onto the ball by leg reach, for every build. `placeKick` has a four-step run-up and is first used in stage 2.
- [ ] **Step 4: Run** `npm run assets && npm test`. Expected: PASS. **Commit** `feat: add kicks`

---

### Task 7: Evasion

**Files:**
- Create: `pipeline/moves/evasion.ts`
- Test: `tests/unit/moves-evasion.test.ts`

**Interfaces:**
- Produces: the 8 evasion moves. Marks: `plant` on cuts, side-steps and spin, `push` on fends. All but fends are `full`. `travel` tells the simulation how far each carries a player sideways

- [ ] **Step 1: Write the failing tests**

```ts
test.each([['cutL', 'R'], ['cutR', 'L'], ['sidestepL', 'R'], ['sidestepR', 'L']])('%s pushes off the outside foot', (id, foot) => {
  const m = moves.get(id);
  expect(plantedFoot(m, m.marks.plant)).toBe(foot);
  expect(hipHeight(m, m.marks.plant)).toBeLessThan(hipHeight(m, 0) - 0.06);
});
test('a side-step moves a body\'s width, a cut changes direction', () => {
  expect(Math.abs(sideways(moves.get('sidestepL')))).toBeGreaterThan(1.0);
  expect(turnDeg(moves.get('cutL'))).toBeGreaterThan(35);
});
test('a spin goes all the way round and leaves at the old heading', () => expect(turnDeg(moves.get('spin'))).toBeCloseTo(360, -1));
test('a stumble nearly falls and recovers', () => {
  expect(lowestHip(moves.get('stumble'))).toBeLessThan(0.75 * STANDING_HIP);
  expect(hipHeight(moves.get('stumble'), moves.get('stumble').seconds)).toBeGreaterThan(0.95 * hipHeight(moves.get('stumble'), 0));
});
test.each(MOVE_IDS.evasion)('%s is humanly possible', id => expectHuman(moves.get(id)));
```

- [ ] **Step 2: Run.** Expected: FAIL. **Step 3: Implement.** Cuts come from CMU 127_15 (56° left) and its mirror image, side-steps from 127_13 and its mirror image. Spin, fends and stumble are key poses over the run.
- [ ] **Step 4: Run.** Expected: PASS. **Commit** `feat: add evasion moves`

---

### Task 8: Paired tackles

**Files:**
- Create: `src/core/hits.ts`, `src/anim/{bodyShape,pairs}.ts`, `pipeline/moves/tackles.ts`
- Modify: `src/anim/animator.ts`
- Test: `tests/unit/tackles.test.ts`

**Interfaces:**
- Consumes: `buildMove` for two bodies, `reach`, `timing.align`, `timing.fallAfter`
- Produces:
  - `type HitId` (the ten `hit…` ids). `interface Hit { id: HitId; side: 'front' | 'left' | 'right' | 'behind'; height: 'legs' | 'waist' | 'chest'; x: number; z: number; turn: number }`: where the tackler stands, in the carrier's frame. `HITS: Readonly<Record<HitId, Hit>>`
  - `chooseHit(bearing: number, closing: number, reachHeight: number, previous?: HitId): HitId`. `bearing` is where the tackler is as the carrier sees it, 0 ahead, positive right. `closing` is m/s. `reachHeight` is 0 (low) to 1 (high)
  - `animator.hit(carrier: number, tackler: number, id: HitId, at?: number): void`
  - `createShapes(pack: PlayerPack): BodyShapes`, `overlap(shapes, animator, a, b): number` and `handGap(shapes, animator, player, hand, other): number`, both in metres

Each hit holds two tracks through hit, drive and a complete animated fall. The fall part is the pose that physics aims for, and what plays when physics is not available.

- [ ] **Step 1: Write the failing tests**

```ts
test.each([[0, 6, 0.1, 'hitFrontLegs'], [0, 3, 0.5, 'hitFrontWaist'], [0.2, 2, 0.95, 'hitFrontChest'], [-1.5, 6, 0.1, 'hitLeftLegs'],
  [1.5, 4, 0.6, 'hitRightWaist'], [Math.PI, 5, 0.1, 'hitBehindLegs'], [-3.1, 3, 0.9, 'hitBehindChest'], [1.5, 4, 1, 'hitRightWaist']] as const)(
  'from %s rad at %s m/s, height %s: %s', (bearing, closing, height, id) => expect(chooseHit(bearing, closing, height)).toBe(id));
test('a tackler exactly between two sides does not make the choice flicker', () => {
  let id = chooseHit(Math.PI / 4, 4, 0.5);
  for (const d of [0.03, -0.03, 0.05, -0.05]) expect(id = chooseHit(Math.PI / 4 + d, 4, 0.5, id)).toBe(id);
});
describe.each(Object.keys(HITS) as HitId[])('%s', id => {
  test.each(gridOf(BUILD_INDEXES, BUILD_INDEXES, [2, 6, 9]))('carrier %i, tackler %i, %s m/s: hands hold, bodies do not merge', (c, t, speed) => {
    const r = tackling(id, c, t, speed);
    expect(r.worstHandGap).toBeLessThan(0.05);   // from 0.15 s until the fall starts
    expect(r.worstOverlap).toBeLessThan(0.04);
    expect(r.largestJump).toBeLessThan(JUMP_LIMIT);
    expect(r.lowestFoot).toBeGreaterThan(-0.01); expect(r.highestStandingFoot).toBeLessThan(0.03);
  });
  test('the carrier is slowed, not stopped dead', () => expect(tackling(id, 3, 3, 7).speedAfterHit).toBeGreaterThan(1.5));
});
```

- [ ] **Step 2: Run.** Expected: FAIL, no module `src/core/hits`.
- [ ] **Step 3: Implement the shapes:** 13 capsules per build (head, chest, pelvis, two per arm and leg, feet), radii measured from the mesh. **Then the aligner:** over 0.15 s it moves the tackler to the hit's place, scaled by both builds, then sets hands and shoulder on the opponent's surface with `reach`. It eases bodies apart along the deepest overlap.
- [ ] **Step 4: Build the ten hits**, `tackleMiss` and `heldUp`. Left and right are mirror images. The head goes behind or beside the carrier, never across the front.
- [ ] **Step 5: Run** `npm run assets && npm test`. Expected: PASS. **Commit** `feat: add paired tackles`

---

### Task 9: Physics falls and getting up

**Files:**
- Create: `src/anim/falls.ts`
- Modify: `src/anim/animator.ts`, `src/config/anim.ts`, `package.json`, `scripts/build.mjs`
- Test: `tests/unit/falls.test.ts`

**Interfaces:**
- Consumes: `BodyShapes`, the fall part of each hit
- Produces:
  - `loadFalls(pack: PlayerPack): Promise<Falls>`. `animator.setFalls(falls: Falls | null): void`
  - `animator.fall(agent, vx, vz, toX, toZ): boolean`. The target is where the simulation says the player ends up. False means the animated fall is playing instead
  - `animator.resting(agent): boolean`, `animator.getUp(agent): MoveId` (chooses front, back, left or right from how the body lies)
  - `anim.fallStiffness: 0.6` (0 limp, 1 rigid), `anim.fallLimit: 2.0` seconds

- [ ] **Step 1: Write the failing tests**

```ts
test.each(gridOf(HIT_IDS, [2, 6, 9]))('%s at %s m/s settles like a body, not a doll', (id, speed) => {
  const f = falling(id, speed);
  expect(f.settledAfter).toBeLessThan(1.2);
  expect(f.fastestPart).toBeLessThan(speed + 6);
  expect(f.deepestBone).toBeGreaterThan(-0.03);
  expect(f.overlapAtRest).toBeLessThan(0.04);
  expect(f.worstJointExcess).toBeLessThan(12);    // degrees past a real joint's limit
  expect(f.restToTarget).toBeLessThan(0.5);
  expect(f.largestJump).toBeLessThan(JUMP_LIMIT); // into the fall, at rest and into the get-up
});
test('a braced fall differs from a limp one', () => expect(poseGap(falling('hitFrontWaist', 5, { fallStiffness: 0 }), falling('hitFrontWaist', 5, { fallStiffness: 1 }))).toBeGreaterThan(0.15));
test('the seventh fall is animated instead', () => {
  const started = startFalls(7); expect(started.filter(Boolean)).toHaveLength(6);
  expect(standingAgainWithin(6)).toBeLessThan(3);
});
test.each(['explodes', 'never settles', 'loses its numbers'])('a fall that %s ends in the animated one', how => {
  const f = sabotage(how); expect(f.largestJump).toBeLessThan(JUMP_LIMIT * 2); expect(f.standingAfter).toBeLessThan(3);
});
test('without physics everything still works', () => expect(fallingWithout('hitLeftLegs', 6).standingAfter).toBeLessThan(3));
test('shirt and shorts react to a tackle and stay outside the body', () => {
  expect(kitGap(falling('hitFrontWaist', 5), standing())).toBeGreaterThan(8);  // degrees, average over the 8 kit bones
  expect(deepestKitInLeg(falling('hitFrontWaist', 5))).toBeLessThan(0.01);
});
test('14 players with 6 falls fit the budget', () => expect(frameCost({ players: 14, falls: 6 })).toBeLessThan(2.5)); // ms on the build machine
```

- [ ] **Step 2: Run.** Expected: FAIL, no module `falls`.
- [ ] **Step 3: Implement.** One Rapier world at fixed 1/60 s, interpolated to the frame. Each fall uses 13 capsules with ball joints. A spring torque on each joint pulls towards the animated fall, scaled by `fallStiffness`. Teammates and opponents still standing are moving, unpushable capsules. A fall ends when all parts are under 0.15 m/s for 0.15 s, or at `fallLimit`. It is abandoned when any part passes 15 m/s, sinks 0.3 m or is not a number. A trial with 11 capsules a body cost 0.5 ms for six bodies on the build machine.
- [ ] **Step 4: Load it late.** Import Rapier as a separate file after the first screen shows (4.1 MB), so the cold start does not grow. Until it is ready, falls are animated.
- [ ] **Step 5: Run** `npm test && npm run build`. Expected: PASS, and `dist/main.js` grows by less than 100 KB. **Commit** `feat: add physics falls and get-ups`

---

### Task 10: Breakdown and set pieces

**Files:**
- Create: `src/core/holds.ts`, `pipeline/moves/holds.ts`
- Test: `tests/unit/moves-holds.test.ts`

**Interfaces:**
- Consumes: `buildMove`, `overlap`, `handGap`
- Produces: `presentBall clearOut bindDrive stealAttempt digPass scrumBind scrumDrive lineoutThrow lineoutJump tapAndGo`. Marks: `bind` (hands on), `release` on `digPass` and `lineoutThrow`, `catch` on `lineoutJump`, `tap` on `tapAndGo`. `HOLDS: { ruck: Slot[]; scrum: Slot[]; lineout: Slot[] }` with `Slot = { role: string; x: number; z: number; turn: number; on?: number }`. `on` is the slot whose body the hands bind to. `animator.bind(agent, move: MoveId, partner: number, at?: number): void`

- [ ] **Step 1: Write the failing tests**

```ts
test.each(['ruck', 'scrum', 'lineout'] as const)('%s: bound hands rest on a real body and nobody merges', kind => {
  const s = formed(kind);
  for (const p of s.bound) expect(handGap(shapes, s.animator, p.agent, 0, p.on)).toBeLessThan(0.05);
  for (const [a, b] of s.pairs) expect(overlap(shapes, s.animator, a, b)).toBeLessThan(0.04);
});
test('a ruck is low, with shoulders no lower than hips', () => {
  const s = formed('ruck');
  for (const p of s.bound) { expect(hipHeightOf(s, p.agent)).toBeLessThan(0.8 * STANDING_HIP); expect(shoulderOverHip(s, p.agent)).toBeGreaterThan(-0.05); }
});
test('the drive is made of short steps', () => { const g = steps(driving('scrumDrive', 0.5)); expect(g.longest).toBeLessThan(0.45); expect(g.slip).toBeLessThan(0.02); });
test('the tackled player lays the ball back within reach', () => expect(ballBehindBody(moves.get('presentBall'))).toBeGreaterThan(0.45));
test('the scrum-half\'s pass leaves the fingertips', () => expect(fingertipsToBall(moves.get('digPass'), moves.get('digPass').marks.release)).toBeLessThan(0.03));
```

- [ ] **Step 2: Run.** Expected: FAIL. **Step 3: Implement.** `presentBall` plays from wherever a fall left the body. The Sevens scrum is three against three, the lineout is thrower, jumper and lifter-supporter.
- [ ] **Step 4: Run.** Expected: PASS. **Commit** `feat: add breakdown and set-piece moves`

---

### Task 11: Scoring and mood

**Files:**
- Create: `pipeline/moves/mood.ts`
- Test: `tests/unit/moves-mood.test.ts`

**Interfaces:**
- Produces: `diveScore touchDown celebrate1–3 dejected1–2 kickerRoutine idleHands`. Marks: `ground` on `diveScore` and `touchDown`. The catalogue is now complete, `assets/moves.bin` is under 3 MB

- [ ] **Step 1: Write the failing tests**

```ts
test.each(['diveScore', 'touchDown'])('%s presses the ball onto the turf with a hand on it', id => {
  const m = moves.get(id); expect(ballHeight(m, m.marks.ground)).toBeCloseTo(BALL.width / 2, 1); expect(handsToBallIn(m, m.marks.ground)).toBeLessThan(0.03);
});
test('moods read from the outline alone', () => {
  expect(highestHand(moves.get('celebrate1'))).toBeGreaterThan(1.9);
  expect(headPitchDeg(moves.get('dejected1'), 1)).toBeGreaterThan(20);
});
test('every move in the catalogue exists and is humanly possible', () => { for (const id of ALL_MOVES) expectHuman(moves.get(id)); });
test('the file stays small', () => expect(statSync('assets/moves.bin').size).toBeLessThan(3_000_000));
```

- [ ] **Step 2: Run.** Expected: FAIL. **Step 3: Implement.** The dive starts from CMU 128_11, frames 60–124.
- [ ] **Step 4: Run.** Expected: PASS. **Commit** `feat: add scoring and mood moves`

---

### Task 12: Viewer, review and clips

**Files:**
- Create: `src/dev/moves.ts`, `tests/browser/moves.cjs`
- Modify: `src/main.ts`, `tests/browser/clip.cjs`, `README.md`, `CREDITS.md`, `scripts/build.mjs`

**Interfaces:**
- Produces: `?scene=moves&move=<id>&view=side|front|match&speed=0.25`, with previous and next keys. Pairs and groups appear together, with the ball. `clip.cjs --set movement` writes the four review clips

- [ ] **Step 1: Write `moves.cjs`.** It opens all 71 moves, fails on any page error or missing move, and saves a five-frame strip of each. Run it. Expected: FAIL, unknown scene.
- [ ] **Step 2: Implement the viewer.** Run again. Expected: PASS, 71 strips.
- [ ] **Step 3: Look at every strip,** then at quarter speed. Look for: arms that start and stop together, held breath stillness, weight that never shifts, feet that land flat and dead, heads that ignore the ball, kit cutting into legs, elbows inside the chest. Fix and repeat until none is left.
- [ ] **Step 4: Record four clips:** acceleration to sprint with a cut (side view), passing and kicking, the ten tackles with falls, and falls into get-ups at quarter speed.
- [ ] **Step 5: Credits.** Add 100STYLE (CC BY 4.0, Ian Mason, Sebastian Starke, Taku Komura, https://doi.org/10.1145/3522618, "cut into loops and retargeted") and Rapier's Apache 2.0 text to `CREDITS.md` and `dist/credits.txt`.
- [ ] **Step 6: Full check.** `npm run typecheck && npm test && npm run build`, then all browser checks. Expected: all pass, and the stage 0 bench is no slower.
- [ ] **Step 7: Commit, push, send the owner the clips** and ask what looks wrong. Plan 1B can go ahead meanwhile. Plan 1C waits for the answer, because the spec counts movement that looks wrong to the owner as failed.
