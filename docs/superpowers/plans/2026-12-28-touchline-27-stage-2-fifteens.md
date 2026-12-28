# Touchline Rugby 27 · Stage 2 Fifteens Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fifteen-a-side in the same app: 30 players, scrums of eight, full lineouts, penalties, goal kicks from a tee, drop goals and 50:22, chosen on the start screen next to Sevens.

**Architecture:** One simulation plays both formats. What differs is data: a `Laws` record per format, formations by shirt, and places for set pieces. The director, camera and display read the same state as before and learn the new phases. Sevens must play exactly as it does now.

**Tech Stack:** As before. No new packages.

**Spec:** `docs/superpowers/specs/2026-12-27-touchline-rugby-27-design.md`, sections 5, 7 (above all 7.2a), 8 and 10.

**Order:** rules first (Tasks 1–7), so that whole matches can be played in the overhead view, then movement (8–9), picture and controls (10–12), and the app (13–14).

## Global Constraints

- The game lives in `touchline27/`. All paths are relative to it. Run all commands from it.
- WebGL 2 only. Offline, **no Android permissions**. App ID `game.touchline.rugby27`, minimum API 26, target 36, landscape. This build is version 0.3.0, code 4, signed with the stage 0 key.
- Budgets, now with 30 players in a real match: ≤ 120 draw calls and ≤ 600,000 triangles with shadows, ≤ 200 MB textures, ≤ 5 ms per frame for simulation, animation and physics, ≤ 6 physics falls, < 20 MB memory growth over a 14-minute match, APK ≤ 80 MB, cold start ≤ 8 s.
- **Sevens does not change.** Forty Sevens matches, 20 by the computer and 20 by the bot, end with every player and the ball where they did at commit `260d55c`. Checked at the end of each of Tasks 1–7.
- `src/sim/` imports only from `sim`, `config` and `core`. No `Math.random`, `Date`, DOM or Three.js there. Frame loops allocate nothing. Numbers a designer may tune live in `src/config/`.
- The repository is public: no real player names, no owner details, no keys. Real names stay in the git-ignored `names.local.json`.
- Functions used in a test but not listed under **Produces** are test helpers.

## Review Focus

1. **Time runs out at a penalty:** it is still taken, the lineout after a kick to touch is still thrown, and any other stoppage ends the half. *(Task 5)*
2. **Two thumbs on two of the penalty buttons,** or a tap that was meant for the button before it: one choice counts, and never one that was not on screen for 0.45 s. *(Tasks 5, 11)*
3. **Set pieces in the corners:** thirty people stand on the pitch, nobody inside anybody, and the ball comes out. *(Tasks 3, 4)*
4. **A call or the lock button during a shot clock, a drop-goal pointer or a set-piece pointer:** time stands still, and nothing fires on the way back. *(Task 11)*
5. **Settings saved by 0.2.1** have no format, and 14 minutes is a length that Fifteens does not offer: the game starts in Sevens with the old choices, and each format remembers its own length. *(Task 12)*

## File Structure

| Path | Responsibility |
| --- | --- |
| `src/config/laws.ts` | What differs between Sevens and Fifteens |
| `src/sim/places.ts` | Where everybody stands for kicks, taps, penalties and shots, by shirt |
| `src/sim/contest.ts` | The timed tap of a scrum or lineout, and who wins it |
| `src/sim/{setPieces,restarts,scoring,ruck,taking,passing,kicking}.ts` | Extended |
| `src/sim/penalty.ts` | Choosing and taking a penalty |
| `src/sim/dropGoal.ts` | The pointer of a drop goal |
| `src/sim/ai/{attack,defence,kicker}.ts` | Pods of forwards, a back three, kicks for ground |
| `src/core/holds.ts`, `pipeline/moves/holds.ts` | Places and moves of the pack and the line |
| `src/game/director.ts`, `src/render/matchCamera.ts`, `src/ui/{hud,input,start,fullTime}.ts`, `src/save/store.ts` | Show it and let it be played |

---

### Task 1: Two formats

**Files:**
- Create: `src/config/laws.ts`, `src/sim/places.ts`
- Modify: `src/sim/{types,match,flow,restarts,setPieces,scoring,ruck,squads}.ts`, `src/sim/ai/defence.ts`, `src/dev/{season,bot}.ts`, `pipeline/names.ts`
- Test: `tests/unit/sim/fifteens.test.ts`, `tests/unit/names.test.ts`

**Interfaces:**
- Produces:
  - `type Format = 'sevens' | 'fifteens'`; `interface Laws { perSide: 7 | 15; minutes: readonly number[]; usual: number; ruckFrom: number; ruckLimit: number; shotTime: number; scorersKickOff: boolean; tee: boolean; full: boolean }` (`full` switches on everything in section 7.2a); `LAWS: Readonly<Record<Format, Readonly<Laws>>>`
  - `MatchSetup.format?: Format` (absent is Sevens), `MatchSetup.minutes: number`
  - `lawsOf(state): Laws`, `shirt(state, team, n): PlayerState` in `flow.ts`, for shirt numbers 1–15 or 9–15
  - `squadOf(nation, format?, sheets?): SquadPlayer[]`, 7 or 15 long
  - `KICKS, RECEIVES, TAPS, AWAITS, WATCH: Record<Format, Places>` in `places.ts`

Values: Sevens as now. Fifteens `perSide` 15, `minutes` 1, 2, 3, 5, 10, 20, 40, 80, `usual` 80, `ruckFrom` 2.55, `ruckLimit` 3.4, `shotTime` 60. Builds by shirt 1–8: 0, 1, 0, 2, 2, 1, 1, 3, and 9–15 as in Sevens except 12 → 3 and 13 → 3, 14 → 5.

- [ ] **Step 1: Write the failing tests**

```ts
test('fifteen a side, shirts 1 to 15 in order, everybody on the pitch and nobody on top of anybody', () => { const m = xv(); expect(m.state.players.map(p => p.shirt)).toEqual([...UP_TO_15, ...UP_TO_15]); expect(crammed(m)).toEqual([]); });
test('forwards are slower and tackle better than wings', () => { const [prop, , , , , , , , , , wing] = squadOf('RSA', 'fifteens'); expect(prop.pace).toBeLessThan(wing.pace - 15); expect(prop.tackle).toBeGreaterThan(wing.tackle); });
test('the side that conceded kicks off in Fifteens, the scorers in Sevens', () => expect([afterTry('fifteens'), afterTry('sevens')]).toEqual([1, 0]));
test('a ruck is decided no sooner than 2.55 s', () => expect(firstRuckWon('fifteens')).toBeGreaterThanOrEqual(2.55));
test('a conversion may take 60 s', () => expect(conversionRunsOut('fifteens')).toBeCloseTo(60, 1));
test.each([1, 2, 3])('match %i of two minutes comes to an end', seed => expect(() => checkInvariants(createMatch(AUTO_XV(seed)))).not.toThrow());
test('two players of one name get their first letter', () => expect(readSheets(TWO_OF_ONE_NAME).AAA.slice(3, 5)).toEqual(['S. MOLINA', 'J. MOLINA']));
test('fifteen made-up names a side, all different', () => { for (const n of ['RSA', 'NZL'] as const) expect(new Set(squadOf(n, 'fifteens', null).map(p => p.name)).size).toBe(15); });
```

- [ ] **Step 2:** `npx vitest run tests/unit/sim/fifteens.test.ts tests/unit/names.test.ts` — Expected: FAIL, `format` and the third argument are unknown.
- [ ] **Step 3:** Before any change, store what Sevens does at `260d55c`: a hash over the rounded place of everybody, the ball and the score at every 60th step, for seeds 1–20 of 2 minutes by the computer and 1–20 with `bot`. Keep the script and its output outside the repository.
- [ ] **Step 4:** Implement. Replace every `rules.perSide` in `src/`. A place in a formation is found by shirt.
- [ ] **Step 5:** Run the tests above, `npm test` and the Sevens comparison. Expected: PASS, and forty equal hashes.
- [ ] **Step 6:** Commit: `feat: a match can have fifteen a side`

---

### Task 2: How fifteen people play

**Files:**
- Modify: `src/sim/ai/{attack,defence,kicker,think}.ts`, `src/config/play.ts`
- Test: `tests/unit/sim/ai-fifteens.test.ts`

**Interfaces:**
- Consumes: `lawsOf`, `shirt`
- Produces: config `shapes: { podApart, podFrom, podBehind, backsApart, backsFrom, backsBehind, backsDeeper, sweepsXV, wingDrops, shortMatch }`; `backThree(state, team): readonly number[]` in `defence.ts`

In attack, forwards who are free stand in pods near the ball, `podApart` 2.6 m apart from `podFrom` 5 m to its sides and `podBehind` 2 m behind it. Backs stand outside and behind them, `backsApart` 8.5 m, `backsFrom` 9 m, `backsBehind` 5 m. In defence shirt 15 stays 20 m behind the ball and the wing further from it 12 m, as long as the ball is more than 30 m from their line. The line is as wide as the pitch allows. From the own half a side that has had two phases without gaining 5 m kicks for ground, one decision in four, by shirt 9, 10 or 15.

- [ ] **Step 1: Write the failing tests**

```ts
test('forwards are nearer to the ball than backs, and backs are deeper', () => { const s = shapeInAttack(); expect(s.forwards.aside).toBeLessThan(s.backs.aside - 5); expect(s.backs.behind).toBeGreaterThan(s.forwards.behind + 2); });
test('thirteen defenders cover the pitch from side to side with no gap over 9 m', () => expect(widestGap()).toBeLessThan(9));
test('two stay back for a kick, and only one near their own line', () => expect([staysBack(-10), staysBack(35)]).toEqual([2, 1]));
test('a kick for ground comes down in the field', () => expect(kicksForGround().out).toBeLessThan(0.3));
test('with 10 minutes or less in all they come up slower', () => expect(lineSpeed(10) / lineSpeed(20)).toBeCloseTo(0.85, 1));
test('thirty who think cost less than 0.6 ms a step', () => expect(stepCost()).toBeLessThan(0.6));
```

- [ ] **Step 2:** Run. Expected: FAIL, forwards and backs mix.
- [ ] **Step 3:** Implement, with the Sevens shape unchanged.
- [ ] **Step 4:** Run the tests, `npm test`, the Sevens comparison, and `npm run season -- --format fifteens --matches 40`, which at this point may be outside its limits but has to finish. Look at one match in the overhead view, `?scene=board&format=fifteens&auto=1`.
- [ ] **Step 5:** Commit: `feat: pods, a back line and a back three`

---

### Task 3: Scrums of eight and full lineouts, by the rules

**Files:**
- Create: `src/sim/contest.ts`
- Modify: `src/core/holds.ts`, `src/sim/{setPieces,buttons,types}.ts`, `src/config/play.ts`
- Test: `tests/unit/sim/contest.test.ts`

**Interfaces:**
- Consumes: `shirt`, `lawsOf`
- Produces:
  - `HOLDS.pack` (16 places: front row, locks, flankers, number eight, first team first), `HOLDS.lineFront`, `HOLDS.lineMiddle` (16 places: thrower or marker, then seven in the line)
  - `SetPiece.contest: Contest | null`, `interface Contest { /** When the user tapped, −1 before. */ at: number; well: boolean; decided: boolean }`; `SetPiece.places: 'scrum' | 'lineout' | 'pack' | 'lineFront' | 'lineMiddle'`; `SetPiece.winner: Team | null` until it is decided; `SetPiece.push: number` metres the pack has gone
  - `tapContest(state): boolean`, `canTap(state): boolean`, `pointerOf(piece): number` from −1 to 1 and 0 at 1.28 s, `GREEN: number` half the width of the band in the same measure
  - `ButtonId` gains `drive` and `jump`. Event `{ type: 'contest'; team: Team; well: boolean }`
  - config `fullPieces` with the times and shares of section 7.2a

- [ ] **Step 1: Write the failing tests**

```ts
test.each([[0.93, false], [0.95, true], [1.28, true], [1.61, true], [1.63, false]])('a tap at %f s is well timed: %s', (at, well) => expect(tapAt('scrum', at).well).toBe(well));
test('only the first tap counts', () => expect(tapTwice(0.4, 1.28).well).toBe(false));
test.each([['scrum', true, 'well', 0.98], ['scrum', true, 'none', 0.90], ['scrum', true, 'badly', 0.78], ['scrum', false, 'well', 0.40], ['lineout', true, 'none', 0.85], ['lineout', false, 'well', 0.45]] as const)
  ('%s, own ball %s, timed %s: the user wins %f of them on Medium', (kind, own, timing, share) => expect(wins(kind, own, timing)).toBeCloseTo(share, 1.5));
test('Expert takes 6 points, Easy gives 3', () => { expect(wins('scrum', false, 'well', 'expert')).toBeCloseTo(0.34, 1.5); expect(wins('scrum', false, 'well', 'easy')).toBeCloseTo(0.43, 1.5); });
test('the ball is out at 3.2 s from a scrum and at 2.9 s from a lineout, in the hands of the winner\'s shirt 9', () => expect([outOf('scrum'), outOf('lineout')]).toEqual([{ at: 3.2, shirt: 9 }, { at: 2.9, shirt: 9 }]));
test('the backs stand 5 m behind a scrum and 10 m from a lineout', () => expect(backsOff()).toEqual({ scrum: true, lineout: true }));
test.each(CORNERS)('near %s everybody stands on the pitch and nobody inside anybody', where => expect(crammed(pieceAt(where))).toEqual([]));
```

- [ ] **Step 2:** Run. Expected: FAIL, no `contest`.
- [ ] **Step 3:** Implement. The winner is drawn once, at 1.65 s. The ball follows the timeline of section 7.2a and has not yet turned towards either side before that. The pack that wins goes forward 0.4 m, 1.0 m if well timed.
- [ ] **Step 4:** Run the tests, `npm test`, the Sevens comparison.
- [ ] **Step 5:** Commit: `feat: scrums of eight and lineouts of seven with a timed tap`

---

### Task 4: Laws of the full game

**Files:**
- Modify: `src/sim/{restarts,kicking,taking,passing,tackling,scoring,types,places}.ts`, `src/config/rules.ts`, `src/config/play.ts`
- Test: `tests/unit/sim/laws.test.ts`

**Interfaces:**
- Produces: `PieceKind` and `Restart['kind']` gain `goalDropOut`; `Stoppage` gains `heldUp`, `knockOn`; `Kick.half: boolean` (from the own half, won there); `state.broughtHalf: boolean`; events `{ type: 'knockOn'; player: number; in: number }`, `{ type: 'heldUp'; player: number }`, `{ type: 'fiftyTwentyTwo'; team: Team }`; config `errors: { near: 1.5, drops: 0.06, heldUp: 0.25, falls: 0.7 }`

- [ ] **Step 1: Write the failing tests**

```ts
test.each([[[1, true, 'open'], 0], [[0, true, 'open'], 1], [[1, false, 'open'], 1], [[1, true, 'restart'], 1]] as const)
  ('from the own half, bounces, won there, kind %j: thrown in by side %i', (kick, team) => expect(fiftyTwentyTwo(...kick)).toBe(team));
test('a kick-off that does not go 10 m gives a scrum on halfway to the others', () => expect(shortKickOff()).toEqual({ phase: 'scrum', team: 1, x: 0, z: 0 }));
test('a drop-out that goes wrong gives a scrum on that line, 5 m out at the goal line', () => expect([badDropOut(22), badDropOut(0)]).toEqual([28, 45]));
test('the defence grounds an attacking kick: drop-out from the goal line', () => expect(groundedInGoal()).toEqual({ kind: 'goalDropOut', z: 50 }));
test('one in four who are wrapped up on their feet over the line are held up, and nobody in Sevens', () => { expect(heldUpShare('fifteens')).toBeCloseTo(0.25, 1); expect(heldUpShare('sevens')).toBe(0); });
test('nobody who is on the way to ground or dives is held up', () => expect(heldUpOnTheGround()).toBe(0));
test.each([[1.0, 0.06], [2.5, 0]])('with an opponent %f m away %f of all passes are dropped', (far, share) => expect(droppedShare(far)).toBeCloseTo(share, 1.7));
test('a dropped ball falls forwards, and 0.7 s later there is a scrum to the others where it was dropped', () => expect(knockOn()).toMatchObject({ forwards: true, phase: 'scrum', attacking: 1 }));
test('dropped in the in-goal that they attack: goal line drop-out', () => expect(knockOnInGoal()).toBe('goalDropOut'));
```

- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement, all of it behind `lawsOf(state).full`.
- [ ] **Step 4:** Run the tests, `npm test`, the Sevens comparison.
- [ ] **Step 5:** Commit: `feat: 50:22, held up, knock-on and the goal line drop-out`

---

### Task 5: Penalties and goal kicks

**Files:**
- Create: `src/sim/penalty.ts`
- Modify: `src/sim/{ruck,scoring,restarts,buttons,types,flow,places}.ts`, `src/sim/ai/kicker.ts`, `src/config/play.ts`
- Test: `tests/unit/sim/penalty.test.ts`

**Interfaces:**
- Consumes: `goOnWith`, `endPlay`, `meterOf`, `startGoalKick`
- Produces:
  - `Phase` gains `penalty` and `shot`; `PieceKind` gains `penalty`, `penaltyTap`, `penaltyTouch`, `shot`
  - `state.penalty: { team: Team; x: number; z: number; left: number } | null`; `type Choice = 'tap' | 'touch' | 'posts'`; `choose(state, choice): boolean`; `canChoose(state, team, choice): boolean`
  - `state.shot: { team: Team; kicker: number; x: number; z: number; points: 2 | 3 } | null` for conversions and penalty goals in both formats; `meterOf(x, goal, t, ahead?)` where `ahead` is metres from halfway towards the posts, absent for conversions
  - `ButtonId` gains `penaltyTap`, `penaltyTouch`, `penaltyPosts`, `shoot`; `StatName` gains `penalties` (goals) and `conceded`; events `{ type: 'penalty'; team: Team; why: 'holdingOn'; player: number }`, `{ type: 'shot'; player: number; good: boolean; points: 3 }`
  - `endPlay` leaves a penalty and the lineout after it alone

- [ ] **Step 1: Write the failing tests**

```ts
test('a defender on the ball before any support wins a penalty 45% of the time, and never once support is there', () => { expect(holdingOn({ support: false })).toBeCloseTo(0.45, 1); expect(holdingOn({ support: true })).toBe(0); });
test('three buttons, Posts only within 55 m, and none of them in the first 0.45 s', () => expect([penaltyButtons({ far: 40 }), penaltyButtons({ far: 60 }), penaltyButtons({ far: 40, after: 0.2 })]).toEqual([['penaltyTap', 'penaltyTouch', 'penaltyPosts'], ['penaltyTap', 'penaltyTouch'], []]));
test('two at once is one choice', () => expect(pressBoth('left', 'right')).toHaveLength(1));
test('after 30 s the game chooses: Posts within 40 m, else Touch', () => expect([leftAlone(35), leftAlone(50)]).toEqual(['shot', 'penaltyTouch']));
test('Touch finds the line further on, and the same side throws', () => { const t = toTouch({ z: 10 }); expect(t.gain).toBeGreaterThan(20); expect(t.gain).toBeLessThan(40); expect(t.throws).toBe(0); });
test('near the goal line it goes out at 5 m', () => expect(toTouch({ z: -40 }).z).toBeCloseTo(-45, 0));
test('Tap starts at the mark with shirt 9', () => expect(tapped()).toMatchObject({ phase: 'open', shirt: 9 }));
test('Posts is worth 3, the other side kicks off', () => expect(shotAtGoal('good')).toMatchObject({ score: [3, 0], next: 'kickOff', by: 1 }));
test('wide: 22 m drop-out', () => expect(shotAtGoal('wide')).toMatchObject({ score: [0, 0], next: 'dropOut', by: 1 }));
test('no kick within 60 s: a scrum to the others', () => expect(shotAtGoal('late')).toMatchObject({ next: 'scrum', by: 1 }));
test('the further out, the harder', () => expect(meterOf(0, 90, 0, 20).spread / meterOf(0, 90, 0).spread).toBeCloseTo((4.12 + 0.85) / 4.12, 5));
test.each([['penalty', 'penalty'], ['lineout after it', 'lineout'], ['knock-on', 'halfTime']])('time is up at a %s: %s', (what, phase) => expect(timeIsUpAt(what)).toBe(phase));
test('the computer takes the points it needs near the end', () => expect([chosenBy1({ far: 30, behind: 2, left: 60 }), chosenBy1({ far: 30, behind: 5, left: 60 })]).toEqual(['posts', 'touch']));
```

- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement. `state.shot` takes over what `state.scored` did for conversions. In Fifteens the kicker uses `placeKick`, in Sevens `dropKick`.
- [ ] **Step 4:** Run the tests, `npm test`, the Sevens comparison.
- [ ] **Step 5:** Commit: `feat: penalties, and kicks at goal from a tee`

---

### Task 6: Drop goals and Kick out

**Files:**
- Create: `src/sim/dropGoal.ts`
- Modify: `src/sim/{buttons,kicking,scoring,restarts,types}.ts`, `src/sim/ai/{attack,kicker}.ts`, `src/config/play.ts`
- Test: `tests/unit/sim/dropGoal.test.ts`

**Interfaces:**
- Produces: `state.aiming: { player: number; left: number } | null`; `canDrop(state, team): boolean`; `startAim(state): void`; `shootDrop(state): void`; `stepAim(state): void`; `ButtonId` gains `dropGoal`, `shootDrop`, `kickOut`; event `{ type: 'dropGoal'; player: number; good: boolean }`; `StatName` gains `dropGoals`

- [ ] **Step 1: Write the failing tests**

```ts
test.each([[43, false], [41, true], [6, true], [4, false]])('%i m out: on offer %s', (out, on) => expect(offered({ out })).toBe(on));
test('never in Sevens', () => expect(offered({ out: 20, format: 'sevens' })).toBe(false));
test('the pointer runs for 3.5 s while play goes on, then the button is back', () => expect(aimOut()).toMatchObject({ seconds: 3.5, moved: true, button: 'dropGoal' }));
test('over: 3 points and the others kick off', () => expect(dropped('good')).toMatchObject({ score: [3, 0], next: 'kickOff', by: 1 }));
test('wide: 22 m drop-out', () => expect(dropped('wide')).toMatchObject({ score: [0, 0], next: 'dropOut', by: 1 }));
test('tackled while aiming or before the boot: no kick', () => expect([tackledAt('aiming'), tackledAt('runUp')]).toEqual(['tackle', 'tackle']));
test('a pass ends the aiming', () => expect(passWhileAiming().state.aiming).toBeNull());
test('Kick out finds touch from anywhere, in both formats, and the match is over', () => { for (const f of FORMATS) for (const x of [-30, 0, 30]) expect(kickOut(f, x)).toBe('fullTime'); });
test('without the stick back, or before time is up, Kick is Kick', () => expect([mainButton({ back: false, late: true }), mainButton({ back: true, late: false })]).toEqual(['kick', 'kick']));
test('the computer drops for goal when three points win it in the last two minutes', () => expect(dropsWhen({ behind: 2, left: 60 })).toBeGreaterThan(0.5));
```

- [ ] **Step 2:** Run. Expected: FAIL. **Step 3:** Implement. The button sits on `read`, which a carrier does not use.
- [ ] **Step 4:** Run the tests, `npm test`, the Sevens comparison. **Step 5:** Commit: `feat: drop goals, and a kick that ends the match`

---

### Task 7: Seasons of Fifteens

**Files:**
- Modify: `src/dev/{season,bot,board}.ts`, `scripts/season.ts`, `src/config/{play,skill}.ts`
- Test: `tests/unit/sim/season.test.ts`

**Interfaces:**
- Produces: `playSeason` counts `lineouts, scrums, penalties, penaltyGoals, dropGoals, knockOns, heldUp`; `shapeOf(all, format)`; `FAIR` per format; `npm run season -- --format fifteens --matches 200`; `bot` taps Drive and Jump, chooses at penalties, shoots and drops for goal

- [ ] **Step 1: Write the failing test:** `test('a season of Fifteens looks like rugby', () => { for (const l of shapeOf(XV_SEASON, 'fifteens')) expect(l.value, l.name).toBeWithin(l.min, l.max); })` over 8 matches of 20 minutes, scaled to 80, with the ranges of section 7.2a.
- [ ] **Step 2:** Run. Expected: FAIL on several lines.
- [ ] **Step 3:** Teach the bot. Tune config only, one line at a time, with a record of each change in the ledger. User win shares in 5-minute games stay within the same `FAIR` ranges as in Sevens.
- [ ] **Step 4:** `npm run season -- --format fifteens --matches 200` and `npm run season`. Expected: `Everything within the limits.` twice. `masher` ends 20 matches of Fifteens without a fault.
- [ ] **Step 5:** Commit: `feat: Fifteens in balance over 200 matches`

---

### Task 8: The pack

**Files:**
- Modify: `pipeline/moves/holds.ts`, `src/core/holds.ts`, `src/anim/{moves,pairs,animator}.ts`, `assets/moves.bin`
- Test: `tests/unit/moves-holds.test.ts`, `tests/unit/helpers/hold.ts`

**Interfaces:**
- Consumes: `HOLDS.pack` from Task 3, whose places this task settles
- Produces: moves `packBind`, `packDrive` (`self` left, `mirror` right, `partner` number eight). `Slot.grips` for every bound place. `worstOf('pack', …)`

- [ ] **Step 1: Write the failing tests:** `pack` joins `KINDS`, the low-with-flat-back test, the drive test and `MIXES` with `[0,1,0,2,2,1,1,3, 0,1,0,2,2,1,1,3]` and `[0,1,1,2,2,1,3,3, 1,1,0,2,2,3,1,1]`: hands within 5 cm of a body, bodies less than 4 cm in each other, at 0 and 0.6 m/s. Each lock's head is between prop and hooker. `test('sixteen in a scrum and fourteen who run fit the budget', () => expect(packCost()).toBeLessThan(3.5))`.
- [ ] **Step 2:** Run. Expected: FAIL, no such move.
- [ ] **Step 3:** Build the moves and search places and grips together over the mixes, as in stage 1A. The front row stays as it is.
- [ ] **Step 4:** Run. Look at it from the side and from behind, as pictures. **Step 5:** Commit: `feat: an eight-player pack that binds, sets and drives`

---

### Task 9: The line

**Files:**
- Modify: `pipeline/moves/holds.ts`, `src/core/holds.ts`, `assets/moves.bin`
- Test: `tests/unit/moves-holds.test.ts`

**Interfaces:**
- Produces: `HOLDS.lineFront`, `HOLDS.lineMiddle` settled, with a lifter in front of the jumper and one behind. `lineoutJump` gains nothing new unless the lifter in front needs a move of their own: then `lineoutLift`

- [ ] **Step 1: Write the failing tests:** both join `KINDS` and `MIXES`: four lifters' hands on the jumpers from 0.22 s to 1.48 s into the jump, bodies less than 4 cm in each other, rows 1 m apart, the jumper's hands above 3 m at the catch.
- [ ] **Step 2:** Run, expected FAIL. **Step 3:** Settle places and moves. **Step 4:** Run, look at pictures. **Step 5:** Commit: `feat: jumpers lifted by two`

---

### Task 10: Thirty players in the picture

**Files:**
- Modify: `src/game/{director,commands,ground,looks,picture}.ts`, `src/render/{matchCamera,markers,wear}.ts`, `src/dev/judge.ts`, `scripts/judge.ts`
- Test: `tests/unit/director.test.ts`, `tests/unit/camera.test.ts`, `tests/unit/judge.test.ts`

**Interfaces:**
- Consumes: everything the rules now say
- Produces: `createGround(…, { players })`; `npm run judge -- --format fifteens`; a tee and `placeKick` in goal kicks; `CameraMode` gains `scrum` and `line`

- [ ] **Step 1: Write the failing tests:** the director answers every new event (`verdict.unhandled` is empty over a match with each of them); the pack binds by 1.0 s and drives from 1.28 s; both pods jump at 1.28 s and the ball is in the winner's hands within 3 cm at 2.08 s; a dropped ball leaves the hands without a jump; boot meets the ball on the tee within 2 cm; at a scrum all 16 are in the picture and at a lineout both pods and the thrower; behind a place kick the posts and the ball are.
- [ ] **Step 2:** Run, expected FAIL. **Step 3:** Implement.
- [ ] **Step 4:** `npm run judge -- --format fifteens --matches 24` and `npm run judge -- --matches 24`. Expected: `Everything within the limits.` twice.
- [ ] **Step 5:** Commit: `feat: Fifteens on screen`

---

### Task 11: Buttons, pointers and words

**Files:**
- Modify: `src/ui/{hud,input,fullTime,theme}.ts`, `src/audio/mixer.ts`, `src/haptics.ts`, `src/world/reactions.ts`
- Test: `tests/unit/hud.test.ts`, `tests/browser/{touch,thumbs,game}.cjs`

**Interfaces:**
- Produces: labels Drive, Jump, Tap, Touch, Posts, Drop goal, Shoot, Kick out. Key G is `read`, like F. The meter shows a set piece's pointer, a drop goal's and a shot's

- [ ] **Step 1: Write the failing tests:** the status line and prompt of every new phase; calls `Penalty|Holding on`, `Knock-on`, `Held up`, `50:22`, `Drop goal`, `Penalty goal`; the meter's green band is as wide as `GREEN` says; full time shows penalty goals and drop goals only in Fifteens; in the browser, two thumbs on Tap and Posts make one choice, and a hidden page during each pointer stops it and nothing fires on the way back.
- [ ] **Step 2:** Run, expected FAIL. **Step 3:** Implement, in the style of the display that is there.
- [ ] **Step 4:** Run. Look at every new state at phone size. **Step 5:** Commit: `feat: set pieces, penalties and drop goals by touch`

---

### Task 12: Choosing Fifteens

**Files:**
- Modify: `src/save/store.ts`, `src/ui/{start,app,words}.ts`, `src/game/{play,room}.ts`, `src/bench/{runner,show,stage,app}.ts`
- Test: `tests/unit/store.test.ts`, `tests/browser/{game,bench,faults}.cjs`

**Interfaces:**
- Produces: `Settings.format: Format`, `Settings.minutesXV: number` next to `minutes`; the bench gains `Match, 30 players`

- [ ] **Step 1: Write the failing tests:** settings of 0.2.1 load as Sevens with their 14 minutes; a format has its own length and its own choices of it; damaged values fall back; in the browser a match of Fifteens starts from the start screen and ends, and then one of Sevens does without a reload.
- [ ] **Step 2:** Run, expected FAIL. **Step 3:** Implement. The stadium stays when only the format changes. **Step 4:** Run. **Step 5:** Commit: `feat: Sevens or Fifteens on the start screen`

---

### Task 13: Budgets with thirty

**Files:**
- Modify: whatever is over, first of all `src/render/levels.ts`, `src/game/director.ts`, `src/sim/ai/`
- Test: `tests/browser/match.cjs`, `tests/unit/budget.test.ts`

- [ ] **Step 1:** Extend `match.cjs` to both formats: draw calls, triangles, textures, memory growth, milliseconds. Run. Expected: the Fifteens columns are new, and some may be over.
- [ ] **Step 2:** Bring each within the budget, measured before and after. Movement near the ball is the last thing to give way.
- [ ] **Step 3:** Five shots in four weathers with 30 players. Look at all of them.
- [ ] **Step 4:** Commit: `perf: thirty players within the budget`

---

### Task 14: The app

**Files:**
- Modify: `android/app/build.gradle`, `package.json`, `scripts/check-apk.sh`, `README.md`, `src/dev/films.ts`

- [ ] **Step 1:** Version 0.3.0, code 4. README: Fifteens, its controls, the season and judge commands.
- [ ] **Step 2:** Every check from section 10 for both formats: `npm test`, `npm run typecheck`, all of `tests/browser/`, season and judge for both, `check-apk.sh`, browser checks on the files inside the APK. Expected: all pass.
- [ ] **Step 3:** Films: a scrum, a lineout, a penalty goal, a drop goal, a minute of play. Watch them.
- [ ] **Step 4:** Commit, push, send the APK and the films.
