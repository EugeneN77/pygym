# Handheld UI + Settings Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Blue-handheld look from the user's reference plus an on-LCD settings screen (speed, edges, vibrate, controls) and sound.
**Architecture:** Pure models (`Settings`, `SettingsMenu`, `MenuLayout`, `SnakeGame` rules) are JVM-tested; `GameView` renders either the game or the menu; new `TopBarView`/`ButtonRowView` and restyled `KeypadView`/`TouchpadView` form the body; `MainActivity` owns settings lifecycle and persistence; `Beeper` synthesises sounds.
**Tech Stack:** Kotlin, Android Views/Canvas, AudioTrack, JUnit 4, Robolectric (tests).
**Spec:** `docs/superpowers/specs/2026-12-19-handheld-ui-settings-design.md`

## Global Constraints
- No runtime dependencies. minSdk 24. Prefs file `snake`; keys `hi`, `controls` (DPAD/TOUCH), `speed` (1–5, default 3), `wrap` (false), `vibrate` (true), `sound` (true).
- Speed table (base/step/floor ms): L1 260/10/110, L2 220/9/90, L3 180/8/70, L4 140/6/55, L5 110/5/45.
- LCD menu strings: `SETTINGS`, `SPEED`, `EDGES` (`WALLS`/`WRAP`), `VIBRATE` (`ON`/`OFF`), `CONTROLS` (`ARROWS`/`TOUCH`), hint `TAP OR USE D-PAD` (arrows) / `TAP OR SWIPE PAD` (touch).

## Review Focus
1. Sound toggled while the menu is open must survive DONE (draft must not overwrite it). → `doneKeepsSoundToggledDuringMenu`.
2. ✕ must revert a live controls swap. → `cancelRevertsControls`.
3. Wrap: self-collision across the edge still kills. → `wrapStillDiesOnSelf`.
4. Opening settings mid-game then closing keeps the game (paused, same snake). → `settingsKeepGameInProgress`.
5. Corrupt/out-of-range prefs (speed 9) clamp, not crash. → `loadClampsSpeed`.

---
### Task 1: Rules — speed levels and wrap
Files: `SnakeGame.kt`; test `SnakeGameTest.kt`.
Produces: `var speed: Int` (1..5, coerced), `var wrap: Boolean` on `SnakeGame`; `tickMillis()` uses the table.
- [ ] Tests `speedLevelsFollowTable`, `wrapModeCrossesEdge`, `wrapStillDiesOnSelf`, existing `speedIncreasesWithScore` unchanged (L3) → RED → implement → GREEN → commit.

### Task 2: Settings model, menu, layout, store, glyphs
Files: `Settings.kt`, `SettingsMenu.kt`, `MenuLayout.kt`, `SettingsStore.kt`, `PixelFont.kt`; tests `SettingsMenuTest.kt`, `MenuLayoutTest.kt`, `SettingsStoreTest.kt` (Robolectric), `PixelFontTest.kt`.
Produces:
- `enum class Edges { WALLS, WRAP }`; `data class Settings(speed=3, edges=WALLS, vibrate=true, controls=ControlMode.DPAD, sound=true)`.
- `enum class MenuRow { SPEED, EDGES, VIBRATE, CONTROLS }`; `class SettingsMenu(initial: Settings) { val draft: Settings; val selected: MenuRow; fun move(dir: Dir); fun select(row); fun step(row, delta: Int); fun valueText(row): String; fun hint(): String }`.
- `class MenuLayout(left, top, width, height: Float, maxPx: Float)` with `px`, `titleY`, `rowTop(i)`, `rowHeight`, `valueLeft`, `valueCenter`, `hintY`, `fun hit(x, y): MenuHit?` where `data class MenuHit(row: MenuRow, delta: Int)`.
- `class SettingsStore(prefs: SharedPreferences) { fun load(): Settings; fun save(s: Settings) }`.
- PixelFont gains `-`, `<`, `>`.
- [ ] Tests (up/down clamp, left/right step & toggle, speed clamp 1..5, hint by controls; hit: label → delta 0, left/right of value → −1/+1, outside rows → null; store round-trip, defaults, clamp, legacy `controls` key) → RED → implement → GREEN → commit.

### Task 3: GameView — lime LCD, navy frame, settings screen
Files: `GameView.kt`; tests `ScreenRenderTest.kt`.
Produces on `GameView`: `var menu: SettingsMenu?` (read), `fun openSettings(s: Settings)`, `fun closeSettings(): Settings?` (returns draft, clears menu), `var onMenuChange: ((Settings) -> Unit)?`, `var onEat: (() -> Unit)?`; `turn(dir)` routes to the menu while open; LCD tap in menu → `MenuLayout.hit`.
- [ ] Render tests `settingsScreenRenders`, `tapOnValueStepsIt`, `settingsKeepGameInProgress` → RED → implement → GREEN → commit.

### Task 4: Body chrome, buttons, D-pad, touch pad, sound, wiring
Files: `Chrome.kt`, `TopBarView.kt`, `ButtonRowView.kt`, `KeypadView.kt`, `TouchpadView.kt`, `Beeper.kt`, `MainActivity.kt`; delete `ModeSwitchView.kt`; tests `ButtonRowTest.kt`, `ScreenRenderTest.kt`.
Produces: `enum class RowButton { LEFT, CENTRE, RIGHT }`; `ButtonRowView.labelsFor(state: State, inSettings: Boolean, sound: Boolean): RowLabels`; `ButtonRowView.buttonAt(x, centreX, pillHalf): RowButton`; `ButtonRowView.onPress`.
- [ ] Tests: labels per state; hit zones; render `gearOpensSettingsAndDoneSaves`, `cancelRevertsControls`, `doneKeepsSoundToggledDuringMenu`, `soundButtonPersists`; existing render tests updated for removed switch → RED → implement → GREEN → APK → screenshots → commit → push.
