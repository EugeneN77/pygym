# Touchline Rugby 27 · Stage 3 · Countries and tournaments: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Any of 114 countries can play any other with its own flag, kit, strength and players' names, and twelve tournaments can be played, saved and won.

**Architecture:** One table in `src/config/nations.ts` holds all that is known about a country, and everything else asks it. A tournament is pure logic in `src/cup/` that replays itself from a seed and the user's own results, so that a save is a few numbers. The rules of a match only learn about a chosen opponent and extra time.

**Tech Stack:** TypeScript 7.1, Three.js 0.188, esbuild, vitest, Playwright with the preinstalled Chromium, sharp, flag-icons, Gradle.

**Spec:** `docs/superpowers/specs/2026-12-27-touchline-rugby-27-design.md`, sections 7.1, 7.5 and the appendix.

## Global Constraints

- The repository is public: no real player's name in anything that is committed. They live in the git-ignored `names.local.json` and `sheets.local.json`.
- `src/sim/` imports only from `sim`, `config` and `core`, and never uses `Math.random`, `Date`, the page or Three.js. `src/cup/` may import from `sim`, `config` and `core` and keeps to the same rule.
- Matches between South Africa and New Zealand stay exactly as they are: the same 40 digests before and after.
- WebGL 2, offline, no Android permissions, App ID `game.touchline.rugby27`, landscape.
- At most 120 draw calls, 600,000 triangles and 200 MB of textures, 5 ms a frame for rules, movement and physics, an APK of 80 MB and a cold start of 8 s.
- Flags, kits and colours: national colours only, no crests, sponsors or maker's marks.
- Everything that can be pressed is at least 44 px high at 915 × 412.
- App version 0.4.0 (6).

## Review Focus

- A save that is damaged, or was made by another version: the tournament starts again or goes on, and the game never fails to open.
- The app is closed in the middle of a tournament match: that match can be played again, and nothing else is lost.
- Two countries whose home shirts look alike, in either order: always told apart at a glance.
- A country name or player name too long for its place, at 740 × 360: it is cut or shrinks, and covers nothing.
- The user is knocked out, or has a round without a match: the tournament goes on to its winner without them, and says who won.

---

### Task 1: The table of countries

**Files:** Create `src/config/nations.ts`, `tests/unit/nations.test.ts`. Modify `src/sim/types.ts` (`Nation`), `src/ui/words.ts` (`NATIONS` goes), `src/render/kits.ts`, `scripts/build.mjs` (flags).

**Interfaces, produces:**
- `type Nation` = the 114 codes; `interface Country { code: Nation; name: string; flag: string; points: number; kit: Kit; faces: Faces }`; `COUNTRIES: readonly Country[]` in ranking order; `country(code): Country`; `isNation(value: unknown): value is Nation`.
- `Kit` moves to `src/config/nations.ts` and stays as it is. `kitsFor(us: Nation, them: Nation): [Kit, Kit]` and `apart(a: string, b: string): number` (distance in CIELAB) in `src/render/kits.ts`.

- [ ] Test: 114 rows, codes and names are unique and in the order of the spec's appendix, points never rise, every flag file exists in `flag-icons`, every colour is a six-digit hex.
- [ ] Test: for all 114 × 113 ordered pairs the user's side has its home shirt, `apart(shirt, shirt) >= 40`, and the number on each shirt has `contrast >= 3` to it.
- [ ] Test: `kitsFor('RSA', 'NZL')` and `kitsFor('NZL', 'RSA')` are today's two kits.
- [ ] Implement. An away kit is made from the home kit: a white shirt with the home shirt's colour as trim if that is dark, otherwise a dark one.
- [ ] The build writes 114 flags of 112 × 84 as `assets/flags/<CODE>.webp`. Flags of England, Scotland, Wales: `gb-eng`, `gb-sct`, `gb-wls`. Ireland: `ie`. Chinese Taipei: `tw`. Check: 114 files, under 500 KB together.
- [ ] Commit.

### Task 2: Names for every country

**Files:** Create `pipeline/sheets.ts`, `tests/unit/sheets.test.ts`. Modify `pipeline/names.ts`, `tests/unit/names.test.ts`, `src/sim/squads.ts`, `package.json` (`sheets`), `.gitignore`.

**Interfaces, produces:** `npm run sheets` writes `sheets.local.json`: `{ CODE: { from: string; names: string[15] } }` for countries without a sheet in the markdown, from the newest full team sheet in World Rugby's match records. Entries typed in by hand (`"by": "hand"`) are kept. `npm run names -- <markdown>` puts both into `names.local.json`. `startersOf(list): string[] | null` picks the 15 of a sheet, shirt 1 first.

- [ ] Test: `startersOf` with made-up lists: all 15 numbered; one starter with a replacement's number takes the free shirt; 14 starters give null.
- [ ] Test: `plateName` leaves at most 18 letters: a longer name keeps its last word, with the word before it if that fits.
- [ ] Test: `squadOf(code, format, null)` has made-up names for RSA and NZL, and position names for others (`PROP`, `HOOKER`, `LOCK`, `FLANKER`, `NUMBER 8`, `SCRUM-HALF`, `FLY-HALF`, `WING`, `CENTRE`, `FULL-BACK`).
- [ ] Implement, run both, and check that `names.local.json` has 114 × 15 names, none empty, no two alike in a team.
- [ ] Check that no file that is committed has one of the names. Commit.

### Task 3: A match between any two countries

**Files:** Modify `src/sim/types.ts`, `src/sim/match.ts`, `src/game/nations.ts`, `src/game/picture.ts`, `src/game/looks.ts`, `src/render/textures.ts`, `src/render/playerMaterial.ts`, `src/render/matchView.ts`, `src/world/crowd.ts`, `src/world/stadium.ts`, `src/ui/hud.ts`, `src/ui/fullTime.ts`, `src/dev/*.ts`.

**Interfaces, produces:** `MatchSetup.against?: Nation`, by default the other of RSA and NZL; `opponentOf(setup): Nation` in `src/sim/squads.ts`; `view.setSides(us, them)` on the match view, which paints kits, numbers, crowd and the stadium's boards.

- [ ] Test: a match JPN v GEO has the squads of both, and the 40 digests of RSA v NZL are unchanged.
- [ ] Test: `looksOf` gives no two players the same look for any country, a country's faces follow its `faces` shares within 15 points over 20 seeds, and RSA v NZL looks as before.
- [ ] Test: display and full-time screen show the codes and names of the two countries.
- [ ] Implement. Kit layers, number colours, crowd and boards are painted again when the sides change, with no new texture.
- [ ] Browser: `kits.cjs` draws ten pairs. Look at them. Texture memory after ten changes of side is what it was after the first.
- [ ] Commit.

### Task 4: Strength

**Files:** Modify `src/sim/squads.ts`, `src/config/skill.ts`, `src/dev/season.ts`, `scripts/season.ts`. Test: `tests/unit/sim/squads.test.ts`.

**Interfaces, produces:** `strengthOf(code): number`, 0 to 1, 1 for RSA and NZL and above; ratings fall with it. `npm run season -- --versus` plays pairs of countries.

- [ ] Test: ratings stay within 30 and 99, never rise down the ranking, and are today's for RSA and NZL.
- [ ] Measure 100 matches of 14 minutes for each of five pairs. Expected: a side 10 points better wins 65 to 90% of the decided matches; a side 40 points better at least 95%; equal sides 40 to 60%.
- [ ] Tune until it is so. Commit.

### Task 5: Extra time

**Files:** Modify `src/sim/types.ts`, `src/sim/flow.ts`, `src/sim/match.ts`, `src/sim/scoring.ts`, `src/config/laws.ts`, `src/ui/hud.ts`, `src/sim/ai/kicker.ts`, `src/dev/bot.ts`, `src/audio/mixer.ts`. Test: `tests/unit/sim/extra.test.ts`.

**Interfaces, produces:** `MatchSetup.decides?: true`; `MatchState.half: number` (3 and more are extra time); `Laws.extra: { minutes: number; of: number; before: number }`: Sevens 5 of 14, sudden from the first period; Fifteens 10 of 80, sudden after two. `extraMinutes(setup): number`, at least 1. Whistle `why: 'extraTime'`.

- [ ] Test: a draw without `decides` ends as today. With it, both formats go on after a pause with a kick-off by the side that did not kick off last.
- [ ] Test: in Sevens the first try ends the match, with no conversion. In Fifteens both periods are played out, and after them the first points of any kind end it.
- [ ] Test: a long bot match with `decides` always has a winner, over 40 seeds in each format.
- [ ] Test: the display says `Extra time`, and the invariants of `season.ts` hold.
- [ ] Commit.

### Task 6: Tournaments

**Files:** Create `src/config/cups.ts`, `src/cup/cup.ts`, `src/cup/table.ts`, `src/cup/guess.ts`. Test: `tests/unit/cup/*.test.ts`.

**Interfaces, produces:**
```ts
type CupId = 'atlas' | 'crownvale' | 'crosswind' | 'meridian' | 'equator' | 'coral' | 'amber' | 'savanna' | 'monsoon' | 'condor' | 'laurel' | 'harbour';
interface CupPlan { id: CupId; name: string; about: string; formats: readonly Format[]; groups: readonly (readonly Nation[])[]; play: 'group' | 'twice' | 'across' | 'none'; then: 'table' | 'places' | 'knockout'; through?: { each: number; best: number }; legs?: readonly string[]; tryBonus: 'four' | 'threeMore'; slam?: number }
interface Result { points: [number, number]; tries: [number, number]; won: 0 | 1 | null }
interface Fixture { a: Nation; b: Nation; stage: string; group: number; result: Result | null }
interface Cup { plan: CupPlan; format: Format; nation: Nation; seed: number; rounds: Fixture[][]; leg: number; champion: Nation | null }
createCup(id, format, nation, seed): Cup; mine(cup): Fixture | null; record(cup, result: Result): void  // the user's side first
tableOf(cup, group): Row[]; // Row { nation, played, won, drawn, lost, diff, tries, points }
```
- [ ] Test: round robins meet everybody once or twice, nobody plays twice in a round, and the number of fixtures is right for each of the twelve plans.
- [ ] Test: table points with bonus points of both kinds, the slam, and ties split by difference, tries and ranking.
- [ ] Test: the best third-placed teams, brackets in which teams of one pool do not meet in the round of 16, placement finals, tour points.
- [ ] Test: `guess` gives real-looking scores (points are sums of 3, 5 and 7), the stronger side wins more, no draws in knockouts, and the same seed gives the same result.
- [ ] Test: for each plan, format and three countries: a user who wins everything is champion; one who loses everything is not, and there is a champion all the same.
- [ ] Commit.

### Task 7: Saves

**Files:** Create `src/save/cups.ts`. Modify `src/save/store.ts` (`against`). Test: `tests/unit/cupSaves.test.ts`, `tests/unit/store.test.ts`.

**Interfaces, produces:** `saveCup(cup): boolean`, `loadCup(id, format): Cup | null`, `dropCup(id, format)`. Stored under `tl27.cup.<id>.<format>`: `{ v: 1, nation, seed, results }`.

- [ ] Test: saved and loaded after every match it is the same cup. Damaged text, a wrong country, results that cannot be, too many results and another `v` give null, not an error.
- [ ] Test: `Settings.against` starts as NZL. The same country twice is repaired. What 0.3.1 kept still loads.
- [ ] Commit.

### Task 8: Choosing the sides

**Files:** Create `src/ui/teams.ts`. Modify `src/ui/start.ts`, `src/ui/app.ts`, `index.html`.

**Interfaces, produces:** `teamsScreen(title, countries, chosen, taken, pick, back)`: flags with names, by ranking or A to Z.

- [ ] The start board's first line reads `[flag] South Africa  v  [flag] New Zealand`. Each opens the list. Whoever picks the other side's country swaps them.
- [ ] Browser: pick two countries by touch, the stadium changes, a match starts and ends with them, Back goes back.
- [ ] Look at 915 × 412 and 740 × 360. Commit.

### Task 9: Playing a tournament

**Files:** Create `src/ui/cups.ts`. Modify `src/ui/app.ts`, `src/ui/start.ts`, `src/ui/fullTime.ts`, `src/ui/pause.ts`, `index.html`.

- [ ] `Tournaments` on the start screen lists the twelve, with how far the user is. One that has not begun asks for format and country. One that is going on shows table or bracket, the last results, and the next match with `Play`.
- [ ] After the last whistle `Continue` leads back to it. Leaving a match asks first and leaves the fixture to be played again. A finished one shows the winner and offers `Play again`.
- [ ] Browser: play Crownvale to its end with the bot at one minute a match, close the page after two matches and go on. Lose in a knockout and see who wins.
- [ ] Look at every screen at 915 × 412 and 740 × 360. Commit.

### Task 10: The app 0.4.0

- [ ] All unit tests, all browser checks, seasons and movement checks of both formats, budgets, the app.
- [ ] README, the spec's section 7, credits, decisions.
- [ ] A film of one match between two other countries. One fresh reviewer, one round of fixes, push, send.
