# Spire Warden (Android)

An original arcade fixed-shooter for Android. A warden on a castle rampart casts bolts at a
flock of gargoyles that perch in formation and peel off to dive at you.

The mechanics come from a build spec that the Game From Video connector wrote from a 1979 arcade
longplay: a 46-strong formation (rows of 2/6/8/10/10/10), 1–3 divers at once on wave 1, perched vs.
diving scores (30/60 up to 150–600 for a raid leader), waves, and 3 lives. The theme, art, sounds and names are
new, and it adds the spec's "make it yours" ideas: a dive-kill combo (up to x4) and shield runes.

## Difficulty
Choose **EASY**, **NORMAL** or **HARD** on the title screen (tap a button, or press ←/→). The game
remembers your choice and keeps a separate best score for each level. Each level's tuning is in
`core/.../Difficulty.kt`.

`DifficultyTest` checks the spacing. It plays 40 games per level with an autopilot that predicts shots
and leads its aim, and compares how long it survives on average:

| Level | Survival | vs. EASY | What changes |
|---|---|---|---|
| EASY | ~177 s | 1x | The original tuning: up to 3 divers, loosely aimed embers |
| NORMAL | ~83 s | ~2x | More and faster divers, aimed bursts, raid spreads, occasional snipers |
| HARD | ~42 s | ~4x | Up to 6 divers, leading shots, frequent snipers, shorter respawn grace |

## Controls
- **Touch:** drag anywhere to move; hold a finger down to cast (one bolt in flight at a time).
- **Keys/gamepad:** ←/→ or A/D to move, Space/Enter/A button to cast.
- Pause button (top right) or Back pauses. **Main Menu** (or Back) on the pause and game-over screens
  returns to the title, where you can change the difficulty. Back on the title closes the app.

## Build
Needs JDK 17+ and the Android SDK (platform 35).

```
./gradlew assembleRelease        # app/build/outputs/apk/release/app-release.apk
./gradlew :core:test :app:testDebugUnitTest
```

The release APK is signed with the debug key so it can be sideloaded. Set up your own signing
config before you publish it to a store.

## Layout
- `core/`: pure-Kotlin game (rules, procedural art, synthesized sounds) and JVM tests. The tests
  play the game with an autopilot and write screenshots to `core/build/screenshots/`.
- `app/`: Android shell: `SurfaceView` game loop, Canvas renderer, `SoundPool` audio, and Robolectric smoke tests.
