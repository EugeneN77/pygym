# Spire Warden (Android)

An original arcade fixed-shooter for Android. A warden on a castle rampart casts bolts at a
flock of gargoyles that perch in formation and peel off to dive at you.

The mechanics come from a build spec that the Game From Video connector wrote from a 1979 arcade
longplay: a 46-strong formation (rows of 2/6/8/10/10/10), 1–3 divers at once on wave 1, perched vs.
diving scores (30/60 up to 150–600 for a raid leader), waves, and 3 lives. The theme, art, sounds and names are
new, and it adds the spec's "make it yours" ideas: a dive-kill combo (up to x4) and shield runes.

## Difficulty
Wave-1 difficulty is set by the `D_*` constants at the top of `core/.../Game.kt`. `DifficultyTest`
plays 40 games with an autopilot that predicts shots and leads its aim. The current tuning is 4x harder
than the first release: that autopilot survives about 42 s on average, down from 167 s. Divers come
more often and in bigger groups, fly faster, track you harder and fire aimed bursts. Raid leaders
fire three-way spreads, and the lowest perched gargoyles snipe at you.

## Controls
- **Touch:** drag anywhere to move; hold a finger down to cast (one bolt in flight at a time).
- **Keys/gamepad:** ←/→ or A/D to move, Space/Enter/A button to cast.
- Pause button (top right) or Back pauses; Back again on the pause screen quits.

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
