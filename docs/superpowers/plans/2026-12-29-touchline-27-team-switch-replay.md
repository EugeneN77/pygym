# Closer drone, switch button, team sheet and try replays: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Version 0.6.0 with a closer drone, a Switch button, team selection with reserves, and a close replay of every try.

**Architecture:** The rules get a button, a list of changes that wait for a stoppage, and a try that lasts until its replay is over. Squads become rosters: whoever has a place is one thing, the shirt they wear another. The replay machinery of the TMO learns a fourth subject. The display gets a team sheet, used before the match and from the pause menu.

**Tech Stack:** TypeScript 7.1, Three.js 0.188, vitest, Playwright, Gradle. Nothing new.

**Spec:** `docs/superpowers/specs/2026-12-29-touchline-27-team-switch-replay-design.md`

## Global Constraints

- `src/sim` imports only from sim, config and core: no `Math.random`, `Date`, DOM or Three.js. Numbers live in `src/config` through `defineConfig` with ranges.
- No allocation in frame loops. At most 120 draw calls, 600,000 triangles, 200 MB of textures, 5 ms a frame for rules, movement and physics.
- Everything one presses is at least 44 px at 915 × 412, and still fits or scrolls at 740 × 360.
- No real player names in the repository.
- A match's footage: one block of at most 26 MB.

## Review Focus

- **Reserves asked for at awkward moments**: before the first kick-off, during a review, a try replay or a conversion, at half-time, after the final whistle, for a player who has the ball or kicks next. The change happens once, at a stoppage, and the match goes on.
- **A kept team that no longer fits** (damaged storage, another format, a shirt twice): the default team, never a crash.
- **Skip pressed at any moment of a try replay**, also twice, also with time up or in sudden death: exactly one conversion or one end.
- **A try right after a set piece, or after the graphics were lost**: no standing picture, no replay of another moment, the match goes on.
- **Switch hammered while the ball changes hands or the only chaser is down**: control never goes to somebody who cannot move, or to the other side.

---

### Task 1: Closer drone

**Files:** `src/config/camera.ts`, `src/render/matchCamera.ts` if needed; tests `tests/unit/camera.test.ts`, `tests/browser/views.cjs`.

- [ ] Tests: in open play a standing player at the ball is at least 1.5 × as tall in the picture as with the old numbers (28 up, 21 back, 41°); at least 32 m across and 20 m of length are visible around the ball at 915 × 412; everything that the tests say has to fit still fits.
- [ ] Watch them fail, set `droneUp 17, droneBack 13, droneAhead 4, droneFov 41, droneAcross 0.85, droneShows 20, droneMore 13`, tune by picture.
- [ ] Commit `feat(touchline27): the drone hangs lower`.

### Task 2: Switch

**Files:** `src/sim/{types,buttons,selection,match}.ts`, `src/config/play.ts`, `src/ui/input.ts`, `src/dev/{board,bot}.ts`; tests `tests/unit/sim/control.test.ts`, `tests/unit/input.test.ts`, `tests/browser/thumbs.cjs`.

**Produces:** `ButtonId` gains `'switch'`; `nextChaser(state): number` and `takeOver(state): void` in `selection.ts`; `MatchState.kept: number`; `control.again = 0.8`, `control.keeps = 4`; `SHAPE_OF: Partial<Record<ButtonId, string>>` in `input.ts`.

- [ ] Tests: the slot `right` is `switch` in open play against us and nowhere else; a press selects the closest useful player; a press within 0.8 s stays; a press after that gives the second closest, and the next the closest again; whoever was picked is kept for 4 s against a sooner one, and not when they are down or offside, or we have the ball; `enabled` is false when nobody else can.
- [ ] Watch them fail, build, watch them pass. E presses it. Its shape is the plain one, not an arrow.
- [ ] Commit `feat(touchline27): switch to the closest chaser`.

### Task 3: A replay of every try, in the rules

**Files:** `src/config/tmo.ts`, `src/sim/{types,scoring,review,buttons,match}.ts`; tests `tests/unit/sim/scoring.test.ts`, `tests/unit/sim/review.test.ts`.

**Produces:** `type Subject = Question | 'try'`; `SHOTS.try`; `playbackOf`, `lengthOf` take a `Subject`; `Scored` gains `at: number` (when the ball is down), `by: number` (the nearest opponent), `shown: number` (seconds into the replay, −1 before it); `MatchState.placed: number` (when everybody was last put in place); `showing(state): Showing | null` in `review.ts` with `Showing { what: Subject; player; other; at; time }`; `skipReview`, `canSkip` cover it.

- [ ] Tests: after `rules.tryPause` a try goes on showing for `lengthOf('try')` and then the conversion; the clock stands; a try given by the TMO has none; a set piece shortly before starts it further in, never before `placed`; Skip ends it from 0.7 s on, twice does nothing more; in sudden death the end comes after it; one conversion each.
- [ ] Watch them fail, build, watch them pass. Seasons still within the limits.
- [ ] Commit `feat(touchline27): a try is shown again`.

### Task 4: The replay on screen

**Files:** `src/game/{footage,replay,picture,director}.ts`, `src/render/replayCamera.ts`, `src/config/replay.ts`, `src/ui/tmo.ts`, `src/ui/hud.ts`, `src/audio/mixer.ts`; tests `tests/unit/{footage,replay,tmo}.test.ts`, `tests/browser/tmo.cjs`.

- [ ] Tests: the film holds a try from its first moment to its last and is at most 26 MB; the first look goes along with the scorer and they fill at least a third of the height at every moment; it sees them from the front half, nobody hides them longer than a third of the time; the second look sees the ball go down; the strip says `Try`, who and for whom; the frame is on; no markers, no stick.
- [ ] Watch them fail, build, watch them pass. Judge by pictures of ten tries in both formats and both views.
- [ ] Commit `feat(touchline27): replays of tries from close by`.

### Task 5: Rosters and changes in the rules

**Files:** `src/sim/{types,squads,match,restarts}.ts`, `src/config/laws.ts`; tests `tests/unit/sim/squads.test.ts`, `tests/unit/sim/changes.test.ts`, `tests/unit/names.test.ts`.

**Produces:** `rosterOf(nation, format, sheets?): SquadPlayer[]` (run-on side first, then reserves); `squadOf(nation, format, sheets?, lineup?)`; `isLineup(format, lineup): boolean`; `usualLineup(format): number[]`; `positionOf(format, shirt): string`; `MatchSetup.lineup?: readonly number[]` (the shirt in each place, for the user's side); `Match.bench: readonly SquadPlayer[]`, `Match.swap(player: number, shirt: number): boolean`, `Match.keep(player: number): void`; `MatchState.changes: { player: number; on: SquadPlayer }[]`; event `{ type: 'substitute'; player: number; on: SquadPlayer; off: SquadPlayer }`.

- [ ] Tests: 8 and 5 reserves, every shirt once, names all different; a line-up puts people in places with their own ratings and shirts, while the rules go on asking for places; a broken line-up gives the usual one; a swap waits in open play and happens with the next set piece, at once while play stands; once each; whoever went off cannot come back; taking it back; two at once; the same match without swaps is the same match as before.
- [ ] Watch them fail, build, watch them pass.
- [ ] Commit `feat(touchline27): reserves`.

### Task 6: Reserves in the picture

**Files:** `src/game/{looks,picture}.ts`, `src/render/wear.ts`, `src/ui/hud.ts`; tests `tests/unit/variety.test.ts`, `tests/unit/hud.test.ts`, `tests/browser/players.cjs`.

- [ ] Tests: everybody on a roster has a look of their own, the same wherever they play; the number on the back is theirs; after a change the picture has the new one's build, face and number, clean; the display says `Reserve on`, who for whom, or how many.
- [ ] Watch them fail, build, watch them pass.
- [ ] Commit `feat(touchline27): reserves look like themselves`.

### Task 7: The team sheet

**Files:** `src/ui/lineup.ts` (new), `src/ui/{app,pause,cups,start}.ts`, `src/save/lineups.ts` (new), `index.html`; tests `tests/unit/store.test.ts`, `tests/browser/team.cjs` (new) and every check that starts a match.

**Produces:** `lineupScreen(...)`; `loadLineup(format, nation): number[] | null`, `saveLineup(format, nation, lineup | null)`; screen name `'lineup'`; `startMatch(page)` in `tests/browser/helpers.cjs`.

- [ ] Tests: kept by country and format, damage gives null; in the browser: Play shows it in single matches and tournaments, two taps swap, Kick off starts with them on the pitch, it is still so after reopening, Default team, the other side only to look at, Back; Pause, Reserves, a change that waits, is taken back, happens; 44 px, no overlap, at 915 × 412 and 740 × 360.
- [ ] Watch them fail, build, watch them pass. Look at pictures of every state.
- [ ] Commit `feat(touchline27): team sheet`.

### Task 8: Real reserves, version 0.6.0

**Files:** `pipeline/{names,sheets}.ts`, `README.md`, `android/app/build.gradle`, `android/check-apk.sh`, `package.json`, `package-lock.json`; test `tests/unit/{names,sheets}.test.ts`.

- [ ] Tests: a sheet of 23 becomes 23 plates, all different; one with fewer reserves leaves the rest to the positions.
- [ ] Fetch the reserves for the match records that the sheets come from, into git-ignored files.
- [ ] Final review, fix pass, whole suite, all browser checks, seasons, app, film, decisions, push.
