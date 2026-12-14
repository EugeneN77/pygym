# PyGym AI: Python for AI in 90 days (Android + desktop website)

An offline Android app that teaches Python for AI engineering in 90 daily lessons, following
the 90-day plan from [this video](https://youtu.be/XK7IjeTLam8):

| Block | Days | Focus | Outcome |
|---|---|---|---|
| 1. Core Language | 1–30 | Variables, strings & f-strings, lists & dicts, control flow, functions, modules, comprehensions, files, `try/except` | A program that reads a file, processes it and handles bad input without crashing |
| 2. Python for AI | 31–60 | JSON, HTTP & secrets, the Anthropic SDK, structured output & Pydantic, tool use, retries, embeddings, RAG | A chatbot that returns validated, structured data with a working search tool |
| 3. Engineering Like a Pro | 61–90 | uv, IDEs, Git/GitHub, classes & type hints, asyncio, pytest & mocking, FastAPI, Docker, deployment, evals | A deployed RAG assistant with a clean repo and a one-command setup |

## What's in a day

- **Learn**: a short explanation plus code examples. Tap **Try it** to open an example in the Playground.
- **Quiz**: three multiple-choice questions, each with an explanation.
- **Practice**: a coding exercise you write on the phone, checked automatically.
- A day completes when you finish the quiz and pass the exercise. Progress, a daily streak and
  your code drafts are saved on the device.

Code runs on a **real Python 3.13 interpreter embedded in the app**
([Chaquopy](https://chaquo.com/chaquopy/)), so everything works offline. `input()` reads from an
Input box, and loops that never end are stopped after 8 seconds. Examples that need the internet
or third-party packages (the Anthropic SDK, FastAPI, uv, Docker) are labelled
**Run on your computer**. Their exercises use small stand-ins built from the standard library
instead, for example a fake LLM client with the same shape as the SDK.

## Install

Download the APK from the latest **Build APK** run under GitHub Actions (artifact `pygym-apk`),
or build it yourself:

```bash
./gradlew assembleDebug        # needs JDK 17+ and the Android SDK (platform 35)
adb install app/build/outputs/apk/debug/app-debug.apk
```

The APK includes the interpreter for `arm64-v8a` (phones) and `x86_64` (emulators).

## Use it on your computer (website)

The same course runs as a local website, so you can study on a PC with a full keyboard.
You need Python 3.10 or newer and nothing else.

```bash
git clone https://github.com/EugeneN77/pygym.git
cd pygym
python web/server.py        # on macOS/Linux this may be python3
```

Your browser opens http://127.0.0.1:8765. Press Ctrl+C in the terminal to stop.

- Lessons, quizzes and checks are the same as in the app (it reads `app/src/main/assets/curriculum.json`).
- Your code runs in the Python on your computer, so packages you install with `pip`
  (`anthropic`, `pydantic`, `fastapi`...) work in the Playground and in the examples
  marked "Needs packages".
- Each run is stopped after 30 seconds. Files your programs write go to `~/.pygym/sandbox`.
- Progress is saved in your browser; it isn't synced with the phone.
- The server only listens on your own machine (127.0.0.1), and only pages it served can run code.
  Options: `--port 9000`, `--no-browser`.

## Editing lessons

The lessons are written as Python data in `content/block1.py`, `block2.py` and `block3.py`.
After you change them, regenerate the app's lesson file:

```bash
python3 content/build.py
```

The build script runs **every runnable example** and stores its output, which the app shows
under each example. It also checks that **every exercise solution passes its check**, that every
starter compiles, and that no starter already passes. It refuses to write
`app/src/main/assets/curriculum.json` if anything fails. CI runs the same validation.

## Project layout

```
app/src/main/java/com/pygym/app/
  MainActivity.kt          navigation + bottom bar
  AppViewModel.kt          state, progress, code execution
  data/                    curriculum model, progress store
  python/PythonRunner.kt   bridge to the embedded interpreter
  ui/                      screens, code editor, syntax highlighter, Markdown
app/src/main/python/pygym_runner.py   runs learner code: output capture, input(), timeouts, checks
content/                              lesson sources + build/validation script
web/server.py                         local website server (standard library only)
web/static/                           the website: index.html, app.js, style.css
```
