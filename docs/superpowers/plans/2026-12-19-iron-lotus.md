# Iron Lotus Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Original 8-bit arcade fighter app "Iron Lotus" as module `lotus`.
**Architecture:** Pure-Kotlin fixed-step sim (`Fighter`, `Match`, `Ai`, `Game`) JVM-tested; `Renderer` draws a 240x160 bitmap
(stage, poses, HUD); `ArcadeView` scales it, runs the 60 Hz loop and handles multi-touch controls; `Sfx` plays generated tones.
**Tech Stack:** Kotlin, Android Canvas, AudioTrack, JUnit 4, Robolectric (tests).
**Spec:** `docs/superpowers/specs/2026-12-19-iron-lotus-design.md`

## Global Constraints
- Package `com.example.ironlotus`; app name "Iron Lotus"; landscape; minSdk 24; no runtime deps.
- 60 steps/s. World 240 px wide, floor y = 0 (y up). Max HP 100. Timer 60 s.

## Review Focus
1. Holding back while the opponent attacks must block, but walking back otherwise. → `holdingBackBlocks`.
2. Edge-triggered buttons: holding PUNCH must not auto-repeat. → `heldButtonDoesNotRepeat`.
3. Fighters must never overlap or leave the world. → `pushboxSeparates`, `staysInWorld`.
4. Projectile hits once and disappears; jumping over it avoids it. → `projectileHitsOnce`, `jumpOverProjectile`.
5. Time over with equal HP goes to the opponent. → `timeOverTieLoses`.

---
### Task 1: Module + combat core
Files: `settings.gradle.kts`, `lotus/build.gradle.kts`, manifest; `Combat.kt` (Zone, Input, Move, MoveKey), `Fighter.kt`, `Match.kt`, `Characters.kt` (Kai). Tests `FighterTest`, `MatchTest`.
Produces: `Input(h, v, punch, kick, special)`; `Fighter(spec, x, facing)` with `hp`, `state`, `step(input)`; `Match(p, e, rng)` with `step(pIn, eIn)`, `result`, `events`, `timerFrames`, `projectiles`.
### Task 2: Opponents + AI
Files: `Characters.kt` (River, Spark, Tetsu, Hollow, Master + specials), `Ai.kt`. Tests `SpecialsTest`, `AiTest`.
Produces: `Roster.opponents: List<CharacterSpec>`; `Ai(profile, rng).input(self, foe, match): Input`.
### Task 3: Game flow
Files: `Game.kt`. Tests `GameTest`. Produces `Game(rng, hi)` with `phase`, `stage`, `lives`, `score`, `hi`, `step(input)`.
### Task 4: Rendering
Files: `PixelFont.kt`, `Stage.kt`, `Poses.kt`, `Renderer.kt`. Tests: render screenshots (Robolectric) + `PosesTest`.
### Task 5: Controls, activity, sound, APK
Files: `Controls.kt`, `ArcadeView.kt`, `MainActivity.kt`, `Sfx.kt`, `Tones.kt`, icon. Tests `ControlsTest`, `ArcadeRenderTest`.
