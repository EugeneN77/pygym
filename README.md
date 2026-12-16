# PyGym – 90 Days of Python for AI (Android)

An offline Android app that teaches Python for AI engineering, following the 90-day roadmap from
[this video](https://youtu.be/XK7IjeTLam8):

| Block | Days | Focus | Outcome |
|---|---|---|---|
| 1. Core Language | 1–30 | Variables, strings, lists, dicts, logic, loops, functions, modules, files, errors | A program that reads a file, processes it and handles bad input |
| 2. Python for AI | 31–60 | Secrets, HTTP, JSON, Anthropic SDK, chat history, Pydantic, retries, embeddings, RAG | A chatbot with validated, structured output and search |
| 3. Engineering Like a Pro | 61–90 | uv, Git, classes, type hints, asyncio, pytest, FastAPI, config/logging, deployment | A deployed, tested RAG assistant |

Each of the 30 lessons (3 days each) has:

- **Learn** – short explanations and key points
- **Examples** – syntax-highlighted code with a copy button; every runnable example's output was verified by actually running it
- **Practice** – an exercise with a hint and solution
- **Quiz** – 3 questions with explanations; passing marks the lesson complete

The app also tracks your progress and daily streak, has a "Quick quiz" that mixes questions from lessons you've finished, and links to each block's part of the video.

## Install

Download `app-release.apk` from the latest **Android build** GitHub Actions run (Artifacts), copy it to
your phone and open it (allow "install unknown apps"). Requires Android 8.0+.

## Build

```bash
python3 tools/build_curriculum.py      # regenerate + verify app/src/main/assets/curriculum.json
./gradlew testDebugUnitTest assembleRelease
# APK: app/build/outputs/apk/release/app-release.apk
```

Lesson content lives in `tools/content/block{1,2,3}.py` as plain Python data. Edit it there, then rerun the build script.
The release APK is signed with the debug key so it can be sideloaded. Use your own signing key before publishing to Google Play.

Screenshots: `./gradlew testDebugUnitTest -Dscreenshots=true` writes PNGs to `app/build/screenshots/`.
