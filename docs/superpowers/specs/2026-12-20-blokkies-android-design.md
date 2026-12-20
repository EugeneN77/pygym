# Blokkies — Android crossword app: design

Date: 2026-12-20 · Status: awaiting approval

## Intent

A crossword app for Android phones and tablets that feels like solving a printed A4 puzzle
page, but never runs out. It plays in English or Afrikaans, in two grid styles, at four
difficulty levels, and you fill it in by typing or by writing letters with a stylus.

The web prototype in `prototypes/crossword/` settled the look and the flow. The user liked
both grid styles and asked for language, style and difficulty to be chosen in Settings and
remembered.

## Goals

- **Two grid styles**, both kept:
  - **A · Clues in the grid**: clues printed inside squares, arrows point to the answers.
  - **B · Newspaper**: black squares, numbered starts, Across and Down clue lists.
- **A4 page**: every puzzle is a 15 × 21 grid (A4 proportions) drawn as a page.
- **Daily puzzle**: one per day for each language × style × difficulty. Every device gets
  the same one, built from the date, with no server. A new day starts at local midnight.
- **Endless**: "New puzzle" makes a fresh grid on the device, any number of times.
- **Settings**: language (English, Afrikaans), style (A, B), difficulty (Easy, Medium,
  Hard, Expert). First run asks language, then style; difficulty starts at Medium. All are
  changeable in Settings and remembered. The app's own text follows the chosen language.
- **Difficulty** (as in the prototype):

  | Level  | Words used          | Letters filled in | Help                               |
  |--------|---------------------|-------------------|------------------------------------|
  | Easy   | up to 6 letters     | about 25%         | wrong letters marked as you type   |
  | Medium | all                 | about 8%          | Check, Reveal letter, Reveal word  |
  | Hard   | 4 letters or more   | none              | Check, Reveal letter, Reveal word  |
  | Expert | 5 letters or more   | none              | Check only                         |

- **Zoom**: pinch, pan, zoom buttons, "whole page". Tapping a square while the whole page
  is showing zooms in until the squares (and style A's clues) are readable.
- **Typing**: in-app A–Z keyboard (can be hidden) and hardware keyboards (letters,
  backspace, arrows, Tab for next clue, Space to switch direction).
- **Stylus**: write a capital letter in a square. Stylus writes, fingers move the page.
  A "finger writes" toggle is there for people without a stylus.
- **Progress**: saved as you go; a Continue list of recent endless puzzles; a Solved screen
  with your time.

## Non-goals (v1)

- iPhone or web versions, accounts, cloud sync, leaderboards, multiplayer.
- Ads and in-app purchases.
- A Play Store listing. v1 is an APK to install directly; the Play Store needs the user's
  developer account and comes later.
- Cryptic clues, or different clue wording per difficulty.
- Printing or PDF export.

## Anti-goals (would make it a failure even if it "works")

- Style A clue squares that can't be read without fiddling.
- Handwriting that fights you: a misread letter must be one tap to fix.
- Lost progress when the app is closed, killed or switched away from.
- Grids that look broken: stray letters forming non-words, answers without clues,
  repeated words in one puzzle.

## Constraints

- **Offline.** Everything works without internet, except the one-time download of the
  handwriting model (about 20 MB). Until that download finishes, the built-in fallback
  recogniser from the prototype is used.
- **Android 8.0 (API 26) and up**, targeting the current API level. Portrait first;
  landscape and tablets work.
- **No emulator in the build environment.** Checks are JVM unit tests, Compose screenshots
  rendered on the JVM, and the user trying the APK on their own device.
- **Accents.** Afrikaans letters with accents are entered without them (ê → E, ë → E), as
  printed puzzles do. Clues keep their accents.

## Approaches considered

1. **Native Kotlin + Jetpack Compose. Chosen by the user.** It gives the best stylus
   handling (Google ML Kit's on-device handwriting recognition, and Compose tells stylus
   from finger), smooth zooming on a canvas, and it's ready for the Play Store later.
2. **Wrap the web prototype in an Android WebView.** Fastest, but handwriting stays rough
   and it feels less like a real app.
3. **Flutter.** Only pays off with an iPhone version, which isn't planned.

## Design

### Project layout

One Gradle project at `android/` in this repo, single app module, package `app.blokkies`:

- `puzzle`: plain Kotlin, no Android code. Word-list parsing, seeded random numbers,
  the generator, numbering, difficulty word filters and filled-in letters. Unit tested.
- `ink`: stroke model, a `Recogniser` interface, the ML Kit implementation, and the
  fallback point-cloud recogniser (a port of `ink.js`). Both return candidates limited
  to A–Z.
- `data`: settings in Jetpack DataStore; per-puzzle progress; the recent-puzzles list.
- `ui`: Compose screens (Language, Style pick, Home, Play, Settings, Clue list, Solved),
  the grid canvas, the keyboard.

### Puzzle generation

This ports the prototype's algorithm (`prototypes/crossword/gen.js`):
- **Placement:** freeform placement on 21 × 15, best of 8 seeded attempts, scored by
  crossings.
- **Style B:** the squares before and after each answer become black.
- **Style A:** every answer needs a clue square just before its first letter. A clue
  square holds at most two clues: one pointing right (top half) and one pointing down
  (bottom half). Squares left over are plain shaded squares.
- **Rules both styles follow:** no letter may touch a parallel answer side-on unless it's
  a crossing, every answer comes from the word list with its clue, and no word repeats in
  a puzzle.
- **Same puzzle everywhere:** the same (language, style, difficulty, date or puzzle
  number) gives the same grid on every device. That needs a fixed random generator
  (mulberry32 seeded by FNV-1a of the key, as in the prototype) and the word list in a
  fixed order. Editing a word list changes later puzzles; that's acceptable.
- **Speed:** generation runs off the main thread (about 15 ms per puzzle in the prototype).

### Word lists

- **Files:** `assets/words/en.tsv` and `af.tsv`, one `WORD<TAB>clue` per line. Clues stay
  short, at most about 25 characters, so they fit in a square.
- **Size:** v1 aims for about 2,000 entries per language, starting from the prototype's
  ~300. More words make denser grids and fewer repeats across days.
- **Review:** I draft them; the Afrikaans list should be checked by a native speaker
  before anyone else uses the app.

### Grid, zoom and drawing

- **Drawing:** a Compose `Canvas` draws the A4 page in world units (40 per square) under
  a scale-and-offset transform. Text uses `TextMeasurer`. Style A clue text is fitted to
  its square once per puzzle and cached.
- **Gestures:** a custom `pointerInput` handler.
  - Stylus: ink.
  - One finger: tap selects, drag pans.
  - Two fingers: pinch-zoom and pan.
  - Mouse wheel: zooms.
- **Zoom range:** from slightly smaller than the whole page up to 220 px per square.
- **Selecting:**
  - Tap a square to select it; tap it again to switch Across/Down.
  - In style A, tapping a clue selects its answer.
  - The current answer is highlighted, the current square in stronger yellow.
- **Look:** as the prototype. Graphite surroundings, a white page, highlighter yellow for
  selection, red for mistakes, filled-in letters in grey. Fonts are Libre Franklin and
  Archivo Narrow, bundled (open licence). The dark theme keeps the idea with a dimmer page.

### Input

- **Keyboard:** a QWERTY A–Z keyboard with Delete. Typing fills the square and moves
  along the answer, skipping filled-in letters. Delete clears the square, or steps back
  and clears.
- **Stylus:**
  - Strokes are kept in page coordinates.
  - A letter is read when the pen has rested for 650 ms, or when the pen starts a new
    stroke away from the current letter. That way you can write several squares in a row.
  - The target square is the one under the centre of the ink. The best A–Z candidate
    fills it, and a "Not right?" row shows the next five for 6 seconds.
  - A pen tap selects a square.
  - Finger touches are ignored while the stylus is touching or hovering (palm rejection).
  - Writing on a filled-in letter is ignored, with a short message.
- **Handwriting model:** ML Kit Digital Ink with the English model, which covers the
  capital letters both languages need. It downloads on first launch; until it's there,
  the fallback recogniser is used.

### Saving

- **Settings:** language, style, difficulty, finger-writes and keyboard-shown, in
  DataStore.
- **Progress:** stored per puzzle key: letters entered, time taken, solved. It saves on
  every change (debounced) and when the app goes to the background.
- **Recent puzzles:** the last 12 endless puzzles, for the Continue list.

### Screens

As in the prototype:
- **First run:** Language, then Style (live previews of both styles).
- **Home:** today's puzzle card (preview, style, difficulty, progress), New puzzle,
  Continue list, Settings gear.
- **Play:**
  - Top bar: back, title, timer, keyboard toggle, menu.
  - Clue bar: previous and next clue; tap it to open the clue list.
  - The page, with floating zoom buttons and the pen toggle.
  - The "Not right?" row and the keyboard.
  - The menu has Check, Reveal letter and Reveal word (hidden on Expert), and
    Clear all (asks first).
- **Settings:** Language, Style (with previews), Difficulty (with a one-line explanation
  of each level).
- **Solved:** time taken, Next puzzle, Home.

### Testing

- **Generator:**
  - every letter square belongs to at least one answer;
  - each answer is from the list, with its clue;
  - there are no unintended letter runs;
  - in style A, every answer has its clue square;
  - the same key gives the same grid;
  - no word repeats.
  - Run over 200 seeds per language, style and difficulty.
- **Difficulty:** word filters, share of filled-in letters, Expert hides Reveal.
- **Progress:** saving and loading gives the same state back.
- **Fallback recogniser:** on distorted synthetic letters, at least 90% first guess and
  99% within the top three.
- **Screenshots:** Home, Settings, and Play in both styles, rendered on the JVM.
- **On the user's device:** stylus feel, zoom feel, readability.

### Delivery

- **APK:** sent in the chat to install directly. It's signed with a debug key committed
  to the repo, so later builds install over earlier ones without losing progress. A debug
  key is not a secret; Play Store release signing comes later.
- **Source:** committed on the working branch.

## Left to the builder

Library versions, the progress storage format, animation details, the app icon, and how
the code splits into files.

## Calls made without asking (please check)

- The app is called **Blokkies**.
- The daily puzzle is the same for everyone, separately for each difficulty.
- Difficulty starts at Medium and isn't asked on first run.
- v1 is an APK you install directly, not on the Play Store yet.
- About 2,000 words per language, the Afrikaans list to be checked by a native speaker.
- Stylus handwriting needs internet once, to download the handwriting model.
- Only today's daily puzzle is offered; there's no archive of past days in v1. A
  half-finished daily stays saved, but it's no longer reachable from Home once the day ends.
