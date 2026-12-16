# PyGym – 90 Days of Python for AI (Android)

An offline Android app that teaches Python for AI engineering, with a built-in Python IDE. It follows the 90-day roadmap from
[this video](https://youtu.be/XK7IjeTLam8):

| Block | Days | Focus | Outcome |
|---|---|---|---|
| 1. Core Language | 1–30 | Variables, strings, lists, dicts, logic, loops, functions, modules, files, errors | A program that reads a file, processes it and handles bad input |
| 2. Python for AI | 31–60 | Secrets, HTTP, JSON, the Anthropic SDK, chat history, structured output, retries, embeddings, RAG | A chatbot with validated, structured output and search |
| 3. Engineering Like a Pro | 61–90 | uv, Git, OOP, clean code, generators, asyncio, pytest, FastAPI, production, deployment, agents | A deployed, tested AI assistant |

## What's inside

- **312 lessons** in 30 units, each assigned to a day of the plan. Lessons combine explanations, tips, runnable examples, a "Try it" challenge and a quiz.
- **20 guided projects** (60 steps), from a number-guessing game to a tool-using agent and a mini vector database.
- **624 quiz questions** with explanations, plus a Quick quiz drawn from the lessons you've finished.
- **A Python IDE (the Code tab).** It runs real CPython 3.13 on the device, fully offline, through [Chaquopy](https://chaquo.com/chaquopy/), and has:
  - an editor with syntax highlighting, line numbers, auto-indent, undo/redo and a symbol bar;
  - files and samples;
  - an interactive console with `input()` support and a Stop button.
- **Run, Edit and auto-check from the lessons.** Every example has ▶ Run and Edit buttons. "Solve in the IDE" opens a challenge file, and the app checks your output automatically.
- **Progress tracking**: a streak, a 90-day map and stats.

Every runnable example's output in the app was produced by actually running it.

## Install

Download `app-release.apk` from the latest **Android build** GitHub Actions run (Artifacts), copy it to
your phone and open it (allow "install unknown apps"). It needs Android 8.0 or newer on an arm64 or x86_64 device.

## Build

```bash
python3 tools/build_course.py          # compile tools/course/**/*.md -> app/src/main/assets/course.json, running every example
python3 -m pytest tools/tests          # tests for the in-app Python runner
./gradlew testDebugUnitTest assembleRelease
# APK: app/build/outputs/apk/release/app-release.apk
```

You need Python 3.13 on the build machine, because Chaquopy builds with the version it embeds.

Lessons are Markdown files in `tools/course/` (`b1`–`b3` hold the units, `projects/` the guided projects).
The format is documented at the top of `tools/build_course.py`:

- ```` ```py ```` blocks are run, and their output is compared with the ```` ```out ```` block that follows.
- `--update-outputs` rewrites those outputs.
- `### Try it` and `### Quiz` sections become challenges and quizzes.

The release APK is signed with the debug key so it can be sideloaded. Use your own signing key before publishing to Google Play.

Screenshots: `./gradlew testDebugUnitTest -Dscreenshots=true` writes PNGs to `app/build/screenshots/`.
