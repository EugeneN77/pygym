# Modern Chrome Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Restyle background, LCD case, D-pad, touch pad and mode switch; LCD content unchanged.
**Architecture:** Canvas restyle of existing views plus small pure helpers (`ThumbTrail`, `KeypadView.centreIcon`) that are JVM-tested; animation state checked with Robolectric.
**Tech Stack:** Kotlin, Android Views/Canvas, JUnit 4, Robolectric (tests).
**Spec:** `docs/superpowers/specs/2026-12-18-modern-chrome-design.md`

## Global Constraints
- LCD colours (`GameView.LCD/INK/GHOST`) and pixel font unchanged. No new runtime dependencies. minSdk 24.

## Review Focus
1. Centre icon must update when state changes from the game screen (tap-pause, death). → `GameView.onStateChange` + render test `centreIconFollowsGameState`.
2. Trail must stop redrawing once faded (no endless invalidate loop). → `ThumbTrail` test `emptyAfterMaxAge`.
3. Glare/shadow must not hide the snake. → glare alpha ≤ 8%; visual check.
4. Switch animation must land exactly on the end value. → `switchThumbSlidesToTouch`.
5. Existing 35 tests stay green.

---
### Task 1: Background + LCD case + state callback
Files: `GameView.kt`, `MainActivity.kt`, `themes.xml`. Produces `GameView.onStateChange: (() -> Unit)?` fired on start/pause/resume/game over.
- [ ] Render test `stateCallbackFiresOnStartAndPause` RED → implement → GREEN; commit.
### Task 2: D-pad ring
Files: `KeypadView.kt`. Produces `enum class CentreIcon { PLAY, PAUSE }`, `KeypadView.centreIcon(state: State): CentreIcon`, `var stateOf: () -> State`.
- [ ] Tests `centreIconPlayUnlessRunning`, render `centreIconFollowsGameState` RED → implement → GREEN; commit.
### Task 3: Touch pad glow + trail
Files: `ThumbTrail.kt`, `TouchpadView.kt`. Produces `class ThumbTrail(maxAgeMs: Long) { add(x,y,t); points(now): List<TrailPoint>; isEmpty(now) }`.
- [ ] Tests `keepsRecentPoints`, `emptyAfterMaxAge`, `ageFractionGrows` RED → implement → GREEN; commit.
### Task 4: Animated switch + finish
Files: `ModeSwitchView.kt`. Produces `val thumbPosition: Float` (0 = D-pad, 1 = Touch).
- [ ] Render test `switchThumbSlidesToTouch` RED → implement → GREEN; rebuild `dist/snake-debug.apk`; screenshots; commit; push.
