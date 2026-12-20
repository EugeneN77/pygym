# Hive Siege — Android fixed shooter (design)

Status: approved 2026-12-20

## Intent
An original Android arcade game with the mechanics observed in a 1978 fixed-shooter gameplay
video (analysed frame-by-frame; the Game From Video connector was skipped by the user's choice).
It must not recreate the original game's name, characters, art or sound.

## Observed mechanics (from the video)
- Enemy formation 5 rows x 11; row values top->bottom 30 / 20 / 20 / 10 / 10.
- Formation steps sideways, drops a row on hitting an edge, speeds up as enemies die.
- Bonus ship crosses the top periodically; mystery score.
- 4 destructible shields eroded pixel-by-pixel by both sides' shots.
- Player cannon, one shot on screen at a time, 3 lives.
- Enemies fire three shot types. Game over at 0 lives or when the formation reaches the shield line.
- Each new wave starts lower.

## Design (Hive Siege)
- Same rules as above.
- Original look: neon geometric drones drawn in code (3 shapes for the 3 tiers);
  hex-cell barriers; a "courier comet" that drops a timed power-up
  (spread shot, rapid fire, barrier repair); synthesized sound effects.
- Controls: drag anywhere to move, hold to auto-fire. Portrait. Local high score.

## Approaches
1. Native Kotlin, single SurfaceView game loop, Canvas drawing — **chosen**: smooth, small APK, no engine.
2. HTML5 game in a WebView — rejected: touch latency and less native feel.
3. Game engine (libGDX/Godot) — rejected: heavy toolchain for a simple 2D game.

## Builder's calls
- Logical playfield 224x288 units scaled to screen; fixed-step update at 60 Hz.
- Pure-Kotlin game logic (no Android imports) so it can be unit-tested on the JVM.
- minSdk 24, targetSdk 35. Debug-signed APK as the deliverable.
