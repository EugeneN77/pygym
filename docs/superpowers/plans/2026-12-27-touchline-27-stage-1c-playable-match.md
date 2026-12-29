# Touchline Rugby 27 · Stage 1C Playable Match Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An installable Sevens game, South Africa v New Zealand: start screen, full match by touch, pause, full-time result, with the picture, movement and sound the spec asks for.

**Architecture:** A session steps the simulation at a fixed 1/60 s and draws between steps. A director turns simulation events into moves on the animator, so the picture always follows the rules and never the other way round. Camera, display, touch, sound and crowd each read the match state and own nothing in it.

**Tech Stack:** As before, plus `flag-icons` 7.10.0 (MIT) for two flags. Web Audio for sound.

**Spec:** `docs/superpowers/specs/2026-12-27-touchline-rugby-27-design.md`, sections 3, 5, 6, 7.3, 7.6, 8 and 10. Plans 1A and 1B come first.

**Before starting:** the owner's verdict on the 1A clips is in and acted on. If phone results from stage 0 have arrived, record them in the spec's section 8 first and lower budgets in the spec's order. If they haven't, build to the current budgets and have Task 11's phone test settle them.

## Global Constraints

- The game lives in `touchline27/`. All paths are relative to it. Run all commands from it.
- WebGL 2 only. Offline, **no Android permissions**. App ID `game.touchline.rugby27`, minimum API 26, target 36, landscape. This build is version 0.2.0, code 2, signed with the stage 0 key.
- Budgets: ≤ 120 draw calls and ≤ 600,000 triangles with shadows, ≤ 200 MB textures, ≤ 5 ms per frame for simulation, animation and physics, ≤ 6 physics falls, < 20 MB memory growth over a 14-minute match, APK ≤ 80 MB, cold start ≤ 8 s.
- 60 fps typical and slowest 1% no worse than 50 fps, High on the S24 Ultra.
- The simulation is only ever changed through `Match.step(input)`. Weather, quality and frame rate never change a result.
- The user's team attacks up the screen in both halves. No referee is shown.
- Settings are stored under `tl27`. Names on the pitch are fictional. The repository is public: no owner details, no keys.
- Runtime frame loops allocate nothing. Tunable values live in `src/config/`.
- Functions used in a test but not listed under **Produces** are test helpers.

## Review Focus

1. **A call, the lock button or the app switcher interrupts play,** even mid-kick or mid-conversion. The match pauses at once, sound stops, and it resumes on the same step with nothing lost. *(Task 6)*
2. **Real thumbs:** a finger slides off the stick, a third finger lands, the system cancels a touch. No stuck stick, no lost button. *(Task 4)*
3. **The graphics reset mid-match.** The picture is rebuilt and the same match goes on. *(Task 1)*
4. **A slow or hot phone.** Below 10 pictures a second the game slows down. It never skips play or spirals. *(Task 1)*
5. **Stored settings are damaged, from another version, or cannot be written.** The game starts with defaults. *(Task 6)*

## File Structure

| Path | Responsibility |
| --- | --- |
| `src/game/{session,director,commands}.ts` | Fixed steps, events to moves, mapping tables |
| `src/render/{matchCamera,markers,wear}.ts` | Broadcast camera, rings and guides, dirt and sweat |
| `src/world/{pitch,crowd}.ts` | Extended: worn turf, crowd reactions |
| `src/ui/{app,start,pause,fullTime,hud,input,theme}.ts` | Screens, match display, touch and keyboard |
| `src/audio/{sounds,mixer}.ts`, `src/haptics.ts` | Generated sounds, mixing, vibration |
| `src/save/store.ts` | Settings |
| `pipeline/variety.ts` | Head shapes, hair, beards, headgear |
| `src/bench/` | Kept as **Phone test** under Settings, with a match added |
| `scripts/judge.ts`, `tests/browser/{game,touch,match}.cjs` | Whole-match movement checks, browser play-through, budgets |

---

### Task 1: Session

**Files:**
- Create: `src/game/session.ts`
- Modify: `src/render/matchView.ts`
- Test: `tests/unit/session.test.ts`

**Interfaces:**
- Consumes: `createMatch`, `STEP`, `Match`, `Input`
- Produces: `createSession(o: { setup: MatchSetup; input: () => Input; picture: Picture }): Session`. `interface Picture { frame(match: Match, before: Snapshot, blend: number, dt: number, events: readonly SimEvent[]): void; dispose(): void }`. `interface Snapshot { x: Float64Array; z: Float64Array; facing: Float64Array; ball: Float64Array }`. `interface Session { readonly match: Match; readonly paused: boolean; frame(dt: number): void; pause(): void; resume(): void; replacePicture(p: Picture): void }`

- [ ] **Step 1: Write the failing tests**

```ts
test.each([30, 60, 90, 120])('at %i Hz ten seconds are 600 steps', hz => expect(Math.abs(stepsAfter(10, hz) - 600)).toBeLessThanOrEqual(1));
test('the same inputs give the same match at any frame rate', () => expect(digestAt(120, SCRIPT)).toBe(digestAt(24, SCRIPT)));
test('movement is even at 120 Hz', () => expect(unevenness(shownPositions(120))).toBeLessThan(0.05));
test('at most six steps a picture: a slow phone slows the game', () => { const s = session(); s.frame(0.9); expect(steps(s)).toBe(6); s.frame(1 / 60); expect(steps(s)).toBe(7); });
test('no step runs while paused, and none is made up for afterwards', () => { const s = session(); s.pause(); s.frame(5); s.resume(); s.frame(1 / 60); expect(steps(s)).toBe(1); });
test('a new picture carries on with the same match', () => { const s = session(); run(s, 3); const d = digest(s.match.state); s.replacePicture(blank()); expect(digest(s.match.state)).toBe(d); run(s, 1); });
```

- [ ] **Step 2: Run** `npx vitest run tests/unit/session.test.ts`. Expected: FAIL, no module. **Step 3: Implement.** Events from every step in a frame are collected before drawing. `SCRIPT` ties inputs to step numbers.
- [ ] **Step 4: Run.** Expected: PASS. **Commit** `feat: fixed-step match session`

---

### Task 2: Director: rules to movement

**Files:**
- Create: `src/game/{director,commands}.ts`, `scripts/judge.ts`
- Test: `tests/unit/director.test.ts`

**Interfaces:**
- Consumes: `Animator.play/hit/fall/getUp/bind/carry/look/reach/ball`, `ballInKick`, `overlap`, `handGap`, `SimEvent`
- Produces: `createDirector(animator: Animator): Director` with `agents: AgentState[]`, `ball: Float64Array` (place and rotation shown), `update(match, before, blend, dt, events): void`. `judge(seed: number, setup?: Partial<MatchSetup>): Verdict`, and `npm run judge -- --matches 24` (all cores, exit code 1 on a miss)

| Event or state | Picture |
| --- | --- |
| `windUp`, `launch` | Kick move, started so that `contact` falls on `launchIn`. Ball follows `ballInKick`, then the simulation |
| `pass`, `dig`, `catch` | Pass so that `release` falls on `releaseIn`. Receiver looks early, hands go to the arrival point |
| `hit` | `animator.hit`, then `fall` after `timing.fallAfter`, then `getUp` once the simulation frees the player. `hit` returns false when the carrier is already on the way down (0.35 s after the first hit): that tackler plays nothing and joins the ruck instead |
| `pass` by somebody being tackled | `play('offloadL')` or `('offloadR')` over the fall, on the side of the receiver. It takes the spare hand off the ball itself, so no `setHold`. `carry('none')` at `release` |
| Binding (ruck, steal, scrum, lineout) | `animator.bind(i, slot.move, on, 0, slot.also, slot.grips)`: always pass `also` and `grips` from `HOLDS`, or hands take whatever is closest. `scrumBind` holds until `scrumDrive` is called |
| `dig` | `play('digPass', { mirror })`, where `mirror` is told from the side of the receiver, not left to the stride |
| `miss`, `evade`, `gather`, `setPiece` | The move of the same name, side taken from the event |
| `intercept` | The reach starts at the attempt, so that the hand is there after `in`. A `turnover` tells that it worked; without one the player has reached into the air |
| `join`, `bind` | `HOLDS[hold][slot]` gives the move, `on` and `also` the players to hold. −1 is nobody yet: that hand stays where the move has it, and with neither the player takes the pose without binding. `bind` changes the partners of somebody who is there already. The hold ends when the player's `mode` is no longer `bound` |
| `hit` on somebody whose pass is winding up | The ball still leaves. Go on with the offload over the fall |
| `getUp` | Starts the get-up, which ends when the simulation frees the player |
| Lineout catch | Not announced as an event: time it from `setPiece` and the phase time |
| Phase `fullTime` | The match keeps stepping: people run out and the ball lands |
| `try`, `conversion`, `whistle` | Dive or touch down, celebrations for scorers near by, dejection for the others, kicker's routine |
| Carrying | One arm in space. Both hands with a defender within 5 m or a pass lined up |
| Closing on a carrier within 3 m | `crouch` rises to 1 |
| Everyone else | Looks at the ball, the pass target or the nearest threat. Faces play and shuffles or backpedals when moving under 2.5 m/s in defence |
| `tired` | Breathing and posture, from the simulation |

- [ ] **Step 1: Write the failing tests**

```ts
describe.each([[1, 'medium'], [2, 'expert']] as const)('a whole one-minute match, seed %i, %s', (seed, difficulty) => {
  const v = judge(seed, { minutes: 1, difficulty });
  test('feet stay planted', () => expect(v.footSlip).toBeLessThan(0.02));
  test('no joint jumps', () => expect(v.largestJump).toBeLessThan(JUMP_LIMIT));
  test('a carried ball stays in the hand', () => expect(v.ballToHand).toBeLessThan(0.03));
  test('boot meets ball as it is launched', () => expect(v.bootToBall).toBeLessThan(0.02));
  test('the tackler holds on', () => expect(v.tacklerHands).toBeLessThan(0.05));
  test('bodies don\'t merge', () => expect(v.overlap).toBeLessThan(0.04));
  test('the ball never jumps between hand, boot and flight', () => expect(v.ballJump).toBeLessThan(0.12));
  test('players are drawn where the rules say they are', () => expect(v.offPlace).toBeLessThan(0.5));
  test('every event had its move', () => expect(v.unhandled).toEqual([]));
});
test('two hands on the ball only when someone is close', () => { expect(carryWith({ defenderAt: 12 })).toMatch(/left|right/); expect(carryWith({ defenderAt: 4 })).toBe('both'); });
test('the ball is carried in the arm away from the tackler', () => expect(carryWith({ defenderAt: 12, side: 'L' })).toBe('right'));
test('three frames of stall lose no event', () => expect(movesPlayed({ stalls: true })).toEqual(movesPlayed({ stalls: false })));
```

- [ ] **Step 2: Run.** Expected: FAIL, no module `director`. **Step 3: Implement.** One table maps events to moves. Where hand and simulation disagree at a release or catch, the difference fades over 0.15 s. A move that must be cut short is replaced, never waited for.
- [ ] **Step 4: Run** `npm test`, then `npm run judge -- --matches 24` across all difficulties. Expected: PASS. **Commit** `feat: drive the players from the match`

---

### Task 3: Match camera

**Files:**
- Create: `src/render/matchCamera.ts`, `src/config/camera.ts`
- Modify: `src/render/matchView.ts`
- Test: `tests/unit/camera.test.ts`

**Interfaces:**
- Consumes: `StadiumPlan`, `MatchState`, `SimEvent`
- Produces: `createMatchCamera(plan: StadiumPlan): { eye: Vector3; target: Vector3; fov: number; focus: Vector3; update(state: MatchState, events: readonly SimEvent[], dt: number): void; cut(): void }`, `matchView.follow(camera): void`. `aim(shot, x, z)` stays for the five fixed shots

| Mode | Behaviour |
| --- | --- |
| Open play | From `behindCarrier`: 5.2 m up, 11.5 m behind. Trails like a cable camera, 0.45 s behind the play |
| High ball, wide gap | Pulls back and up to at most 13 m high and 24 m behind, so ball, landing ring and chasers are in the picture |
| Kick-off, conversion | Over the kicker's kicking shoulder, posts in view |
| Try | Low angle, 1.1 m up, for 2.5 s |
| Heavy hit | A kick of at most 0.12 m, gone in 0.4 s |
| Always | Sway under 0.15 m, slower than 0.3 Hz |

- [ ] **Step 1: Write the failing tests**

```ts
test('always looks up the pitch', () => { for (const f of cameraOver(fullMatch(1))) if (f.mode !== 'try') expect(f.target.z).toBeLessThan(f.eye.z); });
test('the carrier stays in the middle of the picture', () => expect(shareInside(cameraOver(fullMatch(1)), 'carrier', 0.7)).toBeGreaterThan(0.97));
test('a high ball never leaves the picture', () => expect(shareInside(cameraOver(highBalls()), 'ball', 0.95)).toBeGreaterThan(0.99));
test('eight of the fourteen players are in view in open play, on average', () => expect(averageVisible(cameraOver(fullMatch(1)))).toBeGreaterThan(8));
test.each([-30, 0, 30])('a conversion from x = %i shows ball and both posts', x => expect(inPicture(conversionCamera(x), ['ball', 'postL', 'postR'])).toBe(true));
test('never jerks, dips under 0.8 m or enters a stand', () => { const c = cameraOver(fullMatch(2)); expect(c.fastest).toBeLessThan(18); expect(c.sharpest).toBeLessThan(60); expect(c.lowest).toBeGreaterThan(0.8); expect(c.insideStand).toBe(0); }); // m/s, m/s²
```

- [ ] **Step 2: Run.** Expected: FAIL. **Step 3: Implement** with critically damped springs. A change of mode is a move, except `cut()` after a restart. **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Record 20 s of open play** and watch it. The spec wants a broadcast, so fix anything that feels like a game camera. **Commit** `feat: broadcast match camera`

---

### Task 4: Touch and keyboard

**Files:**
- Create: `src/ui/{input,theme}.ts`, `tests/browser/touch.cjs`
- Modify: `index.html`
- Test: `tests/unit/input.test.ts`

**Interfaces:**
- Consumes: `Buttons`, `ButtonId`, `Input`
- Produces: `stickFrom(dx: number, dy: number, radius: number): { x: number; y: number }`, `createInput(root: HTMLElement): { read(): Input; show(buttons: Buttons): void; reset(): void; dispose(): void }`

Labels: Kick off, Pass left, Pass right, Kick, Offload left, Offload right, Tackle, Intercept, Catch, Secure, Steal, Convert. Buttons are at least 72 px across with 14 px between, inside the safe area. The stick appears under the thumb anywhere in the left 45% of the screen.

- [ ] **Step 1: Write the failing tests**

```ts
test('the middle 12% does nothing, then speed follows the thumb', () => {
  expect(stickFrom(5, 0, 50)).toEqual({ x: 0, y: 0 });
  expect(stickFrom(50, 0, 50).x).toBeCloseTo(1, 5); expect(stickFrom(28, 0, 50).x).toBeCloseTo(0.5, 2); expect(stickFrom(0, -50, 50).y).toBeCloseTo(1, 5);
  expect(Math.hypot(...Object.values(stickFrom(200, 200, 50)))).toBeCloseTo(1, 5);
});
test('keys match the spec', () => expect(keysHeld(['KeyW', 'KeyA', 'Space', 'KeyQ', 'KeyE', 'KeyF'])).toMatchObject({ x: -Math.SQRT1_2, y: Math.SQRT1_2, main: true, left: true, right: true, read: true }));
```

`touch.cjs` uses real multi-touch and asserts that: stick and button work together; a finger sliding off the stick's circle keeps steering and lifting it centres the stick; `touchcancel` and a hidden page release everything; a third finger changes nothing; a button that swaps while held is not pressed again; every button is inside the safe area at 2340×1080 and 1600×720; a press reaches `Input` within one frame.

- [ ] **Step 2: Run both.** Expected: FAIL. **Step 3: Read the `frontend-design` skill, then implement** with pointer events and one capture per finger. **Step 4: Run both.** Expected: PASS. **Commit** `feat: touch and keyboard controls`

---

### Task 5: Match display

**Files:**
- Create: `src/ui/hud.ts`, `src/render/markers.ts`
- Modify: `package.json`, `scripts/build.mjs`
- Test: `tests/browser/game.cjs`, `tests/unit/hud.test.ts`

**Interfaces:**
- Produces: `createHud(root: HTMLElement): { update(match: Match, camera: Camera): void; dispose(): void }`, `createMarkers(scene: Scene): { update(match: Match): void; dispose(): void }`, `statusLine(state: MatchState): string`, `promptFor(state: MatchState): string`

- [ ] **Step 1: Write the failing tests**

```ts
test.each([
  [{ half: 2, phase: 'open', phaseCount: 3, attacking: 0, ball: { z: -32 } }, '2nd half · Phase 3 · 18 m'], [{ half: 1, phase: 'open', phaseCount: 1, attacking: 1, ball: { z: 10 } }, '1st half · Phase 1 · 40 m'],
  [{ half: 1, phase: 'lineout' }, '1st half · Lineout'], [{ half: 2, phase: 'open', lastPlay: true }, 'Last play'], [{ phase: 'halfTime' }, 'Half-time']])('status %#', (state, text) => expect(statusLine(stateWith(state))).toBe(text));
test.each([['kickOff', 'Aim, then tap Kick off. Pull back for a short one'], ['kickInAir', 'Get under it, then tap Catch'], ['held', 'Offload before you go down'], ['ruckOurs', 'Tap Secure'], ['ruckTheirs', 'Tap Steal'], ['conversion', 'Tap Convert in the green']])('prompt for %s', (s, text) => expect(promptFor(situation(s))).toBe(text));
test('nothing is written to the page when nothing changed', () => expect(pageWrites(60, still())).toBe(0));
```

`game.cjs` starts a match from the menu and asserts for each phase that the scoreboard shows both flags, codes, score and `m:ss`. It checks a lime ring under the controlled player, an orange ring under the opposing carrier, and a nameplate such as `11 KHOZA` on the right player. Kick guide, landing ring, power bar and conversion meter appear only when the state has them. The green part of the meter is as wide as `2.72 / spread`. Nothing overlaps the buttons.

- [ ] **Step 2: Run both.** Expected: FAIL. **Step 3: Implement.** Text is page elements moved by transform. Rings, guide and landing ring lie on the turf in one draw call, visible through players only at 25%. **Step 4: Run.** Expected: PASS. **Commit** `feat: match display`

---

### Task 6: Screens, settings and interruptions

**Files:**
- Create: `src/ui/{app,start,pause,fullTime}.ts`, `src/save/store.ts`
- Modify: `src/main.ts`, `src/bench/app.ts`, `index.html`
- Test: `tests/unit/store.test.ts`, `tests/browser/game.cjs`

**Interfaces:**
- Produces: `interface Settings { nation: Nation; minutes: 1 | 2 | 3 | 5 | 14; difficulty: Difficulty; userKicks: boolean; weather: Weather; quality: 'performance' | 'balanced' | 'high'; sound: boolean; vibration: boolean }`, `loadSettings(gpu: string): Settings`, `saveSettings(s: Settings): boolean`, `startGame(canvas, query): Promise<void>`. `window.__tl27.back()` keeps its meaning: true if handled, false to close the app

- [ ] **Step 1: Write the failing tests**

```ts
test('first start: South Africa, 2 minutes, Medium, you kick off, floodlit, sound and vibration on', () => expect(loadSettings('Mali-G57')).toEqual({ nation: 'RSA', minutes: 2, difficulty: 'medium', userKicks: true, weather: 'floodlit', quality: 'balanced', sound: true, vibration: true }));
test.each([['Adreno (TM) 750', 'high'], ['Adreno (TM) 830', 'high'], ['Adreno (TM) 619', 'balanced'], ['', 'balanced']])('%s starts on %s', (gpu, quality) => expect(loadSettings(gpu).quality).toBe(quality));
test.each(['', '{', 'null', '[]', '{"minutes":7}', '{"minutes":"2","difficulty":"god"}'])('stored %j is repaired, not trusted', raw => { store(raw); expect(isValid(loadSettings(''))).toBe(true); });
test('a good value survives a bad neighbour', () => { store('{"nation":"NZL","minutes":7}'); expect(loadSettings('')).toMatchObject({ nation: 'NZL', minutes: 2 }); });
test('storage that refuses to write does not stop the game', () => expect(withFullStorage(() => saveSettings(DEFAULTS))).toBe(false));
```

`game.cjs` adds: choices survive a reload; the match starts with exactly those choices; Esc, the pause icon and `__tl27.back()` pause; Back again resumes; hiding the page pauses on the spot, and showing it waits for **Resume** with the same `digest`; hiding it during a conversion keeps its remaining seconds; Restart and Exit work; full time shows score, tries, conversions, passes, offloads, tackles, kicks and interceptions for both teams, with **Play again** and **Home**; a lost graphics context shows "The graphics were reset. Tap to continue." and continues the same match.

- [ ] **Step 2: Run both.** Expected: FAIL. **Step 3: Read the `frontend-design` skill, then implement.** The start screen shows the choices on one page over the live stadium, with **Play**, **Settings** (quality, sound, vibration, **Phone test**) and **Credits**. The phone test keeps working and keeps its stored results.
- [ ] **Step 4: Run.** Expected: PASS, with `bench.cjs` and `faults.cjs`. **Commit** `feat: start screen, settings, pause and full time`

---

### Task 7: Sound and vibration

**Files:**
- Create: `src/audio/{sounds,mixer}.ts`, `src/haptics.ts`, `tests/browser/sound.cjs`
- Modify: `android/app/src/main/java/game/touchline/rugby27/MainActivity.java`, `android/check-apk.sh`

**Interfaces:**
- Produces: `renderSounds(rate: number): Promise<Record<SoundId, AudioBuffer>>`, `type SoundId = 'whistleShort' | 'whistleLong' | 'boot' | 'thud1' | 'thud2' | 'thud3' | 'catch' | 'bed' | 'swell' | 'roar' | 'groan'`, `createMixer(sounds): { hear(match, events, camera): void; setOn(on: boolean): void; stop(): void; resume(): void }`, `feel(kind: 'tackle' | 'kick'): void`

**Vibration needs the owner's yes.** The web call only works in an Android app that asks for the vibration permission, so by the spec's wording it would be dropped. Android's own touch feedback (`View.performHapticFeedback`) gives a light tap without any permission. This plan uses that. If the owner prefers none, skip `haptics.ts` and its setting.

- [ ] **Step 1: Write `sound.cjs`.** It asserts that: no sound clips above −1 dBFS; the whistle's strongest tone is 2.5–4 kHz; `boot` and thuds last under 0.4 s with most energy under 400 Hz; `bed` loops with no step at the seam; the crowd's level rises at least 6 dB within 1.5 s of a try and falls back within 8 s; each `launch`, `hit`, `whistle` starts its sound within 30 ms; two teams' tries differ (`roar`, `groan`); sound off, pause and a hidden page are silent. Run it. Expected: FAIL.
- [ ] **Step 2: Implement.** Everything is generated in code when the menu opens. At most 12 sounds at once. Audio starts on the first tap, as browsers require.
- [ ] **Step 3: Haptics.** The Android side accepts only `tackle` and `kick`, rate-limited to one per 80 ms. `check-apk.sh` still finds no `uses-permission`.
- [ ] **Step 4: Run.** Expected: PASS. **Commit** `feat: stadium sound and touch feedback`

---

### Task 8: Overcast weather, dirt and worn turf

**Files:**
- Create: `src/render/wear.ts`
- Modify: `src/config/{light,match}.ts`, `src/render/{playerMaterial,players,weather}.ts`, `src/world/pitch.ts`
- Test: `tests/unit/wear.test.ts`, `tests/browser/shots.cjs`

**Interfaces:**
- Produces: `Weather` gains `'overcast'`. `createWear(count): { update(match, animator, dt): void; readonly amounts: Float32Array }` with front, back, knees and sweat per player, 0–1. `players.setWear(amounts)`. `pitch.scuff(x: number, z: number, amount: number): void`

- [ ] **Step 1: Write the failing tests**

```ts
test('dirt lands where the body touched the ground', () => { expect(wearAfterFall('front')).toMatchObject({ front: expect.closeTo(0.12, 1), back: 0 }); });
test('dirt and sweat only ever build up, and stay under 1', () => expect(isRising(wearOver(fullMatch(3)))).toBe(true));
test('rain muddies twice as fast', () => expect(wearAfterFall('front', 'rain').front / wearAfterFall('front', 'clear').front).toBeCloseTo(2, 0));
test('a ruck marks the turf for the rest of the match', () => expect(scuffAt(afterRuck(), 'later')).toBe(scuffAt(afterRuck(), 'now')));
```

`shots.cjs` now takes all five shots in four weathers. It checks that overcast has no hard shadow edge (the brightest and darkest turf within 2 m of a player differ by less than 35%) and more saturated turf than floodlit.

- [ ] **Step 2: Run.** Expected: FAIL. **Step 3: Implement.** Overcast: soft key from high up, strong ambient, grey sky, no haze beams. Dirt uses body-space noise in the player shader, brown on wet and green on dry turf. Turf wear is one 8-bit texture of the pitch at 0.25 m per texel, updated in place.
- [ ] **Step 4: Run and look** at all twenty pictures. **Commit** `feat: overcast weather, dirt and worn turf`

---

### Task 9: Faces, hair and headgear

**Files:**
- Create: `pipeline/variety.ts`
- Modify: `pipeline/{players,textures}.ts`, `src/anim/playerPack.ts`, `src/render/{players,playerMaterial}.ts`, `src/sim/squads.ts`
- Test: `tests/unit/variety.test.ts`, `tests/browser/kits.cjs`

**Interfaces:**
- Produces: `PlayerLook` gains `head: number` (0–7), `hair: number` (0–9), `beard: 0 | 1 | 2 | 3`, `cap: boolean`, `strap: number` (bits: wrist, thigh, knee, fingers), `boots: number`, `socks: 0 | 1 | 2`. `looksOf(seed: number, nation: Nation, squad: SquadPlayer[]): PlayerLook[]`

- [ ] **Step 1: Write the failing tests**

```ts
test('eight heads that differ, and all still human', () => { expect(minHeadDifference()).toBeGreaterThan(0.004); for (const h of HEADS) expect(eyesInSockets(h)).toBe(true); }); // average metres between surfaces
test('ten hairstyles that cover the scalp and stay out of the face', () => { for (const s of HAIR) { expect(scalpCovered(s)).toBeGreaterThan(0.95); expect(overFace(s)).toBe(0); } });
test('no two players in a match look alike', () => { for (const seed of SEEDS) expect(new Set(looksOfMatch(seed).map(signature)).size).toBe(14); });
test('the budget holds with every style on the pitch', () => { expect(triangles('near')).toBeLessThanOrEqual(12_000); expect(hairDraws(14)).toBeLessThanOrEqual(28); });
```

- [ ] **Step 2: Run.** Expected: FAIL. **Step 3: Implement.** Heads are eight sets of offsets from MakeHuman's face targets, read in the vertex shader as builds are. Hair comes from the ten CC0 MakeHuman styles in the pack already used (`short01–04`, `afro01`, `bob01`, `bob02`, `braid01`, `ponytail01`, `long01`), shortened where they would hide the collar. Each style in use is one instanced draw per detail level, with a shared cap of hair at far detail. Beards and strapping are painted, scrum caps are an eleventh hair mesh.
- [ ] **Step 4: Run, then look** at `?scene=lineup` for all 14 players from the front, side and back. **Commit** `feat: varied faces, hair and headgear`

---

### Task 10: Crowd and atmosphere

**Files:**
- Modify: `src/world/crowd.ts`, `src/game/session.ts`, `src/render/matchView.ts`
- Test: `tests/unit/crowd.test.ts`

**Interfaces:**
- Produces: `crowd.react(kind: 'try' | 'break' | 'hit' | 'kick' | 'late', x: number, z: number, team: Team): void`. People can sit, stand, clap, wave and leap. Flags wave in both nations' colours

- [ ] **Step 1: Write the failing tests**

```ts
test('a reaction starts nearest the action and spreads', () => { const r = reaction('try', 30, -50); expect(r.delayAt('near')).toBeLessThan(0.3); expect(r.delayAt('far')).toBeGreaterThan(2); });
test('one side cheers, the other sinks', () => { const r = reaction('try', 0, -50); expect(r.leaping(0)).toBeGreaterThan(0.6); expect(r.leaping(1)).toBeLessThan(0.05); });
test('it settles again', () => expect(reaction('try', 0, -50).activityAfter(10)).toBeLessThan(0.1));
test('neighbours never move in step', () => expect(phaseSpread()).toBeGreaterThan(0.8));
test('twenty thousand people are still one draw call', () => expect(crowdDraws()).toBe(1));
```

- [ ] **Step 2: Run.** Expected: FAIL. **Step 3: Implement** in the crowd's vertex shader from a start point, a start time and a kind, for the last four reactions. The sheet gains arms-up, clapping and waving poses, and softer, less cut-out edges near the camera. **Step 4: Run and look.** Expected: PASS. **Commit** `feat: crowd that reacts to play`

---

### Task 11: Budgets, whole-match checks and the phone test

**Files:**
- Create: `tests/browser/match.cjs`
- Modify: `src/bench/{runner,stage,report,app}.ts`, `src/render/players.ts`, `src/config/quality.ts`

**Interfaces:**
- Produces: a seventh phone-test case, **Match · High**: opponents against opponents for 60 s with falls, rucks and rain, and six physics falls at once every ten seconds, because the 5 ms limit is unproven on a phone. It reports simulation, animation and physics time separately. The long test plays a full 14-minute match

- [ ] **Step 1: Write `match.cjs`.** It plays a 14-minute match at High in rain at eight times speed and fails unless: draw calls stay ≤ 120, triangles ≤ 600,000, textures ≤ 200 MB, script memory grows < 20 MB, no page error, no shader refused. It also fails if any of the twenty pictures (five shots, four weathers) lacks its subject, or a tackle close-up shows fewer than two near-detail players. Run it. Expected: FAIL on the missing case.
- [ ] **Step 2: Add the case** and the split timing. The verdict uses the same limits as High.
- [ ] **Step 3: Performance preset:** only near-detail players and the ball cast mapped shadows. Everyone keeps the soft patch under the boots.
- [ ] **Step 4: Run everything:** `npm run typecheck`, `npm test`, `npm run season -- --matches 200`, `npm run judge -- --matches 24`, and all browser checks, two at a time. Expected: all pass. If a budget is missed, cut in the spec's order: grass, crowd, glow, shadows, near-detail count. **Commit** `feat: measure whole matches`

---

### Task 12: App, clips and handover

**Files:**
- Modify: `android/app/build.gradle`, `MainActivity.java` (served file types), `README.md`, `CREDITS.md`, `tests/browser/clip.cjs`

- [ ] **Step 1: Version** 0.2.0, code 2. Build with the stage 0 key from `$TL27_KEYS`. Stop with a clear message if it is missing: a new key could not update the installed app. `check-apk.sh` also checks that the certificate matches 0.1.0's.
- [ ] **Step 2: Check the packaged page:** `game.cjs`, `touch.cjs` and `bench.cjs` against the APK's own files.
- [ ] **Step 3: Record and watch frame by frame:** a try from kick-off to conversion, a tackle and ruck close-up, a high kick and catch, and a full 1-minute match. Judge them against the spec's two success lines: a glance takes it for television, and every run, step and tackle has weight. Fix, then record again.
- [ ] **Step 4: `README.md`:** how to play, controls, settings, config, seasons and judging, supported devices, what only a phone can confirm. `CREDITS.md`: flag-icons, and 100STYLE and Rapier from 1A.
- [ ] **Step 5: Fresh review** of the whole branch, then fix what matters.
- [ ] **Step 6: Commit, push, send the owner** the APK, clips and three stills, with a short list to try on the phone: touch delay, vibration, sound, pause and resume through a call, the phone test, heat over a 14-minute match.

## Not in this stage

Fifteens, extra time, penalties, drop goals, other teams, player ratings on screen, tutorial, tournaments, commentary, replays. Place kicks are animated but first used in stage 2.
