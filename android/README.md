# Blokkies (Android)

Crossword app: A4-size grids in two styles, daily and endless puzzles, English and Afrikaans,
four difficulty levels, typing and stylus handwriting.
Design: `../docs/superpowers/specs/2026-12-20-blokkies-android-design.md`.

## Build

Needs JDK 17+ and the Android SDK (platform 35, build-tools 35.0.0).

```bash
echo "sdk.dir=/path/to/android-sdk" > local.properties
./gradlew testDebugUnitTest assembleDebug
# APK: app/build/outputs/apk/debug/app-debug.apk
```

Builds are signed with the committed `keystore/debug.keystore` (password `android`), so a new
build installs over an old one and keeps your progress.
