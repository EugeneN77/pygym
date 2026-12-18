# Touchpad Controls Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a Touch control mode (thumb-tracking pad) alongside the D-pad, with a persisted switch.
**Architecture:** Pure `SwipeTracker` (JVM-tested) drives both `GameView` swipes and new `TouchpadView`. `ModeSwitchView` toggles which control view `MainActivity` shows.
**Tech Stack:** Kotlin, Android Views, JUnit 4, Robolectric (tests only).
**Spec:** `docs/superpowers/specs/2026-12-18-touchpad-controls-design.md`

## Global Constraints
- Pad threshold 16dp; game-screen swipe threshold stays 24dp. Prefs file `snake`, key `controls`, values `DPAD`/`TOUCH`, default `DPAD`.

## Review Focus
1. Lifting after a slide must not count as a tap (would pause mid-game). → `SwipeTracker` test `upAfterSwipeIsNotATap`.
2. Slow diagonal drift must turn by dominant axis, not jitter. → `dominantAxisWins`.
3. Unknown/missing pref falls back to D-pad. → `ControlModeTest`.
4. Switching modes mid-game must not reset the game. → render test asserts state stays RUNNING after switch.
5. Second finger on the pad must not hijack tracking. → pad ignores ACTION_POINTER_DOWN (code-read).

---

### Task 1: SwipeTracker + GameView refactor
**Files:** Create `SwipeTracker.kt`; modify `GameView.kt` touch handling. Test `SwipeTrackerTest.kt`.
**Produces:** `class SwipeTracker(val threshold: Float) { fun down(x: Float, y: Float); fun move(x: Float, y: Float): Dir?; fun up(): Boolean /* true = tap */ }`
- [ ] Tests: `smallMoveIsNotATurn`, `pastThresholdTurns`, `reanchorsToChainTurns`, `dominantAxisWins`, `tapIsDetected`, `upAfterSwipeIsNotATap` → RED → implement → GREEN; GameView uses tracker; all tests green; commit.

### Task 2: Control mode, touchpad, switch, wiring
**Files:** Create `ControlMode.kt`, `TouchpadView.kt`, `ModeSwitchView.kt`; modify `MainActivity.kt`; tests `ControlModeTest.kt`, extend `ScreenRenderTest.kt`.
**Produces:** `enum class ControlMode { DPAD, TOUCH; companion object { fun fromPref(s: String?): ControlMode } }`; `TouchpadView.onTurn: ((Dir) -> Unit)?`, `onTap: (() -> Unit)?`; `ModeSwitchView.mode: ControlMode`, `onChange: ((ControlMode) -> Unit)?`.
- [ ] Tests: `ControlModeTest` (`DPAD`/`TOUCH`/null/garbage), render test `touchModeShowsPadNotKeys` (switch to TOUCH mid-game → no KEY pixels, game still RUNNING, saved pref = TOUCH) → RED → implement → GREEN; rebuild `dist/snake-debug.apk`; commit; push.
