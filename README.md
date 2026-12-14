# PyGym — Learn Python on Android

An Android app that teaches Python from first steps to advanced topics: **165 lessons** in 11 modules, **498 quiz questions**, **22 auto-graded coding challenges**, 11 module exams and a real offline Python 3.13 playground. Progress is tracked on the device; nothing leaves it.

| Module | Level | Topics |
|---|---|---|
| 1. Getting Started | Beginner | print, variables, numbers, strings, f-strings, input, types |
| 2. Control Flow | Beginner | if/elif/else, loops, break/continue, match, truthiness |
| 3. Data Structures | Beginner | lists, tuples, sets, dicts, unpacking, enumerate, zip |
| 4. Functions | Beginner | parameters, *args/**kwargs, scope, lambdas, recursion, type hints |
| 5. Intermediate Python | Intermediate | comprehensions, generators, exceptions, files, modules |
| 6. Object-Oriented Programming | Intermediate | classes, inheritance, properties, dunder methods, ABCs |
| 7. The Standard Library | Intermediate | math, random, datetime, collections, itertools, json, re |
| 8. Defensive Security with Python | Intermediate | security mindset, hashing, password storage and strength, `secrets`, HMAC, why classical/XOR ciphers fail, authenticated encryption, input validation, SQL injection and path traversal prevention, dangerous functions, log analysis, secrets management |
| 9. Iterators, Generators & Decorators | Advanced | iterator protocol, closures, decorators, context managers, dataclasses, descriptors |
| 10. Advanced Python | Advanced | generics, protocols, pattern matching, memory, threads, multiprocessing, asyncio |
| 11. Professional Python | Advanced | logging, testing, mocking, profiling, packaging, SQLite, APIs, design patterns |

## Features
- 165 lessons, 258 code examples with syntax highlighting, 498 quiz questions
- Quizzes give instant feedback and explanations, and shuffle answer order on every attempt
- A lesson is complete at ≥ 60% on its quiz; XP, daily streaks, accuracy and best score per lesson are saved
- Progress dashboard by level and module, bookmarks, full-text lesson search
- **Python Playground**: a code editor that runs real Python 3.13 on the device (via [Chaquopy](https://chaquo.com/chaquopy/)), offline. Syntax highlighting, line numbers, auto-indent, a symbol bar for `: ( ) [ ] =` etc., an input box for `input()`, readable tracebacks, and a 10-second limit that stops infinite loops. Every runnable lesson example has a **Try it** button that opens it in the Playground.
- **Auto-graded coding challenges** (2 per module, 22 total): write a function or class, tap *Run tests*, and hidden tests check it instantly with a per-test report. Hints on demand; a model solution unlocks after two attempts.
- **Review your mistakes**: every question answered wrong joins a review queue; answering it right later clears it.
- **Module exams**: 20 random questions drawn from a module's lessons, pass at 70%, with a first-pass XP bonus and a badge.
- **Colorblind-friendly**: an Okabe–Ito based palette that stays distinguishable with red-green and blue-yellow colorblindness, ≥ 4.5:1 text contrast in light and dark themes, and level/answer state is never shown by color alone (level bars ▮▯▯, ✓/✗ and words).
- Works fully offline; light and dark theme; no ads, no accounts, no analytics

## Security and privacy
See [SECURITY.md](SECURITY.md) for the threat model and hardening, and [PRIVACY.md](PRIVACY.md) for the privacy policy. In short: the app has **no network permission**, learner code runs in a separate sandboxed process that is killed if it hangs, and only learning progress is stored (in app-private storage).

## Store listing
`store/` holds the Google Play listing text (`listing.md`), phone screenshots (1080×1920), the 1024×500 feature graphic and the 512×512 icon. `store/render_store_assets.js` regenerates the graphics from the screenshot tests' output.

## Project layout
```
app/                      Android app (Kotlin, Jetpack Compose, Material 3)
  src/main/python/runner.py     runs Playground code: captures output/stdin, time limit
  src/main/assets/lessons.json   generated course content (do not edit by hand)
  src/test/                     Robolectric tests + Roborazzi screenshot tests
content/m01_*.py … m11_*.py     lesson source, written in a small Python DSL (content/_dsl.py)
content/challenges.py           coding challenges: prompt, starter code, hidden tests, hint, solution
tools/build_content.py          builds lessons.json from content/
```

## Editing lessons
Lessons are authored in `content/*.py`. After changing them run:

```
python3 tools/build_content.py
```

The build **executes every example** to capture its real output, and **runs the code of every "what does this print?" question** to check that the marked answer matches. It fails if anything is wrong, and checks that there are exactly 165 lessons (15 per module). It also grades every challenge's model solution (must pass all tests) and its starter code (must fail) with the same grader the app uses.

## Building the app
Requires JDK 17+, the Android SDK (platform 37.2, build-tools 37) and a Python 3.13 on the build machine (Chaquopy uses it to compile `runner.py`; pass `-PbuildPython=/path/to/python3.13` if it isn't found automatically).

```
./gradlew assembleDebug          # app/build/outputs/apk/debug/app-debug.apk
./gradlew testDebugUnitTest      # unit + screenshot tests (screenshots in app/build/screenshots)
```

### Release
The release build is minified and resource-shrunk. To sign it, create an upload key and a `keystore.properties` (see `keystore.properties.example`; both are git-ignored), or set `PYGYM_KEYSTORE`, `PYGYM_KEYSTORE_PASSWORD`, `PYGYM_KEY_ALIAS` and `PYGYM_KEY_PASSWORD`. Then:

```
./gradlew bundleRelease          # app/build/outputs/bundle/release/app-release.aab -> upload to Play Console
```
