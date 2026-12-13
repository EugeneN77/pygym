# PyGym 1.0 technical guide

**Android · Version code 1 · Package `dev.pygym`**

PyGym teaches Python on Android through short exercises with immediate feedback. Learners edit `main.py` and `utils.py`, run real CPython on the device and compare the output with a target. They can also step through recorded execution, earn XP and badges, and practice offline. Kotlin and Jetpack Compose implement the interface. CPython 3.12 runs in a Web Worker through Pyodide 0.27.7 inside an off-screen WebView, and SQLite stores each learner's work on the device.

This guide covers the deliverables requested in the brief:

- [Architecture diagram](#architecture)
- [Key code snippets](#key-code-snippets)
- [Dependencies](#dependencies)
- [Data model](#data-model)
- [Growth plan](#growth-plan)

It also covers [execution limits](#execution-limits-and-privacy), [build and verification](#build-and-verification) and [current status](#status).

## Product summary

| Property | Version 1.0 |
|---|---|
| Application ID | `dev.pygym`, entry point `dev.pygym.MainActivity` |
| Devices | Android 8.0+ (API 26), with an Android System WebView that supports WebAssembly and Web Workers |
| Compile and target SDK | API 35 |
| Python | CPython 3.12.7 via Pyodide 0.27.7 (`wasm32`), bundled and verified by SHA-256 at build time |
| Languages | English and Spanish for the UI, tasks, hints and error advice. Python messages stay in their original text. |
| Appearance | Dark (default), light or system theme. Uses a navigation bar on phones and a navigation rail at 600 dp and wider. |
| Connectivity | No `INTERNET` permission. The course, interpreter, drafts and progress are local. |

### How the brief's principles map to features

| Principle | Implementation |
|---|---|
| Progressive difficulty | 8 topics and 24 exercises, from Beginner (`print`) through Intermediate (functions, modules and files) to Advanced (OOP and HTML parsing) |
| Immediate feedback | Automatic run 750 ms after the last edit. Shows the first differing line and column, an explained error and a hidden extra test that catches hard-coded answers. |
| Step-by-step guidance | Task and hint cards, and **Debug** mode that records up to 120 line and return events with locals, across both files |
| Progress tracking | SQLite `wins` table, from which XP, levels, the daily goal, streaks and six badges are derived |
| IDE feel | Syntax colors, line numbers, auto-indent, Tab and Shift+Tab, Ctrl+Enter, a symbol key bar, split view, an error-line mark and Go to line |

### Screens

| Screen | What the learner can do |
|---|---|
| Welcome | Choose the language, theme and daily goal (1, 3 or 5) |
| Learn | Resume the last unfinished lesson, see today's goal, filter topics by difficulty |
| Lessons | Read the task, reveal a hint, preview the code, and open or run a lesson |
| Editor | Edit two files, use single, split or side-by-side view, run, debug, stop and reset |
| Playground | Create and delete named projects with their own standard input. Projects earn no XP. |
| Progress | See level, XP, streak and best streak, today's goal, badges and solved exercises |
| Settings | Change language, theme, goal and automatic checking, and share a text summary |

## Architecture

```text
┌──────────────────────────── Android process ────────────────────────────┐
│ MainActivity (edge-to-edge, BackHandler, share intent)                  │
│   └─ GymApp: GymTheme ▸ Scaffold ▸ NavigationBar / NavigationRail        │
│        Welcome · Learn · Lessons · Playground · Progress · Settings      │
│        Editor = CodeField ×2 + KeyBar + FeedbackPanel                    │
│              │ user actions                    ▲ Compose state           │
│              ▼                                 │                         │
│   GymModel (AndroidViewModel, survives rotation)                         │
│     ├─ Session        TextFieldValue ×2, input, report, stale/running     │
│     ├─ Progress       derived from wins + course (XP, level, streaks)    │
│     ├─ GymStore       SQLiteOpenHelper on one "gym-db" thread             │
│     │    ├─ assets/course.json   (read-only catalog)                     │
│     │    └─ gym.db               config · projects · drafts · wins        │
│     └─ Engine (interface; FakeEngine in tests)                           │
│          └─ PythonEngine   off-screen WebView, virtual https origin       │
│               └─ index.html + host.js   queue · timeouts · stop · size   │
│                    └─ worker.js         one Web Worker per run            │
│                         └─ Pyodide (CPython 3.12) + runner.py             │
│                              └─ temp dir: main.py ⇄ utils.py              │
└─────────────────────────────────────────────────────────────────────────┘
```

**Run sequence**

1. An edit cancels any running job, marks the report stale and schedules a draft save (250 ms). If automatic checking is on, it also schedules a run (750 ms). **Run** and **Debug** start at once.
2. `Draft.payload(lesson)` serializes both files, the lesson's fixed input (or the project's input), debug mode, the expected output and extra checks.
3. `PythonEngine` quotes the payload with `JSONObject.quote` and calls `gym.run(id, payload)` through `evaluateJavascript`.
4. `host.js` sends the payload to a warm worker. `worker.js` stores it in the Python global `_payload` and evaluates the fixed expression `run_json(_payload)`, so payload text is never executed as code.
5. `runner.py` writes the files to a fresh temporary directory and feeds input through `StringIO`. It captures stdout and stderr together, compiles `main.py`, optionally installs a tracer and executes. Extra checks run only after the sample passes, each in a new directory and namespace.
6. Kotlin polls `gym.take(id)` every 80 ms and parses the report on `Dispatchers.Default`. It checks for cancellation, then updates the UI and saves the draft and any win in one transaction. The host discards the used worker and warms a new one.

### Source map

All Kotlin files are in `app/src/main/java/dev/pygym/`.

| File | Responsibility |
|---|---|
| `MainActivity.kt` | Activity, screen switcher, bottom bar or rail, snackbar, share sheet |
| `Design.kt`, `Landscape.kt` | Material 3 theme, code colors, shared components, decorative Canvas header |
| `Learn.kt` | Learn dashboard, topic cards, lesson cards, Playground |
| `Profile.kt` | Welcome, Progress (stats and badges), Settings |
| `Editor.kt`, `CodeField.kt`, `Feedback.kt` | Responsive editor layout, highlighting and key handling, output diff, error card, variables, steps |
| `GymModel.kt` | Navigation, sessions, debounce, cancellation, run and save orchestration |
| `Models.kt` | Course parser, payload and report formats, grading, diff, error explanations, progress rules |
| `GymStore.kt` | SQLite schema and operations |
| `PythonEngine.kt` | WebView lifecycle, asset allowlist, request and poll loop, timeouts |
| `assets/course.json`, `assets/runtime/` | Lessons, plus `index.html`, `host.js`, `worker.js` and `runner.py`. Gradle adds the five Pyodide files. |

## Key code snippets

### Kotlin UI shell (`MainActivity.kt`)

```kotlin
class MainActivity : ComponentActivity() {
    private val model: GymModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent { GymApp(model, ::share) }
    }

    override fun onStop() {
        model.flush()          // queue pending edits before the process may die
        super.onStop()
    }
}
```

### Editor layout (`Editor.kt`)

Wide windows put the feedback beside the code. Compact windows stack them and fold the results away while the keyboard is open.

```kotlin
BoxWithConstraints(Modifier.padding(padding).fillMaxSize().imePadding()) {
    val wide = maxWidth >= 680.dp && maxHeight >= 230.dp
    if (wide) Row {
        Files(model, s, Modifier.weight(1.25f), canSideBySide = maxWidth * 0.55f >= 560.dp)
        FeedbackPanel(model, s, Modifier.weight(1f))
    } else Column {
        Files(model, s, Modifier.weight(if (collapse) 1f else 0.55f), canSideBySide = false)
        if (!collapse) FeedbackPanel(model, s, Modifier.weight(0.45f))
    }
}
```

### Syntax highlighting without moving the cursor (`CodeField.kt`)

```kotlin
val transform = remember(colors) {
    VisualTransformation { TransformedText(highlight(it.text, colors), OffsetMapping.Identity) }
}
BasicTextField(
    value = value,
    onValueChange = { onValueChange(autoIndent(value, it)) },   // keep indent, +4 after ':'
    visualTransformation = transform,
    modifier = Modifier.onPreviewKeyEvent { e ->                 // Tab, Shift+Tab, Ctrl+Enter
        ...
    },
)
```

### Run method (`GymModel.kt`)

```kotlin
fun run(debug: Boolean) {
    val s = session ?: return
    autoJob?.cancel(); runJob?.cancel()
    s.running = true
    val draft = s.draft(debug)
    runJob = viewModelScope.launch {
        val raw = engine.run(draft.payload(s.lesson))
        val report = withContext(Dispatchers.Default) { Report.parse(raw) }
        ensureActive()                                  // a newer edit wins
        s.report = report; s.stale = false; s.running = false
        val won = s.lesson?.takeIf { report.passed(it) }
        store.finishRun(SavedDraft(s.id, draft.main, draft.utils, draft.input, report.json, false), won?.id, today())
    }
}
```

### Execution harness (`runner.py`)

```python
def run_case(files, stdin_text, debug=False):
    folder = os.path.realpath(tempfile.mkdtemp(prefix="gym_"))
    ...                                   # write main.py and utils.py
    sys.stdin = io.StringIO(stdin_text)
    sys.stdout = sys.stderr = console     # 12,000-character limit, raises OutputLimit
    code = compile(files.get("main.py", ""), main_path, "exec")
    if tracer:
        sys.settrace(tracer.global_trace) # learner files only, at most 120 events
    exec(code, namespace)
```

### Feedback panel and grading (`Feedback.kt`, `Models.kt`)

```kotlin
fun passed(lesson: Lesson?) = lesson != null && status == RunStatus.Ok && problem == null &&
    failedCheck == null && output.trimEnd('\n') == lesson.expected

val diff = firstDifference(lesson.expected, r.output)        // line + column of first mismatch
r.problem?.let { p -> ErrorCard(p, es) { model.jumpTo(p.file, p.line) } }
// explain(SyntaxError "expected ':'") → "Add a colon at the end of the marked line on line 2. …"
```

## Dependencies

| Component | Version | Declared in |
|---|---|---|
| Gradle wrapper | 8.11.1 (SHA-256 pinned) | `gradle/wrapper/gradle-wrapper.properties` |
| Android Gradle plugin | 8.9.2 | `build.gradle` |
| Kotlin and Compose compiler plugin | 2.1.20 | `build.gradle` |
| JDK and JVM target | 17 | `app/build.gradle` |
| Compose BOM: UI, Foundation, Material 3, Material Icons Core | 2025.04.01 | `app/build.gradle` |
| `androidx.core:core-ktx` | 1.16.0 | `app/build.gradle` |
| Activity Compose | 1.10.1 | `app/build.gradle` |
| Lifecycle ViewModel Compose and Runtime Compose | 2.8.7 | `app/build.gradle` |
| Kotlin coroutines Android | 1.10.1 | `app/build.gradle` |
| Host tests | JUnit 4.13.2, Robolectric 4.14.1, Compose UI Test JUnit4, coroutines-test | `app/build.gradle` |
| Device tests | AndroidX Test Runner 1.6.2, AndroidX JUnit 1.2.1 | `app/build.gradle` |
| Python runtime | Pyodide 0.27.7 npm tarball, SHA-256 `89d5d952…dc343`, fetched by the `fetchPyodide` task | `app/build.gradle` |

Room and Firebase are not used. A single `SQLiteOpenHelper` covers four small tables without code generation, and a remote backend would add accounts and network permissions that version 1.0 avoids. The [growth plan](#growth-plan) describes when to add them.

## Data model

### Course (read-only, `assets/course.json`)

```text
Course { version, topics: [Topic] }
Topic  { id, level: 0|1|2, title{en,es}, blurb{en,es}, lessons: [Lesson] }
Lesson { id, title{en,es}, task{en,es}, hint{en,es},
         main, utils,              // starter files
         input, expected,          // sample case
         checks: [{input, expected}] }
```

### Learner data (`gym.db`, schema version 1)

| Table | Key | Columns |
|---|---|---|
| `config` | `id` = 1 (singleton) | `onboarded`, `goal`, `spanish` and `auto` (integers), `theme` and `lastLesson` (text) |
| `projects` | `id` (UUID text) | `name` (trimmed, at most 48 characters) and `created` (epoch ms) |
| `drafts` | `id` (lesson ID or project UUID) | `main`, `utils`, `input` and `lastRun` (the report JSON), plus `changed` (edits since that run) |
| `wins` | (`lesson`, `day`) | One row per lesson solved on an ISO local date. `INSERT OR IGNORE` prevents duplicate daily credit. |

### Derived progress and badges

Nothing below is stored. It is recomputed from `wins` and the current catalog.

| Measure | Rule |
|---|---|
| XP | Sum of `20 + 10 × level` over distinct solved lessons, giving 690 for the full course |
| Level | `1 + floor(XP / 100)`, so level 7 at 690 XP |
| Daily goal | Distinct lessons solved today |
| Current streak | Consecutive practice days ending today, or yesterday if today has no win yet |
| Badges | **First steps**: one solve. **Summit**: one complete topic. **On fire**: three days in a row. **Bug catcher**: lesson `debug`. **Explorer**: 200 XP. **Trailblazer**: every lesson. |

## Execution limits and privacy

| Limit | Value | Enforced by |
|---|---|---|
| Source | 50,000 UTF-16 units per file | `GymModel.edit` |
| Project input | 4,096 units. Lesson input is fixed. | `GymModel.editInput` |
| Worker startup | 30 s from request to dispatch | `host.js` |
| Execution | 5 s for the sample and extra checks combined | `host.js` |
| Android request | 38 s overall | `PythonEngine` |
| Console | 12,000 characters per case, then `OutputLimit` (a `BaseException`, so `except Exception` cannot hide it) | `runner.py` |
| Trace | 120 events. The trace is then marked truncated. | `runner.py` |
| Variables | 12 per snapshot. Names are cut to 40 characters and values to 95. | `runner.py` |
| Reply | Under 600,000 JavaScript string units | `host.js` |

The WebView loads `https://appassets.androidplatform.net/runtime/index.html`. `shouldInterceptRequest` serves only the nine runtime assets by exact name and returns 403 for anything else. File access, content access and network loads are disabled, and no JavaScript interface is exposed. The page's Content Security Policy limits scripts, workers and connections to its own origin.

Use the app for trusted practice code. Worker termination stops infinite loops, but it cannot guarantee protection against memory exhaustion or browser-engine flaws. Backups and device transfer are disabled for all learner data. Clearing app data or uninstalling removes everything. **Share** sends only a one-line text summary.

## Build and verification

```sh
export ANDROID_HOME=/path/to/android-sdk      # Platform 35, Build-Tools 35.0.0
./gradlew :app:assembleDebug :app:assembleDebugAndroidTest   # fetches + verifies Pyodide once
./gradlew :app:testDebugUnitTest :app:lintDebug
python3 -B tests/test_course.py               # host CPython: course + harness
python3 -m venv .venv && .venv/bin/python -m pip install playwright
CHROMIUM=/path/to/chrome .venv/bin/python tests/test_worker.py   # real Pyodide worker
./gradlew :app:connectedDebugAndroidTest      # on a device or emulator
```

The APK is written to `app/build/outputs/apk/debug/app-debug.apk`. WASM and ZIP assets are stored uncompressed.

## Status

See the README's "Verification" table for the results recorded for this build. The Android System WebView path (`DeviceTest.kt`) needs a device or an emulator with hardware acceleration. Before a public release:

- Run `DeviceTest` on physical devices.
- Repeat the core flows in airplane mode.
- Check rotation, the soft keyboard, large text and TalkBack.
- Produce an owner-signed release bundle.

## Growth plan

PyGym's content is meant to grow like community-contributed exercise libraries, without giving up offline use or review.

1. **Add an exercise.** Append it to `course.json` with a stable, unique `id`, English and Spanish `title`, `task` and `hint`, starter `main` and `utils`, a sample `input` and `expected`, and at least one extra `checks` case that defeats hard-coding.
2. **Make the starter teach.** It should fail for one clear reason, such as a missing colon, a wrong type or an off-by-one error, that the explanation table covers.
3. **Add a reference solution** under the same ID in `tests/solutions.json`. That file stays outside the APK. `test_course.py` requires every starter to fail and every solution to pass all cases, and `test_worker.py` repeats the solutions in real Pyodide.
4. **Review stable identifiers.** Drafts and wins reference lesson IDs, and XP is recomputed from the current catalog, so moving a lesson to another difficulty changes a returning learner's XP. Renaming an ID orphans its history.
5. **Plan schema changes.** `GymStore.onUpgrade` throws in version 1. Implement and test a migration before raising `VERSION`.
6. **Community contributions.** Accept pull requests that touch only `course.json` and `solutions.json`. Review authorship, license, correctness and both translations. Run the suites in an isolated CI job without secrets, because they execute submitted code.
7. **Downloadable course packs (future).** Add signed, versioned packs with schema validation, a rollback path and the bundled course as an offline fallback. That is the point to add the `INTERNET` permission, and optionally a backend such as Firebase for sync. Keep sync opt-in and keep local SQLite authoritative.
8. **Content roadmap.** Planned topics are comprehensions and generators, `dataclasses`, testing with `unittest`, `json` and `datetime`, and a capstone project series that uses both files. Further languages need only one more string in each `Tx` pair and interface strings in `tr()`.
