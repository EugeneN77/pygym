# Hive Siege Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A native Android fixed-shooter APK ("Hive Siege") with the mechanics observed in the reference video and an original look.

**Architecture:** Pure-Kotlin engine (`engine/`, no Android imports, JVM unit-tested) owns all rules and state. A thin Android layer (`MainActivity`, `GameView` SurfaceView loop, `Renderer` Canvas drawing, `Sfx` synthesized SoundPool audio, `HighScoreStore`) feeds touch input in and draws state out.

**Tech Stack:** Kotlin 2.2, AGP 8.11, Gradle 8.14 wrapper, compileSdk/targetSdk 35, minSdk 24, JUnit 4, Robolectric (native graphics) for render snapshots. No AndroidX.

**Spec:** `docs/superpowers/specs/2026-12-20-hive-siege-design.md`

## Global Constraints
- Project lives in `hive-siege/`; package `com.hivesiege.game`.
- Logical playfield 224 x 288 units; fixed-step update 1/60 s.
- Formation 5 rows x 11; row points top->bottom 30, 20, 20, 10, 10.
- 3 lives; one player shot on screen (except power-ups); max 3 enemy shots.
- No name, sprite, sound or text from the reference game.

## Review Focus
1. App backgrounded mid-game -> game pauses, resumes on tap, no crash (GameView pause/resume).
2. Long frame gap after resume -> frame dt clamped to 0.1 s, at most 6 fixed steps per frame (`FixedStepper` test).
3. Tall 20:9 phones and tablets -> playfield scaled to fit width and centred, touch drag mapped through the same scale.
4. Finger lifted outside the view / ACTION_CANCEL -> auto-fire stops (`Game.release()` on UP/CANCEL).
5. Many waves -> formation start never below y=120 (`waveStartY` test).

---

### Task 1: Gradle project skeleton
**Files:** `hive-siege/{settings.gradle.kts,build.gradle.kts,gradle.properties,app/build.gradle.kts,app/src/main/AndroidManifest.xml}`, gradle wrapper, `.gitignore`.
- [ ] Create project; `MainActivity` stub; portrait, fullscreen, `android:Theme.Black.NoTitleBar.Fullscreen`.
- [ ] Run `./gradlew assembleDebug` -> BUILD SUCCESSFUL.
- [ ] Commit.

### Task 2: Engine — formation, shots, barriers, comet, game state
**Files:** `app/src/main/java/com/hivesiege/game/engine/{Config.kt,Formation.kt,Barrier.kt,Shots.kt,Comet.kt,Game.kt,FixedStepper.kt}`; tests in `app/src/test/java/com/hivesiege/game/engine/`.

**Interfaces (produced):**
- `class Game(rng: Random = Random.Default, highScore: Int = 0)`: `state: GameState` (`TITLE, PLAYING, DYING, WAVE_CLEAR, GAME_OVER`), `score`, `highScore`, `lives`, `wave`, `formation`, `barriers: List<Barrier>`, `player: Player`, `playerShots`, `enemyShots`, `comet: Comet?`, `pickup: Pickup?`, `power: PowerUp?`, `powerTime`, `particles`, `fun update(dt: Float)`, `fun press()`, `fun release()`, `fun moveBy(dx: Float)`, `fun drainEvents(): List<GameEvent>`.
- `FixedStepper(step = 1/60f, maxFrame = 0.1f, maxSteps = 6)` with `fun advance(frameDt: Float, tick: (Float) -> Unit)`.

**Tests (each a JUnit test with these assertions):**
- `formationStepInterval_scalesWithAlive`: 55 alive -> interval ~= 55*0.016; 1 alive -> 1/60.
- `formation_dropsAndReverses_atEdge`: after stepping into the right edge, y grows by 8 and dx < 0.
- `scoring_byRow`: killing row 0 gives 30, row 1 and 2 give 20, rows 3 and 4 give 10.
- `singleShot_rule`: pressing twice while a shot is in flight leaves `playerShots.size == 1`.
- `barrier_erodes_onHit`: a shot hitting a barrier removes cells and is consumed.
- `gameOver_whenFormationReachesBarrierLine`.
- `waveStartY_lowersThenCaps`: wave 1 -> 64, wave 2 -> 72, wave 50 <= 120.
- `extraLife_at1500`; `death_losesLife_and_gameOver_atZero`.
- `fixedStepper_clampsLongGap`: advance(5f) runs at most 6 ticks.
- `comet_kill_dropsPickup_and_powerApplies`.

### Task 3: Android layer
**Files:** `MainActivity.kt`, `GameView.kt`, `Renderer.kt`, `Sfx.kt`, `HighScoreStore.kt`, launcher icon (vector).
- [ ] Renderer: letterboxed scale, neon drones (diamond 30 / hexagon 20 / tri-wing 10, 2 animation frames), hex-cell barriers, starfield, comet, HUD (score, hi, wave, lives, power timer), title / game-over overlays.
- [ ] Touch: relative drag -> `moveBy(dx/scale)`, DOWN -> `press()`, UP/CANCEL -> `release()`.
- [ ] Sfx: WAV bytes synthesized at start, written to cache, loaded in SoundPool.
- [ ] Robolectric native-graphics test renders title + mid-game frames to PNG for visual check.
- [ ] `./gradlew testDebugUnitTest assembleDebug` green; commit; push.
