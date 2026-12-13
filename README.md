# PyGym

PyGym is a native Android app (Kotlin and Jetpack Compose) that teaches Python through short exercises, a real on-device interpreter and immediate feedback.

- **24 bilingual exercises** (English and Spanish) in 8 topics, from `print` to classes and HTML parsing. Each exercise has a hint, a target output and a hidden extra test.
- **IDE-style editor**: `main.py` and `utils.py`, syntax colors, line numbers, auto-indent, Tab, Ctrl+Enter, a symbol key bar for phones, and split or side-by-side view.
- **Real CPython 3.12** (Pyodide 0.27.7) runs offline in a Web Worker. Runs have time and output limits, a **Stop** button and automatic checking after you pause typing.
- **Feedback**: the first differing line and column, explained Python errors with a jump to the line, final or failing-frame variables, and a **Debug** mode that steps through recorded execution across both files.
- **Gamified progress** stored in local SQLite: XP, levels, a daily goal, streaks and six badges.
- **Playground** projects with their own standard input. There is no account and no network permission.

See **[docs/TECHNICAL_GUIDE.md](docs/TECHNICAL_GUIDE.md)** for the architecture diagram, key code, dependencies, data model and growth plan.

## Build

Requirements: JDK 17 or later, Android SDK Platform 35 and Build-Tools 35.0.0 (set `ANDROID_HOME` or `local.properties`).

```sh
./gradlew :app:assembleDebug                 # → app/build/outputs/apk/debug/app-debug.apk
./gradlew :app:testDebugUnitTest :app:lintDebug
adb install -r app/build/outputs/apk/debug/app-debug.apk
./gradlew :app:connectedDebugAndroidTest     # real WebView + Pyodide on a device
```

On the first build, the `fetchPyodide` task downloads the Pyodide 0.27.7 npm tarball and checks its SHA-256. It then packages the five runtime files as uncompressed assets. The installed app never downloads anything.

Python-side tests:

```sh
python3 -B tests/test_course.py                       # starters fail, solutions pass, harness limits
python3 -m venv .venv && .venv/bin/python -m pip install playwright
CHROMIUM=/path/to/chrome .venv/bin/python tests/test_worker.py   # real Pyodide worker in Chromium
```

These tests execute course fixtures. Review contributed exercises before running them.

## Layout

```text
app/src/main/java/dev/pygym/   Kotlin: UI, model, storage, Python engine
app/src/main/assets/course.json   exercises (en/es)
app/src/main/assets/runtime/      index.html, host.js, worker.js, runner.py
app/src/test/                     JVM + Robolectric tests
app/src/androidTest/              WebView/Pyodide device test
tests/                            solutions.json, host CPython and Chromium suites
docs/TECHNICAL_GUIDE.md           design and build guide
```

## Verification

Results recorded for the first build (debug APK 23,166,700 bytes, signed with a debug key, aligned, no `INTERNET` permission):

| Check | Result |
|---|---|
| `assembleDebug`, `assembleDebugAndroidTest` | Passed |
| Android lint | No issues |
| JVM unit tests (`ModelsTest`, `EditorTest`) | 12 passed |
| Robolectric tests (`StoreTest`, `UiTest`, `ActivityTest`) | Compiled but **not run** in the build container: Maven Central refused (HTTP 429) to serve two large Robolectric runtime jars. The CI workflow runs them. |
| Host CPython suite, `tests/test_course.py` | 15 passed |
| Chromium + real Pyodide worker, `tests/test_worker.py` | 5 passed: all 24 solutions with extra cases, two-file trace, syntax error, input, timeout and recovery, Stop |
| Android WebView device test, `DeviceTest.kt` | **Not run**: no device or hardware-accelerated emulator was available |
