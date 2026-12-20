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

## Install on a phone

1. Copy `blokkies-debug.apk` to the phone (or build it as above).
2. Open it, and allow "Install unknown apps" for the app you opened it from when asked.
3. Android 8.0 (API 26) or newer.

## Handwriting

The first time the app starts with a network connection it downloads Google's ML Kit
English handwriting model, once. Answers are plain capitals A-Z, so it serves both languages.
Until it is ready, pen input uses a small built-in recogniser for capital letters;
Settings shows which one is in use. After the download, handwriting works offline.

## Checks

```bash
./gradlew testDebugUnitTest          # unit tests, incl. word lists and puzzle generator
./gradlew recordRoborazziDebug       # screenshots to app/build/outputs/roborazzi/
```

The Afrikaans word list (`app/src/main/assets/words/af.tsv`) needs a native speaker's review
before a store release.
