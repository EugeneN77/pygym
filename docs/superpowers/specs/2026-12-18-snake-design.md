# Snake for Android — design (short)

**Intent:** a classic Snake game in the style of old monochrome feature phones, as a sideloadable Android app.

**Goals:** faithful retro feel; simple, responsive controls; saved high score.
**Non-goals:** sound, ads, accounts, online leaderboards, levels/mazes.
**Anti-goals:** anything that makes it feel like a modern casual game (gradients, particles, menus-on-menus).

## Approaches
- **Native Kotlin + custom `View` drawn on Canvas** — *chosen*. Tiny, no dependencies, full control of pixel look.
- Jetpack Compose Canvas — workable, but adds dependencies and recomposition concerns for no gain.
- Game engine (libGDX/Unity) — far too heavy for a grid game.

## Design (approved)
- **Look:** green-grey LCD background, dark blocky pixels, chunky score readout. Portrait only.
- **Gameplay:** fixed grid; snake grows by one per food; walls are lethal; speed increases with score.
- **Controls:** swipe to turn, plus on-screen D-pad below the playfield. Tap playfield to pause/resume; tap after game over to restart. 180° reversal ignored.
- **Extras:** high score persisted (SharedPreferences); short vibration on death.
- **Deliverable:** source on branch `claude/lucid-johnson-q2n6gh` + debug APK.

## Builder's calls
Grid size, exact colours, speed curve, D-pad layout, minSdk (24), package name (`com.example.snake`).
Game logic kept in a pure-Kotlin class, unit-tested on the JVM.
