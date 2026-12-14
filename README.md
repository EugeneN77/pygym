# PyGym — Learn Python on Android

An Android app that teaches Python from first steps to advanced topics: **165 lessons** in 11 modules, each with an explanation, runnable-looking examples with their real output, and a practice quiz. Progress is tracked on the device.

| Module | Level | Topics |
|---|---|---|
| 1. Getting Started | Beginner | print, variables, numbers, strings, f-strings, input, types |
| 2. Control Flow | Beginner | if/elif/else, loops, break/continue, match, truthiness |
| 3. Data Structures | Beginner | lists, tuples, sets, dicts, unpacking, enumerate, zip |
| 4. Functions | Beginner | parameters, *args/**kwargs, scope, lambdas, recursion, type hints |
| 5. Intermediate Python | Intermediate | comprehensions, generators, exceptions, files, modules |
| 6. Object-Oriented Programming | Intermediate | classes, inheritance, properties, dunder methods, ABCs |
| 7. The Standard Library | Intermediate | math, random, datetime, collections, itertools, json, re |
| 8. Iterators, Generators & Decorators | Advanced | iterator protocol, closures, decorators, context managers, dataclasses, descriptors |
| 9. Advanced Python | Advanced | generics, protocols, pattern matching, memory, threads, multiprocessing, asyncio |
| 10. Professional Python | Advanced | logging, testing, mocking, profiling, packaging, SQLite, APIs, design patterns |
| 11. Defensive Security with Python | Intermediate | security mindset, hashing, password storage and strength, `secrets`, HMAC, why classical/XOR ciphers fail, authenticated encryption, input validation, SQL injection and path traversal prevention, dangerous functions, log analysis, secrets management |

## Features
- 165 lessons, 258 code examples with syntax highlighting, 498 quiz questions
- Quizzes give instant feedback and explanations, and shuffle answer order on every attempt
- A lesson is complete at ≥ 60% on its quiz; XP, daily streaks, accuracy and best score per lesson are saved
- Progress dashboard by level and module, bookmarks, full-text lesson search
- **Python Playground**: a code editor that runs real Python 3.13 on the device (via [Chaquopy](https://chaquo.com/chaquopy/)), offline. Syntax highlighting, line numbers, auto-indent, a symbol bar for `: ( ) [ ] =` etc., an input box for `input()`, readable tracebacks, and a 10-second limit that stops infinite loops. Every runnable lesson example has a **Try it** button that opens it in the Playground.
- Works fully offline; light and dark theme

## Project layout
```
app/                      Android app (Kotlin, Jetpack Compose, Material 3)
  src/main/python/runner.py     runs Playground code: captures output/stdin, time limit
  src/main/assets/lessons.json   generated course content (do not edit by hand)
  src/test/                     Robolectric tests + Roborazzi screenshot tests
content/m01_*.py … m11_*.py     lesson source, written in a small Python DSL (content/_dsl.py)
tools/build_content.py          builds lessons.json from content/
```

## Editing lessons
Lessons are authored in `content/*.py`. After changing them run:

```
python3 tools/build_content.py
```

The build **executes every example** to capture its real output, and **runs the code of every "what does this print?" question** to check that the marked answer matches. It fails if anything is wrong, and checks that there are exactly 165 lessons (15 per module).

## Building the app
Requires JDK 17+, the Android SDK (platform 35) and a Python 3.13 on the build machine (Chaquopy uses it to compile `runner.py`; pass `-PbuildPython=/path/to/python3.13` if it isn't found automatically).

```
./gradlew assembleDebug          # app/build/outputs/apk/debug/app-debug.apk
./gradlew testDebugUnitTest      # unit + screenshot tests (screenshots in app/build/screenshots)
```

The release build (`assembleRelease`) is minified and needs your own signing config.
