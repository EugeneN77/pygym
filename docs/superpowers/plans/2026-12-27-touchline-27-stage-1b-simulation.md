# Touchline Rugby 27 · Stage 1B Simulation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A complete game of Sevens, from kick-off to full time, that runs without graphics, follows every rule in the spec and gives believable scores at all four difficulties.

**Architecture:** `src/sim/` is plain TypeScript with no graphics, no clock and no outside randomness. `Match.step(input)` advances 1/60 s and changes one plain state object. Each step also lists what happened as events, with lead times, so that plan 1C can start animations before the moment they must hit. A small overhead view makes it playable in a browser for testing.

**Tech Stack:** TypeScript, vitest, Node worker threads. Nothing new to install.

**Spec:** `docs/superpowers/specs/2026-12-27-touchline-rugby-27-design.md`, section 7 above all. Plan 1A comes first.

## Global Constraints

- The game lives in `touchline27/`. All paths are relative to it. Run all commands from it.
- **World axes:** metres, Y up, screen right is +X. The user's team attacks −Z **in both halves**. Pitch: goal lines at z = ±50, touchlines at x = ±34, in-goals 7 m deep, 22 m lines at z = ±28.
- `src/sim/` imports only from `src/sim/`, `src/config/`, `src/core/`. It never uses `Math.random`, `Date`, `performance`, the DOM or Three.js. Same seed and same inputs give the same match.
- Steps are 1/60 s. One step costs under 0.15 ms on the build machine and allocates nothing in open play, events aside.
- Every number below lives in `src/config/`, typed, with units, range-checked.
- Names on the pitch are fictional. The repository is public.
- Functions used in a test but not listed under **Produces** are test helpers, in `tests/unit/sim/drive.ts`. They set up situations by writing to the state object, so the simulation may keep no hidden copies. `drive.ts` also registers `toBeWithin(min, max)`. `fullMatch` needs Task 10, so earlier tasks use set situations.

**Tuning values from the spec** (`src/config/{rules,play,skill}.ts`)

| Value | Setting |
| --- | --- |
| Top speed | 9.0 × (0.70 + 0.0037 × Pace) m/s |
| Kick power | 0 to 1 at 1.12 per second |
| Open-play kick range | 13 + 0.05 × (Punt − 55) + power × (17 + 0.125 × Punt) m |
| Ball flight | 9.81 m/s². First bounce keeps 42% of vertical and 51% of forward speed |
| Kick-off | At least 10 m. Short 17–22 m, deep 34–44 m |
| Pass | Level or behind, under 15 m away, over 0.85 m across. Flight 0.18 + 0.05 × distance s. Can be intercepted from 15% to 94% of it |
| Tackle, intercept | 0.49 s and 0.74 s. Lockouts 1.04 s and 0.87 s |
| Ruck | Commit within 1.48 s. Resolves from 1.62 s |
| Kick at goal | Above 3.1 m, within 2.72 m of centre. Meter as in the spec's section 7.4 with D = 0. 30 s to take it |

| Difficulty | Easy | Medium | Hard | Expert |
| --- | --- | --- | --- | --- |
| Offload window, ms | 630 | 589 | 548 | 507 |
| First AI pass decision, ms | 790 | 665 | 540 | 415 |
| Opponent pace | × 0.94 | × 0.97 | × 1.00 | × 1.02 |
| Opponent reaction, s | 0.45 | 0.35 | 0.26 | 0.18 |
| Opponent intercept reach, m | 0.6 | 0.8 | 1.0 | 1.15 |
| Opponent ruck support | × 0.85 | × 1.0 | × 1.1 | × 1.2 |
| Opponent goal-kick timing error, s | 0.16 | 0.12 | 0.085 | 0.055 |

The first two rows are the spec's. The rest are starting values that Task 11 may change. The user's teammates always play at Medium.

**Decisions where the spec is silent**

| Situation | Decision |
| --- | --- |
| Attacking kick goes dead or into touch-in-goal | 22 m drop-out |
| Loose or kicked ball bounces into touch | Lineout where it crossed, against the last team to touch it |
| Ball carried or passed back into the kicker's own 22 | Counts as kicked from outside the 22 |
| Who wins a set piece | The team throwing in wins 90% of lineouts, the team feeding wins 95% of scrums, by seeded chance |
| Tackled close to the line | A carrier moving towards the line who is grounded within 0.6 m of it scores |
| Offside from a kick | Players ahead of the kicker can't catch, tackle or steal until the kicker passes them or an opponent has run 5 m. No penalties |
| User's kick-off or drop-out | Waits for the user. The opponents take theirs after 1.2 s |
| Conversions | Drop kicks, as in the laws of Sevens |

## Review Focus

1. **Time runs out in the middle of something:** a pass or kick in the air, a tackle, a ruck, a conversion. Play ends at the next stoppage and never before. *(Tasks 1 and 8)*
2. **Two things on one step:** foot in touch while grounding the ball, an interception on the try line, a catch on the dead-ball line. One result, always the same one: touch beats try. *(Tasks 7 and 8)*
3. **A button is held or mashed across a change of situation.** A held Kick never takes the conversion, and Pass during a tackle never becomes an offload after it. *(Task 9)*
4. **Nobody can get to the ball,** because it stopped in-goal or everyone near is on the ground. The match never hangs. *(Task 11)*
5. **The controlled defender is on the ground, offside or far away.** Control passes to someone useful, and never flickers between two players. *(Task 9)*

## File Structure

| Path | Responsibility |
| --- | --- |
| `src/config/{rules,play,skill}.ts` | Laws, tuning, difficulty |
| `src/sim/types.ts` | State, events, input and buttons: the contract with plan 1C |
| `src/sim/match.ts` | Step order, phases, clock |
| `src/sim/squads.ts` | Two squads: names, builds, ratings |
| `src/sim/{movement,ball,passing,kicking,tackling,ruck}.ts` | Open play |
| `src/sim/{restarts,setPieces,scoring}.ts` | Kick-off, drop-out, tap, lineout, scrum, touch, tries, conversions |
| `src/sim/{selection,buttons,stats}.ts` | Who the user controls, what the buttons do now, match numbers |
| `src/sim/ai/{attack,defence,kicker}.ts` | Decisions for everyone the user isn't controlling |
| `scripts/season.ts`, `src/dev/board.ts` | Hundreds of matches with a table, and the overhead view |

---

### Task 1: Match shell: state, squads, clock

**Files:**
- Create: `src/config/{rules,play,skill}.ts`, `src/sim/{types,match,squads}.ts`
- Test: `tests/unit/sim/{match,purity}.test.ts`, `tests/unit/sim/drive.ts`

**Interfaces:**
- Consumes: `createRng(seed).fork(label)`, `defineConfig`, `timing` from 1A
- Produces, in `src/sim/types.ts`:

```ts
export type Team = 0 | 1;                 // 0 is the user's, attacking −Z
export type Nation = 'RSA' | 'NZL';
export interface MatchSetup { seed: number; minutes: 1 | 2 | 3 | 5 | 14; difficulty: Difficulty; nation: Nation; userKicks: boolean; autoplay?: boolean }
export interface Input { x: number; y: number; main: boolean; left: boolean; right: boolean; read: boolean } // stick −1..1, y > 0 is up the screen; buttons are "held now"
export type Phase = 'restart' | 'open' | 'tackle' | 'ruck' | 'lineout' | 'scrum' | 'tap' | 'try' | 'conversion' | 'halfTime' | 'fullTime';
export interface PlayerState { id: number; team: Team; shirt: number; x: number; z: number; vx: number; vz: number; facing: number; mode: 'free' | 'busy' | 'held' | 'down' | 'bound'; onside: boolean; tired: number }
export interface BallState { x: number; y: number; z: number; vx: number; vy: number; vz: number; holder: number; state: 'held' | 'pass' | 'kick' | 'loose' | 'dead' } // holder −1 when nobody
export interface MatchState {
  time: number; half: 1 | 2; clock: number;  // clock: seconds left in the half
  phase: Phase; phaseTime: number; phaseCount: number; lastPlay: boolean; attacking: Team; score: [number, number];
  players: PlayerState[]; ball: BallState; selected: number;   // 0–6 user's team, 7–13 opponents
  power: number; landing: { x: number; z: number; in: number } | null; queued: 'L' | 'R' | null;
  meter: { x: number; error: number; spread: number; secondsLeft: number } | null;
  restart: { kind: 'kickOff' | 'dropOut' | 'freeKick'; team: Team; x: number; z: number } | null;
  stats: Record<'passes' | 'offloads' | 'tackles' | 'kicks' | 'interceptions' | 'tries' | 'conversions', [number, number]>;
}
export interface Match { readonly setup: MatchSetup; readonly squads: [SquadPlayer[], SquadPlayer[]]; readonly state: MatchState; readonly events: readonly SimEvent[]; step(input: Input): void; buttons(): Buttons }
```

  - `type Difficulty = 'easy' | 'medium' | 'hard' | 'expert'` and `SKILL: Record<Difficulty, Skill>` in `src/config/skill.ts`, one field per row of the table above
  - `createMatch(setup: MatchSetup): Match`, `STEP = 1 / 60`, `IDLE: Input`, `digest(state: MatchState): string`, `endPlay(state: MatchState): void`. `endPlay` closes the half when `lastPlay` is set, and is the only way a half ends
  - `interface SquadPlayer { shirt: number; name: string; build: number; pace: number; tackle: number; punt: number; goal: number }`, `squadOf(nation: Nation): SquadPlayer[]`

| Shirt | Pace | Tackle | Punt | Goal | RSA | NZL |
| --- | --- | --- | --- | --- | --- | --- |
| 9 | 84 | 66 | 74 | 62 | MABUZA | HARAWIRA |
| 10 | 82 | 64 | 88 | 90 | VAN TONDER | KINGSTON |
| 11 | 96 | 62 | 60 | 46 | KHOZA | TAMIHANA |
| 12 | 84 | 82 | 66 | 52 | BRANDT | FALEOLO |
| 13 | 88 | 78 | 62 | 50 | DLOMO | WHITCOMBE |
| 14 | 95 | 64 | 60 | 46 | ADENDORFF | PARAONE |
| 15 | 90 | 68 | 84 | 66 | MOODLEY | SEFTON |

- [ ] **Step 1: Write the failing tests**

```ts
test.each([1, 2, 3, 5, 14] as const)('%i minutes means two equal halves', minutes => expect(createMatch({ ...SETUP, minutes }).state.clock).toBe(minutes * 30));
test('the clock runs in play and stands still for restarts, tries and conversions', () => {
  const running: Phase[] = ['open', 'tackle', 'ruck', 'lineout', 'scrum', 'tap'];
  for (const phase of ALL_PHASES) expect(clockRuns(inPhase(phase)), phase).toBe(running.includes(phase));
});
test('at zero, play goes on until play ends', () => {
  const m = openPlayWith({ clock: 0.1 }); play(m, 3); expect(m.state).toMatchObject({ clock: 0, lastPlay: true, phase: 'open' });
  endPlay(m.state); expect(m.state.phase).toBe('halfTime');
});
test('the side that received first kicks off the second half', () => {
  expect(secondHalf({ ...SETUP, userKicks: true }).state.restart!.team).toBe(1);
  expect(secondHalf({ ...SETUP, userKicks: false }).state.restart!.team).toBe(0);
});
test('the same seed and inputs give the same state', () => expect(digest(scripted(27, 10).state)).toBe(digest(scripted(27, 10).state)));
test('the simulation reaches for nothing outside itself', () => {
  for (const [file, text] of sources('src/sim')) {
    expect(text, file).not.toMatch(/Math\.random|Date\b|performance|document|window|from 'three'/);
    for (const target of importsOf(file)) expect(target, file).toMatch(/^src\/(sim|config|core)\//);
  }
});
```

- [ ] **Step 2: Run** `npx vitest run tests/unit/sim`. Expected: FAIL, no module `src/sim/match`.
- [ ] **Step 3: Implement.** Step order: input, decisions, movement, ball, contact, phase, clock, stats. Each subsystem takes the state and its own `rng.fork(name)`. A phase change goes through one function, `enter(phase)`, which resets `phaseTime`.
- [ ] **Step 4: Run.** Expected: PASS. **Commit** `feat(sim): match shell with clock, squads and seeds`

---

### Task 2: Running and momentum

**Files:**
- Create: `src/sim/movement.ts`
- Test: `tests/unit/sim/movement.test.ts`

**Interfaces:**
- Produces: `steer(p: PlayerState, wishX: number, wishZ: number, face: number | null, dt: number): void` (the wish is a velocity in m/s), `topSpeed(pace: number, factor?: number): number`, `separate(players: PlayerState[], dt: number): void`

- [ ] **Step 1: Write the failing tests**

```ts
test('pace 99 tops out near 9.6 m/s', () => { expect(topSpeed(99)).toBeCloseTo(9.6, 1); expect(topSpeed(82)).toBeCloseTo(9.03, 2); });
test('nobody reaches top speed at once or stops dead', () => { expect(timeTo(0.95, 90)).toBeGreaterThan(1.8); expect(timeTo(0.95, 90)).toBeLessThan(3.5); expect(stoppingDistance(9)).toBeGreaterThan(4); });
test('a sharp cut above 5 m/s costs speed, a gentle curve does not', () => { expect(speedAfterTurn(8, 80)).toBeLessThan(6.4); expect(speedAfterTurn(8, 15)).toBeGreaterThan(7.6); });
test('bodies never share the same ground', () => expect(closestPair(crowded(14, 5))).toBeGreaterThan(0.55));
test('half the stick is half the speed', () => expect(settledSpeed({ y: 0.5 }) / settledSpeed({ y: 1 })).toBeCloseTo(0.5, 1));
```

- [ ] **Step 2: Run.** Expected: FAIL. **Step 3: Implement.** Speeding up starts at 6 m/s² and fades to nothing at top speed. Braking 7.5 m/s². Sideways grip 8 m/s². A turn over 50° above 5 m/s plants a foot for 0.22 s, loses at least 20% of speed and emits `evade`.
- [ ] **Step 4: Run.** Expected: PASS. **Commit** `feat(sim): running with momentum`

---

### Task 3: Ball flight and loose ball

**Files:**
- Create: `src/sim/ball.ts`
- Test: `tests/unit/sim/ball.test.ts`

**Interfaces:**
- Produces: `launch(ball, from: Vec3, toX, toZ, height: number): number` (seconds to land), `stepBall(ball, dt): void`, `gather(state, player, how): void`, `reachable(state, player): boolean`

- [ ] **Step 1: Write the failing tests**

```ts
test('flight is free fall and lands where it was aimed', () => { const f = kicked(30, 12); expect(f.gravity).toBeCloseTo(-9.81, 2); expect(Math.hypot(f.landing.x - f.aim.x, f.landing.z - f.aim.z)).toBeLessThan(0.05); });
test('the first bounce keeps 42% up and 51% forwards', () => { const b = bounce(kicked(30, 12)); expect(b.up).toBeCloseTo(0.42, 2); expect(b.forward).toBeCloseTo(0.51, 2); });
test('a loose ball comes to rest and can always be picked up', () => { const b = rolling(8); expect(b.stopsAfter).toBeLessThan(6); expect(b.height).toBeCloseTo(0.095, 2); });
test('a carried ball goes where its carrier goes', () => expect(gapToHolder(running(3))).toBeLessThan(0.6));
```

- [ ] **Step 2: Run.** Expected: FAIL. **Step 3: Implement.** Later bounces use the same shares with a small seeded sideways kick, as an oval ball does. **Step 4: Run.** Expected: PASS. **Commit** `feat(sim): ball flight and bounce`

---

### Task 4: Passing and interception

**Files:**
- Create: `src/sim/passing.ts`
- Test: `tests/unit/sim/passing.test.ts`

**Interfaces:**
- Consumes: `timing.passShort`, `timing.passLong` (long is 10 m or more)
- Produces: `receiverOn(state, side: 'L' | 'R'): number` (−1 for none), `pass(state, side, offload: boolean): boolean`, `tryIntercept(state, player): void`

- [ ] **Step 1: Write the failing tests**

```ts
test('the nearest runner on that side who is level or behind gets it', () => expect(receiverOn(line({ carrier: [0, 0], mates: [[-4, 1], [-9, 1], [5, 2]] }), 'L')).toBe(1));
test.each([['ahead of the ball', [-4, -0.5]], ['15 m away', [-15, 1]], ['only 0.85 m across', [-0.85, 2]], ['on the ground', [-4, 1, 'down']], ['on the other side', [4, 1]]])('no pass to someone %s', (_, mate) => expect(receiverOn(line({ carrier: [0, 0], mates: [mate] }), 'L')).toBe(-1));
test('flight takes 0.18 s plus 0.05 s a metre', () => expect(flightTime(8)).toBeCloseTo(0.58, 2));
test('one more pass can be queued, not two', () => { const m = passing(); tap(m, 'right'); tap(m, 'left'); expect(m.state.queued).toBe('R'); });
test.each([[0.10, false], [0.20, true], [0.90, true], [0.96, false]])('at %s of the flight an interception is possible: %s', (share, ok) => expect(interceptAt(share)).toBe(ok));
test('an interception turns the defender into the carrier at once', () => { const m = intercepted(); expect(m.state.attacking).toBe(1); expect(m.state.phase).toBe('open'); expect(m.state.stats.interceptions[1]).toBe(1); });
test('a missed interception locks the player out for 0.87 s', () => expect(lockAfter('read')).toBeCloseTo(0.87, 2));
test('a pass nobody can reach becomes a loose ball', () => expect(passToFallenReceiver().state.ball.state).toBe('loose'));
```

- [ ] **Step 2: Run.** Expected: FAIL. **Step 3: Implement.** The ball leaves after the pass wind-up and leads the receiver's run. **Step 4: Run.** Expected: PASS. **Commit** `feat(sim): passing and interception`

---

### Task 5: Tackles, offloads and evasion

**Files:**
- Create: `src/sim/tackling.ts`
- Test: `tests/unit/sim/tackling.test.ts`

**Interfaces:**
- Consumes: `chooseHit`, `HITS` from `src/core/hits.ts`, `timing`
- Produces: `attemptTackle(state, player, manual: boolean): 'hit' | 'miss' | 'locked'`, `stepTackle(state, dt): void`. State during a hold: both players' places follow `HITS[id]`, eased over `timing.align`

- [ ] **Step 1: Write the failing tests**

```ts
test('a good tackle brings the carrier down and starts a ruck', () => { const m = tackled(); expect(phasesSeen(m, 3)).toEqual(['tackle', 'ruck']); expect(m.state.players[m.carrier].mode).toBe('down'); });
test.each([['easy', 630], ['medium', 589], ['hard', 548], ['expert', 507]] as const)('on %s the offload window is %i ms', (difficulty, ms) => expect(offloadWindow({ difficulty })).toBeCloseTo(ms / 1000, 1.5));
test('one offload per tackle, none after it', () => { const m = held(); expect(tap(m, 'left')).toBe(true); expect(tap(m, 'right')).toBe(false); expect(offloadAfterTackle()).toBe(false); });
test('a tap of Tackle reaches further than just standing there', () => expect(tackleReach({ manual: true }) - tackleReach({ manual: false })).toBeCloseTo(0.5, 1));
test('a mistimed tackle takes 0.49 s and locks the player out for 1.04 s', () => { expect(actionTime('miss')).toBeCloseTo(0.49, 2); expect(lockAfter('main')).toBeCloseTo(1.04, 2); });
test('better tacklers tackle better', () => expect(tackleRate({ tackle: 90 }) - tackleRate({ tackle: 50 })).toBeGreaterThan(0.1));
test('a broken tackle is shown as what it was', () => expect(evasionsIn(200)).toEqual(new Set(['sidestep', 'spin', 'fend', 'cut'])));
test('a second tackler joins without teleporting anyone', () => expect(largestStep(doubleTackle())).toBeLessThan(0.25));
```

- [ ] **Step 2: Run.** Expected: FAIL. **Step 3: Implement.** Success depends on gap, closing angle, Tackle rating and the carrier's speed, by seeded chance between 35% and 95%. The carrier is slowed over `timing.fallAfter`, then goes down up to 2 m on, in the direction both were moving. Tackler and carrier are back up after the get-up times in `timing`, plus 0.3 s.
- [ ] **Step 4: Run.** Expected: PASS. **Commit** `feat(sim): tackles, offloads and evasion`

---

### Task 6: Rucks

**Files:**
- Create: `src/sim/ruck.ts`
- Test: `tests/unit/sim/ruck.test.ts`

**Interfaces:**
- Consumes: `HOLDS.ruck` from `src/core/holds.ts`
- Produces: `enterRuck(state): void`, `commit(state, team: Team): boolean`, `keepChance(attack: number, defence: number, tackleQuality: number): number`

- [ ] **Step 1: Write the failing tests**

```ts
test('Secure or Steal counts once, and only within 1.48 s', () => { const m = rucking(); expect(tap(m, 'main')).toBe(true); expect(tap(m, 'main')).toBe(false); expect(commitAt(1.5)).toBe(false); });
test('it is decided from 1.62 s on, later if support is still arriving, never after 4 s', () => { const t = decisionTimes(200); expect(Math.min(...t)).toBeGreaterThanOrEqual(1.62); expect(Math.max(...t)).toBeLessThan(4); });
test('early support, more support and a tap all help', () => { expect(keepChance(1.5, 0.5, 0.5)).toBeGreaterThan(keepChance(0.5, 0.5, 0.5)); expect(keepChance(0, 3, 1)).toBeGreaterThanOrEqual(0.1); expect(keepChance(3, 0, 0)).toBeLessThanOrEqual(0.97); });
test('kept ball adds a phase, lost ball starts again at one', () => { expect(afterRuck('kept').state.phaseCount).toBe(2); expect(afterRuck('lost').state.phaseCount).toBe(1); expect(afterRuck('lost').state.attacking).toBe(1); });
test('there is no phase limit', () => expect(keptRucks(40).state.phase).toBe('open'));
test('the scrum-half, or the nearest free player, plays the ball away', () => expect(whoDigs()).toEqual({ usual: 9, whenShirt9IsDown: 'nearest' }));
```

- [ ] **Step 2: Run.** Expected: FAIL. **Step 3: Implement.** Strength is the sum over arrivals of `max(0, 1.6 − arrival in s)`, plus 0.35 for a commit. `keepChance = clamp(0.80 + 0.22 × (attack − defence) − 0.10 × tackleQuality, 0.10, 0.97)`. At most three a side join, at the places in `HOLDS.ruck`.
- [ ] **Step 4: Run.** Expected: PASS. **Commit** `feat(sim): rucks`

---

### Task 7: Kicks, restarts, touch and set pieces

**Files:**
- Create: `src/sim/{kicking,restarts,setPieces}.ts`
- Test: `tests/unit/sim/{kicking,restarts,touch}.test.ts`

**Interfaces:**
- Consumes: `launchPoint(kind)` from `src/core/kickPath.ts`, `launch`, `timing.punt`, `timing.dropKick`
- Produces: `kickRange(punt: number, power: number): number`, `startKick(state, kind, aimX, power): void`, `stoppage(state, why: Stoppage): void` with `type Stoppage = 'touch' | 'dead' | 'madeDead' | 'groundedInGoal' | 'badRestart'`. It calls `endPlay` first, and it alone chooses the next restart

- [ ] **Step 1: Write the failing tests**

```ts
test('range follows the spec', () => { expect(kickRange(55, 0)).toBeCloseTo(13, 2); expect(kickRange(88, 1)).toBeCloseTo(42.65, 2); });
test('a tap chips, a full charge takes 0.89 s', () => { expect(powerAfter(0.05)).toBeLessThan(0.1); expect(timeToFullPower()).toBeCloseTo(0.89, 1); });
test('the ball leaves the boot 0.416 s after release, 0.650 s for a drop kick', () => { expect(windUp('punt')).toBeCloseTo(0.416, 1.5); expect(windUp('dropKick')).toBeCloseTo(0.65, 1.5); });
test('being tackled while charging cancels the kick', () => expect(tackledWhileCharging().state.power).toBe(0));
test('kick-offs: deep 34–44 m, short 17–22 m, everyone where the law wants them', () => {
  for (const seed of SEEDS) { expect(kickOff(seed, 'deep')).toBeWithin(34, 44); expect(kickOff(seed, 'short')).toBeWithin(17, 22); }
  expect(linedUp()).toEqual({ kickersBehindBall: true, receiversBeyond10m: true });
});
test('catching in time reaches 0.7 m further', () => expect(catchReach({ timed: true }) - catchReach({ timed: false })).toBeCloseTo(0.7, 1));
test.each([
  ['a kick-off short of 10 m', shortKickOff, 'freeKick', 1, 0], ['a kick-off straight into touch', kickOffIntoTouch, 'freeKick', 1, 0],
  ['an attacking kick grounded by the defence in-goal', defenceGrounds, 'dropOut', 1, -28], ['an attacking kick that goes dead', kickDead, 'dropOut', 1, -28]] as const)(
  '%s gives a %s', (_, make, kind, team, z) => expect(make().state.restart).toMatchObject({ kind, team, z }));
test('taking it back and making it dead gives a 5 m scrum to the attack', () => { const m = madeDead(); expect(m.state.phase).toBe('scrum'); expect(m.state.attacking).toBe(0); expect(m.state.ball.z).toBeCloseTo(-45, 1); });
test('carried into touch: their lineout, where the foot went out', () => { const m = carriedOut({ z: -12 }); expect(m.state.phase).toBe('lineout'); expect(m.state.attacking).toBe(1); expect(m.state.ball.z).toBeCloseTo(-12, 1); });
test.each([[-10, 'level with the kick'], [40, 'where it crossed']])('a punt straight into touch from z = %i: lineout %s', (z, where) => expect(lineoutAfterPunt(z)).toBe(where));
test('a player ahead of the kicker can\'t catch until put onside', () => { expect(offsideCatch()).toBe(false); expect(onsideAfterKickerPasses()).toBe(true); });
test('touch beats a try on the same step', () => expect(cornerFlagDive()).toMatchObject({ phase: 'lineout', score: [0, 0] }));
```

- [ ] **Step 2: Run.** Expected: FAIL. **Step 3: Implement.** Kick height gives 1.9–3.4 s in the air, growing with range. Lineout and scrum place three a side at `HOLDS`, run for 2.4 s, then the winner's shirt 9 has the ball in open play. A tap restarts after 0.8 s with opponents 10 m away.
- [ ] **Step 4: Run.** Expected: PASS. **Commit** `feat(sim): kicks, restarts and set pieces`

---

### Task 8: Tries and conversions

**Files:**
- Create: `src/sim/scoring.ts`
- Test: `tests/unit/sim/scoring.test.ts`

**Interfaces:**
- Produces: `meterOf(x: number, goal: number, t: number): { spread; speed; error; green }`, `isGood(error: number): boolean`, `scoreTry(state, player): void`. A try stops play for 2.5 s, then the conversion is taken 25 m from the goal line, in line with the grounding

- [ ] **Step 1: Write the failing tests**

```ts
test('the meter is the spec\'s', () => {
  const m = meterOf(20, 90, 0.5);
  expect(m.spread).toBeCloseTo(6.984, 2); expect(m.speed).toBeCloseTo(2.05, 3);
  expect(m.error).toBeCloseTo(6.984 * Math.cos(1.025), 2); expect(m.green).toBeCloseTo(0.389, 2);
});
test('good is within 2.72 m and above 3.1 m', () => { expect(isGood(2.71)).toBe(true); expect(isGood(-2.73)).toBe(false); expect(heightAtPosts(goodKick())).toBeGreaterThan(3.1); });
test('the flight the player sees agrees with the result', () => { for (const seed of SEEDS) expect(crossesInside(conversion(seed))).toBe(conversion(seed).good); });
test('crossing the line scores five by itself, the conversion two', () => { expect(runOver().state.score).toEqual([5, 0]); expect(converted().state.score).toEqual([7, 0]); });
test('the shot is in line with the grounding', () => expect(afterTry({ x: 21 }).state.ball.x).toBeCloseTo(21, 1));
test('thirty seconds, then the chance is gone', () => { const m = waiting(30.1); expect(m.state.score).toEqual([5, 0]); expect(m.state.phase).toBe('restart'); });
test('the scoring team kicks off', () => expect(converted().state.restart).toMatchObject({ kind: 'kickOff', team: 0, z: 0 }));
test.each(['pass', 'kick', 'tackle', 'ruck'])('time runs out during a %s: play goes on to the next stoppage', what => {
  const m = nearTheEnd(what); play(m, 0.5); expect(m.state.lastPlay).toBe(true); expect(m.state.phase).not.toBe('halfTime');
  carryIntoTouch(m); play(m, 0.1); expect(m.state.phase).toBe('halfTime');
});
test('a try after time still earns its conversion, then the half ends', () => expect(phasesAfterLateTry()).toEqual(['try', 'conversion', 'halfTime']));
test('grounded 0.5 m short while driving forwards scores, 0.7 m short does not', () => { expect(tackledShort(0.5)).toBe(5); expect(tackledShort(0.7)).toBe(0); });
test('a try in the defence\'s own in-goal is impossible', () => expect(carrierRunsBackOverOwnLine().state.score).toEqual([0, 0]));
test('an interception on the line counts for the side that made it', () => expect(interceptedOnLine().state.attacking).toBe(1));
```

- [ ] **Step 2: Run.** Expected: FAIL. **Step 3: Implement.** Crossing the line decides the try. The ball is pressed down 0.35 s later, inside the `try` phase, which gives the dive its lead time. The conversion's flight is computed from the meter's error at the tap, so the picture and the result cannot disagree. **Step 4: Run.** Expected: PASS. **Commit** `feat(sim): tries and conversions`

---

### Task 9: Control, buttons and events

**Files:**
- Create: `src/sim/{selection,buttons,stats}.ts`
- Test: `tests/unit/sim/control.test.ts`

**Interfaces:**
- Produces, in `types.ts`:

```ts
export type ButtonId = 'kickOff' | 'passL' | 'passR' | 'kick' | 'offloadL' | 'offloadR' | 'tackle' | 'intercept' | 'catch' | 'secure' | 'steal' | 'convert';
export interface Slot { id: ButtonId; enabled: boolean }
export interface Buttons { main: Slot | null; left: Slot | null; right: Slot | null; read: Slot | null }
export type SimEvent =
  | { type: 'whistle'; why: 'start' | 'stoppage' | 'try' | 'halfTime' | 'fullTime' }
  | { type: 'windUp'; player: number; kick: KickKind; launchIn: number } | { type: 'launch'; player: number; kick: KickKind }
  | { type: 'pass'; player: number; to: number; side: 'L' | 'R'; long: boolean; offload: boolean; releaseIn: number; flight: number }
  | { type: 'catch'; player: number; how: 'chest' | 'overhead' | 'low' | 'jump'; in: number } | { type: 'gather'; player: number; how: 'pickUp' | 'dive' | 'steal' | 'intercept' }
  | { type: 'hit'; carrier: number; tackler: number; hit: HitId; speed: number } | { type: 'miss'; player: number } | { type: 'grounded'; player: number; x: number; z: number }
  | { type: 'evade'; player: number; how: 'cut' | 'sidestep' | 'spin' | 'fend' | 'stumble'; side: 'L' | 'R' }
  | { type: 'join'; player: number; role: string; slot: number } | { type: 'dig'; player: number; to: number; releaseIn: number } | { type: 'turnover'; team: Team }
  | { type: 'setPiece'; kind: 'kickOff' | 'dropOut' | 'freeKick' | 'lineout' | 'scrum'; team: Team; x: number; z: number }
  | { type: 'try'; player: number; x: number; z: number; how: 'dive' | 'touchDown'; in: number } | { type: 'conversion'; player: number; good: boolean };
```

| Situation | main | left, right | read |
| --- | --- | --- | --- |
| Your kick-off, drop-out | `kickOff` | – | – |
| You carry | `kick` | `passL`, `passR`, dimmed without a receiver | – |
| Your pass in the air | `kick`, dimmed | `passL`, `passR` to queue one | – |
| Held, window open | – | `offloadL`, `offloadR` | – |
| Ruck, your ball or theirs | `secure` or `steal` | – | – |
| Kick in the air | – | – | `catch` |
| They carry | `tackle` | – | `intercept` |
| Your conversion | `convert` | – | – |

- [ ] **Step 1: Write the failing tests**

```ts
test.each(SITUATIONS)('$name shows the right buttons', ({ make, buttons }) => expect(make().buttons()).toEqual(buttons)); // one row per line of the table
test('a button held since before the conversion does not take it', () => { const m = heldKickThroughTry(); play(m, 2, { main: true }); expect(m.state.phase).toBe('conversion'); });
test('Pass tapped as the tackle completes does nothing', () => expect(passAtTackleEnd().state.ball.state).toBe('held'));
test('a fallen or offside defender hands over control within 0.2 s', () => expect(selectionAfterFall()).toMatchObject({ mode: 'free', onside: true }));
test('control does not flicker between two equal defenders', () => expect(selectionChanges(twoEqualDefenders(3))).toBeLessThan(2));
test('letting go of the stick tracks the carrier', () => expect(gapAfter(defending({ stick: 0 }), 2)).toBeLessThan(gapAfter(defending({ stick: 0 }), 0)));
test('an offload is also a pass in the numbers', () => expect(statsAfterOffload()).toMatchObject({ passes: [1, 0], offloads: [1, 0] }));
```

- [ ] **Step 2: Run.** Expected: FAIL. **Step 3: Implement.** A button acts on the press, only in the situation it was pressed in. `selection.ts` picks the defender who can reach the carrier soonest, and switches only for a gain over 0.8 s or when the current one is down, offside or beaten. **Step 4: Run.** Expected: PASS. **Commit** `feat(sim): control, buttons and events`

---

### Task 10: Opponents and teammates

**Files:**
- Create: `src/sim/ai/{attack,defence,kicker}.ts`
- Test: `tests/unit/sim/ai.test.ts`

**Interfaces:**
- Consumes: `receiverOn`, `kickRange`, `steer`, the skill table
- Produces: `think(state, team: Team, skill: Skill, rng: Rng): void`, which fills each player's wish and actions. The user's selected player is left alone

- [ ] **Step 1: Write the failing tests**

```ts
test('support runs behind the ball on both sides', () => { const s = support(open(3)); expect(s.ahead).toBe(0); expect(s.left).toBeGreaterThanOrEqual(1); expect(s.right).toBeGreaterThanOrEqual(1); });
test('defenders form a line that moves up together, with one sweeper', () => { const d = defence(open(3)); expect(d.lineDepth).toBeLessThan(3); expect(d.sweepers).toBe(1); expect(d.widestGap).toBeLessThan(13); });
test.each([['easy', 790], ['medium', 665], ['hard', 540], ['expert', 415]] as const)('%s waits %i ms before the first pass', (difficulty, ms) => expect(earliestPass({ difficulty })).toBeGreaterThanOrEqual(ms / 1000 - 0.02));
test('a runner with open grass runs, one about to be caught passes', () => { expect(decision(openGrass)).toBe('run'); expect(decision(twoOnOne)).toBe('pass'); });
test('opponents kick when stuck deep, not on the try line', () => { expect(kickShare(pinnedInOwn22)).toBeWithin(0.1, 0.6); expect(kickShare(fiveMetresOut)).toBeLessThan(0.02); });
test('harder opponents convert more', () => expect(rates('conversion')).toEqual([...rates('conversion')].sort((a, b) => a - b)));
test('nobody chases like a swarm', () => expect(playersNearBall(fullMatch(4))).toBeLessThan(4.5)); // average within 5 m in open play
```

- [ ] **Step 2: Run.** Expected: FAIL. **Step 3: Implement.** Attack: a flat-to-deep line with 7–9 m between runners, re-forming after each ruck. Defence: man-out line plus sweeper, two to the ruck. Decisions happen every `reaction` seconds, staggered by player. **Step 4: Run.** Expected: PASS. **Commit** `feat(sim): attack and defence`

---

### Task 11: Seasons, balance and the overhead view

**Files:**
- Create: `scripts/season.ts`, `src/dev/board.ts`, `tests/unit/sim/season.test.ts`, `tests/browser/board.cjs`
- Modify: `package.json`, `src/main.ts`, `src/config/{play,skill}.ts` (balance)

**Interfaces:**
- Produces: `npm run season -- --matches 200` (all processor cores, a table per difficulty, exit code 1 outside the limits), `?scene=board` (drawn from above, keyboard controls), `checkInvariants(match): void`, and in `drive.ts` a `bot`: a medium player who uses only `Input`, reacts after 0.3 s and mistimes by 0.1 s

| Check | Limit |
| --- | --- |
| 14 minutes, both sides Medium, no user | 25–55 points in total, 1.8–4.5 tries a side, each side wins 40–60% of decided games, under 15% draws |
| Shape of play | 1.2–4 phases a possession, 4–20 passes a team for every 2 minutes on the clock, 45–80% of conversions good, at least one kick in play a match |
| `bot` in 2-minute games | Wins at least 60% on Easy, falling by at least 5 points each step, at least 15% on Expert |
| Every match | Ends, in under four times its playing time |

- [ ] **Step 1: Write the failing tests**

```ts
test('forty matches keep every invariant', () => { for (let seed = 1; seed <= 40; seed++) checkInvariants(fullMatch(seed, seed % 2 ? bot : masher)); });
// checkInvariants, on every step: seven a side, everyone within 3 m of the playing area, no NaN, one ball state, score changes only on a try or conversion,
// speeds below 11 m/s, no player moves over 0.3 m in a step outside restarts, no phase except a waiting user's kick lasts over 20 s.
test('a ball nobody can reach never stops the match', () => { for (const make of [ballDeadInGoal, everyoneDownNearBall, ballOnTheLine]) expect(phaseChangesWithin(make(), 12)).toBe(true); });
test('every event that needs an animation is announced before its moment', () => { for (const e of eventsOf(fullMatch(9))) if ('launchIn' in e || 'releaseIn' in e || 'in' in e) expect(leadTime(e)).toBeGreaterThan(0.1); });
test('ten seeds give ten different matches', () => expect(new Set(SEEDS.map(s => digest(fullMatch(s).state))).size).toBe(10));
test('a step is cheap', () => expect(stepCost()).toBeLessThan(0.15)); // ms
```

- [ ] **Step 2: Run.** Expected: FAIL. **Step 3: Implement** the season script and overhead view. Fix what the invariants find.
- [ ] **Step 4: Balance.** Run the season, change starting values only, and repeat until every line of the table holds. Record the final table in `README.md`.
- [ ] **Step 5: Play it.** `node tests/browser/board.cjs` plays a 1-minute match with the keyboard, reaches full time and takes a picture at each phase. Then play one by hand on each difficulty and note anything that feels wrong.
- [ ] **Step 6: Full check.** `npm run typecheck && npm test && npm run season -- --matches 200`. Expected: all pass. **Commit** `feat(sim): balance over hundreds of matches` and push
