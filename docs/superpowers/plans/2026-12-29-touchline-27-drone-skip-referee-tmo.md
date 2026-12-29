# Drone view, skip pass, referee and TMO: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Version 0.5.0 with a drone view, a skip pass, a referee one can see, and a TMO who replays and decides.

**Architecture:** The rules (`src/sim`) get a second pass target, a new offence and a `review` phase whose length comes from `config/tmo.ts`. The picture gets a referee as one more body, a recorder that keeps the drawn poses, and replay cameras that run on the same timetable. The display and the controls get two buttons, a view button and the TMO's frame.

**Tech Stack:** TypeScript 7.1, Three.js 0.188, vitest, Playwright, Gradle. Nothing new.

**Spec:** `docs/superpowers/specs/2026-12-29-touchline-27-drone-skip-referee-tmo-design.md`

## Global Constraints

- `src/sim` imports only from sim, config and core: no `Math.random`, `Date`, DOM or Three.js. Numbers live in `src/config` through `defineConfig` with ranges.
- No allocation in frame loops. At most 120 draw calls, 600,000 triangles, 5 ms a frame for rules, movement and physics.
- Everything one presses is at least 44 px at 915 × 412, and still fits at 740 × 360.
- No real player names in the repository.
- A replay's footage: one block of at most 20 MB per match.

## Review Focus

- **Skip pressed at any moment of a review**, also twice, also in the step in which it begins: exactly one decision, exactly one restart.
- **Time is up during a review**, in both halves and in extra time: the penalty is still taken, the half does not end twice, a try still counts.
- **Pause, or graphics lost, in the middle of a replay**: the match goes on, with the footage or without it.
- **A foul followed at once by something else** (offload, try, knock-on, touch, the other side scoring): no review of something that no longer matters, and never two stoppages.
- **The view changed during a replay, a kick at goal or in the pause menu**: it applies afterwards, and nothing jumps in between.

---

### Task 1: Skip pass in the rules and under the thumbs

**Files:** `src/sim/types.ts`, `src/sim/passing.ts`, `src/sim/buttons.ts`, `src/sim/match.ts`, `src/config/rules.ts`, `src/ui/input.ts`, `index.html`; tests `tests/unit/sim/passing.test.ts`, `tests/unit/sim/control.test.ts`, `tests/unit/input.test.ts`, `tests/browser/thumbs.cjs`.

**Produces:** `Press` gains `'skipL' | 'skipR'` (so `Input`, `Buttons` and `pressed` do too); `ButtonId` gains the same; `receiverOn(state, side, passer?, skip = false): number`; `pass(state, side, offload, skip = false)`; `rules.skipReach = 24`.

- [ ] Tests: the skip goes to the second nearest free onside team-mate on that side; −1 with only one there; the plain pass is unchanged; the pass is `long` even at 8 m; it takes `flightTime` of its distance; the slots `skipL`/`skipR` are there in open play with the ball, `enabled` false without a second receiver, and null in every other phase; Z and C press them.
- [ ] Watch them fail, build it, watch them pass. Buttons 88 × 56 above the pass buttons. `RSA–NZL` computer matches stay the same apart from the longer state.
- [ ] Commit `feat(touchline27): skip pass`.

### Task 2: Drone view

**Files:** `src/render/matchCamera.ts`, `src/config/camera.ts`, `src/render/markers.ts`, `src/save/store.ts`, `src/ui/app.ts`, `src/ui/start.ts`, `src/ui/pause.ts`, `src/ui/words.ts`, `src/game/play.ts`, `src/game/picture.ts`, `index.html`; tests `tests/unit/camera.test.ts`, `tests/unit/store.test.ts`, `tests/browser/game.cjs`.

**Produces:** `type View = 'tv' | 'drone'` in `src/config/camera.ts`; `Settings.view: View` (default `tv`); `MatchCamera.view: View` (settable); mode `'drone'`; `Play.view(v: View): void`; `markers.wide: boolean`; config `cameras.droneUp 27, droneBack 21, droneAcross 0.55, droneFov 40`.

- [ ] Tests: in drone view the mode is `drone` in open play, rucks, scrums, lineouts, restarts and tries, and unchanged at shots at goal and at the end of a half; the ball stays within the picture for a whole recorded match; at 915 × 412 at least 45 m by 35 m of turf around the ball is seen; the eye never leaves the seats' inner edge; changing the view cuts; old saves without `view` load as `tv`.
- [ ] Build, look at it at 915 × 412 and 740 × 360, count draw calls and triangles.
- [ ] Commit `feat(touchline27): drone view`.

### Task 3: The referee's signals

**Files:** `pipeline/moves/signals.ts` (new), `pipeline/moves/pack.ts`, `src/anim/moves.ts`, `assets/moves.bin`; tests `tests/unit/moves-signals.test.ts` (new).

**Produces:** `MOVE_IDS.referee = ['whistle', 'awardL', 'awardR', 'signalTry', 'signalTmo', 'noOffence']`, all `part: 'upper'`, with marks `up` (when the signal stands) and `down` (when it begins to end).

- [ ] Tests: `awardR` has the right palm more than 0.5 m to the right of the chest and above the shoulder between `up` and `down`, `awardL` is its mirror; `signalTry` has a palm more than 0.45 m above the head joint; `signalTmo` moves both palms round a box at least 0.35 m wide and 0.25 m high; `noOffence` crosses the forearms and ends with palms more than 0.9 m apart; `whistle` has the right palm within 0.18 m of the mouth; all other moves are byte for byte what they were.
- [ ] Commit `feat(touchline27): referee signals`.

### Task 4: The referee on the pitch

**Files:** `src/game/referee.ts` (new), `src/config/referee.ts` (new), `src/game/director.ts`, `src/game/picture.ts`, `src/game/looks.ts`, `src/game/ground.ts` or `src/ui/app.ts` (room for one more body), `src/render/kits.ts`, `src/render/textures.ts`, `src/render/players.ts`, `src/render/playerMaterial.ts`; tests `tests/unit/referee.test.ts` (new), `tests/unit/kits.test.ts`, `tests/unit/director.test.ts`.

**Produces:** `createReferee(): Referee` with `update(state, events, dt, agents, moved)`, `readonly x, z, heading`, `signal: MoveId | null`; `spotFor(state, out)`: where the referee should stand; `refereeKit(kits: readonly [Kit, Kit]): Kit`; `PlayerLook.team: 0 | 1 | 2`, `number: 0` for none; `createDirector(animator, players = animator.count)`.

- [ ] Tests: within 4 to 14 m of the ball in open play once they have had 3 s; never faster than 8 m/s apart from cuts; never closer than 0.5 m to anybody who stands, over whole matches of both formats; inside the playing area plus 2 m; signals: `awardR`/`awardL` towards the side that attacks that way as the referee faces, `signalTry` within 1 s of a try, `whistle` at every stoppage; the kit differs from both sides for all 114 × 113 pairings by `differ`; the digest of a match is the same with and without a picture.
- [ ] Look at it in play, at a ruck, scrum, lineout, kick-off, conversion and penalty.
- [ ] Commit `feat(touchline27): a referee on the pitch`.

### Task 5: High tackles and reviews in the rules

**Files:** `src/config/tmo.ts` (new), `src/sim/review.ts` (new), `src/sim/types.ts`, `src/sim/tackling.ts`, `src/sim/ruck.ts`, `src/sim/restarts.ts`, `src/sim/penalty.ts`, `src/sim/buttons.ts`, `src/sim/match.ts`, `src/dev/season.ts`; tests `tests/unit/sim/review.test.ts` (new), seasons.

**Produces:**
```ts
type Offence = 'holdingOn' | 'highTackle';
type Question = 'highTackle' | 'grounding' | 'holdingOn';
interface Review { what: Question; player: number; other: number; team: Team; x: number; z: number; at: number; upheld: boolean; time: number; told: boolean }
// MatchState: foul: { tackler; carrier; high: boolean; at: number; x; z; in: number } | null; review: Review | null; reviewed: number (state.time after the last one)
// Phase 'review'. ButtonId 'skipReview' on `main`.
// SimEvent: { type: 'review', what, player, other } | { type: 'verdict', what, upheld, team, player }; 'hit' gains high: boolean; 'penalty'.why: Offence
// config/tmo.ts: tmo (chances, apart, call, verdict), SHOTS: Record<Question, readonly Shot[]>, playbackOf(what, t): { shot, time, frozen, speed, share } , lengthOf(what): number
// sim/review.ts: stageOf(review): 'call' | 'replay' | 'verdict'; replayTime(review): number; ask(state, …): boolean; stepReview(state); skipReview(state)
```

- [ ] Tests, with chances forced through the seed or a hook in the test's own state: a high tackle is called 0.9 s after the hit and leads to call, replay, verdict and a penalty at the mark to the other side, with `conceded` counted; a clean one leads to a scrum to the side that had it; a try review ends in a try worth 5 or in a goal-line drop-out; holding on both ways; Skip at every stage; one press skips only once; the clock stands still; at time up a guilty review still gives the penalty and an innocent one never starts; a score by the fouled side forgets the foul; at least `tmo.apart` seconds between reviews; Sevens penalties by tap, touch and posts all go on.
- [ ] Seasons of both formats at every level: tries, points and share of wins within what the season tests allow; reviews for each match as in the spec.
- [ ] Commit `feat(touchline27): high tackles and TMO reviews in the rules`.

### Task 6: A tackle that is high

**Files:** `src/anim/pairs.ts`, `src/anim/animator.ts`, `src/game/director.ts`; tests `tests/unit/tackles.test.ts`.

**Produces:** `animator.hit(carrier, tackler, id, age, high = false)`: with `high`, both hands go to the neck and shoulders.

- [ ] Tests: 0.15 to 0.3 s after a high `hitFrontChest` and `hitBehindChest` at least one of the tackler's palms or forearms is within 0.12 m of the carrier's head or neck capsule and higher than the carrier's shoulders less 0.1 m, for all build pairs; without `high` never above the shoulders; overlap stays under the limits of the other tackles.
- [ ] Commit `feat(touchline27): high tackles look high`.

### Task 7: Footage, replay and its cameras

**Files:** `src/game/footage.ts` (new), `src/render/replayCamera.ts` (new), `src/render/matchView.ts`, `src/render/groundShadows.ts`, `src/render/levels.ts` if needed, `src/render/matchCamera.ts`, `src/game/picture.ts`; tests `tests/unit/footage.test.ts`, `tests/unit/replayCamera.test.ts` (new).

**Consumes:** `playbackOf`, `stageOf`, `state.review`.

**Produces:** `interface Posed { readonly count: number; readonly pose: Float32Array; jointWorld(agent, bone, out): void }`; `createFootage(count): Footage` with `keep(time, animator, levels, ball, cut)`, `covers(time): boolean`, `show(time): boolean`, `still: Posed`, `levels`, `ball`; `replayShot(shot, review, footage, plan, out)`; camera mode `'referee'` for the call and the decision.

- [ ] Tests: what is shown at a kept moment is what was drawn, and in between lies between; a cut is never crossed; keeping goes on until the replay starts and stops until it is over; one block under 20 MB for 31 bodies; the camera stays out of the seats and off everybody's body, and at the frozen frame nobody stands between it and the point that matters; nobody is drawn sharper than they were worked out.
- [ ] Look at every shot of the three questions in both formats and mend what looks wrong.
- [ ] Commit `feat(touchline27): replays`.

### Task 8: The TMO on the display, and its sounds

**Files:** `src/ui/tmo.ts` (new), `src/ui/hud.ts`, `src/ui/input.ts`, `index.html`, `src/audio/mixer.ts`, `src/haptics.ts`, `src/game/play.ts`; tests `tests/unit/hud.test.ts`, `tests/browser/tmo.cjs` (new).

**Produces:** `createTmo(root): { update(match): void; dispose(): void }`, `wordsFor(review, match): { title, more }`.

- [ ] Tests: words for every question and decision, with the names of the players; the frame shows angle, speed and place in the replay; it is gone after the decision; nothing overlaps at 915 × 412 and 740 × 360; Skip works by thumb and by keyboard; pause in the middle and on again; graphics lost in the middle and on again.
- [ ] Commit `feat(touchline27): the TMO on screen`.

### Task 9: Version 0.5.0

- [ ] All unit tests, `tsc`, all browser checks, judges of both formats with the referee, budgets in both views and in a replay, seasons.
- [ ] One fresh reviewer over the whole branch from `a522b49`, one pass of fixes.
- [ ] Version 0.5.0, code 7, README, decisions document, main spec's tables, film for the owner (skip pass, drone, referee, a TMO review), APK checks, push, description of the pull request.
