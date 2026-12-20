# Blokkies Android App Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the native Android crossword app described in the spec: A4 grids in two styles, daily + endless puzzles, English/Afrikaans, four difficulty levels, typing and stylus handwriting, zoom.

**Architecture:**
- **Layers:** a plain-Kotlin core (`puzzle`, `game`) holds the generator and solving rules and is fully unit tested on the JVM. Thin Android layers sit on top: `data` (DataStore + files), `ink` (ML Kit + fallback recogniser) and `ui` (Compose).
- **Screens:** switched by a state enum in `MainActivity`; no navigation library.
- **Text:** UI strings come from an in-code table per language, because the app language is a setting, not the phone's language.

**Tech Stack:**
- Build: Kotlin 2.0.21, AGP 8.7.3, Gradle 8.14.3 (wrapper), compileSdk/targetSdk 35, minSdk 26.
- UI: Jetpack Compose (BOM 2024.12.01).
- Data: DataStore Preferences 1.1.1, kotlinx-serialization-json 1.7.3.
- Handwriting: ML Kit `digital-ink-recognition` 18.1.0.
- Tests: JUnit 4, kotlinx-coroutines-test, Robolectric 4.14 + Roborazzi 1.39 for JVM screenshots.

**Spec:** `docs/superpowers/specs/2026-12-20-blokkies-android-design.md`. The prototype in `prototypes/crossword/` is the reference for algorithms, copy and colours.

## Global Constraints

- **Grid and page:** grid 21 rows × 15 columns. The page in world units is 660 × 933, squares are 40, the grid origin is (30, 63).
- **Daily puzzle:** one per language × style × difficulty, the same on every device, and the day starts at local midnight.
- **Puzzle key:** `"{lang}:{style}:{difficulty}:d:{yyyy-MM-dd}"` or `"{lang}:{style}:{difficulty}:n:{number}"`, where lang ∈ en|af, style ∈ arrow|news and difficulty ∈ easy|medium|hard|expert. The seed is `fnv1a(key)`.
- **Difficulty:**
  - EASY: words ≤ 6 letters, 25% of letters filled in, wrong letters marked live, reveal allowed.
  - MEDIUM: all words, 8% filled in, reveal allowed.
  - HARD: words ≥ 4 letters, none filled in, reveal allowed.
  - EXPERT: words ≥ 5 letters, none filled in, no reveal.
  - The default is MEDIUM.
- **Accents:** Afrikaans letters with accents are entered without them (ê → E). Clues keep their accents.
- **Offline:** everything works offline, except the one-time ML Kit model download (English model, "en-US"). Until it has downloaded, the fallback recogniser is used.
- **Stylus timing:** a letter is read after 650 ms of rest, or when a new stroke starts more than 0.45 squares outside the current ink. The "Not right?" row shows the next 5 candidates for 6 s.
- **Zoom:** scale ranges from 0.9 × fit to 220 px per square. Tapping a square while squares are drawn smaller than 30 px (newspaper) or 40 px (clues-in-grid) zooms to 46 px or 64 px.
- **Saving:** progress is saved debounced at 300 ms after each change and when the app goes to the background. The recent list keeps 12 endless puzzles.
- **Copy:** UI text, colours and fonts (Libre Franklin, Archivo Narrow, bundled, OFL) are as in `prototypes/crossword/app.js` and `index.html`.
- **Signing:** debug builds are signed with `android/keystore/debug.keystore`, committed (store/key password `android`, alias `androiddebugkey`).

## Review Focus

1. **App killed or rotated mid-puzzle:** letters, time and selection come back. Test: Task 8 `PlayViewModelTest.savesAfterTyping` and `restoresFromStore`.
2. **App left open past midnight:** Home shows the new day's puzzle when it resumes. Test: Task 9 `HomeStateTest.todayFollowsClock`.
3. **Language or difficulty switched mid-puzzle:** the old puzzle's progress is kept and comes back when you switch back. Test: Task 3 `PuzzleSpecTest.keysDifferPerSetting`, plus Task 5 `ProgressStoreTest.keepsSeparateKeys`.
4. **Palm on the screen while writing with the pen:** finger touches are ignored while the stylus is down or hovering. Test: Task 7 `InputRouterTest.ignoresTouchWhilePenActive`.
5. **A letter written across a square border:** it lands in the square under the centre of the ink, and writing on a filled-in letter changes nothing. Test: Task 6 `InkTargetTest`, plus Task 4 `GameTest.writeOnGivenIsRejected`.

---

### Task 1: Project scaffold, SDK and signed debug build

**Files:**
- Create: `android/settings.gradle.kts`, `android/build.gradle.kts`, `android/gradle.properties`, `android/gradle/libs.versions.toml`, gradle wrapper files, `android/app/build.gradle.kts`, `android/app/src/main/AndroidManifest.xml`, `android/app/src/main/java/app/blokkies/MainActivity.kt`, `android/keystore/debug.keystore`, `android/README.md`, `android/.gitignore`
- Test: `android/app/src/test/java/app/blokkies/SmokeTest.kt`

**Interfaces:**
- Produces: the Gradle module `:app`, namespace and applicationId `app.blokkies`, and the version catalog aliases used by later tasks.

- [ ] **Step 1:** Install the SDK at `/root/android-sdk` (platform 35, build-tools 35.0.0, platform-tools) and write `android/local.properties` (gitignored) with `sdk.dir`.
- [ ] **Step 2:** Generate the keystore: `keytool -genkeypair -keystore android/keystore/debug.keystore -storepass android -keypass android -alias androiddebugkey -dname "CN=Android Debug,O=Android,C=US" -keyalg RSA -validity 10000`.
- [ ] **Step 3:** Write the build files with the Tech Stack versions, the Compose and serialization plugins, a `debug` signingConfig pointing at the keystore, and `testOptions.unitTests.isIncludeAndroidResources = true`. Write a `MainActivity` that shows "Blokkies".
- [ ] **Step 4:** Write `SmokeTest.oneIsOne`.
- [ ] **Step 5:** Run `cd android && ./gradlew testDebugUnitTest assembleDebug`. Expected: BUILD SUCCESSFUL, and `app/build/outputs/apk/debug/app-debug.apk` exists.
- [ ] **Step 6:** Commit with "Android: project scaffold with committed debug key".

### Task 2: Word lists and the generator (plain Kotlin)

**Files:**
- Create: `app/src/main/java/app/blokkies/puzzle/{Rng.kt,WordList.kt,Puzzle.kt,Generator.kt}`
- Create: `app/src/main/assets/words/en.tsv` and `af.tsv`, converted from `prototypes/crossword/words.js` (`|` becomes a tab).
- Test: `app/src/test/java/app/blokkies/puzzle/{WordListTest.kt,GeneratorTest.kt}`

**Interfaces:**
- `class Mulberry32(seed: Int) { fun next(): Double }` returns values in [0,1), bit-identical to the prototype's `rng`. Also `fun fnv1a(s: String): Int`.
- `data class Entry(val word: String, val clue: String)`. `fun normalizeWord(raw: String): String` strips accents (NFD) and keeps only uppercase A–Z. `fun parseWordList(tsv: String): List<Entry>` skips blank and `#` lines, words shorter than 3 letters and duplicates, keeping file order.
- `enum class Style(val code: String) { ARROW("arrow"), NEWS("news") }`
- `object CellType { const val EMPTY: Byte = 0; LETTER = 1; STOP = 2; CLUE = 3 }`
- `data class Word(val id: Int, val answer: String, val clue: String, val row: Int, val col: Int, val down: Boolean, val number: Int)` with `val length`.
- `class Puzzle(rows, cols, style, type: ByteArray, solution: CharArray, acrossWord: IntArray, downWord: IntArray, clueAcross: IntArray, clueDown: IntArray, number: IntArray, words: List<Word>, given: BooleanArray)`, with `fun cellsOf(w: Word): IntArray`, `fun wordAt(cell: Int, down: Boolean): Word?` and `fun isLetter(cell: Int): Boolean`.
- `object Generator { fun generate(entries: List<Entry>, seed: Int, style: Style, rows: Int = 21, cols: Int = 15, tries: Int = 8): Puzzle }`. This is a faithful port of `gen.js` (`attempt`, `check`, `place`, `best`, the pass loop, numbering). Attempt t uses `Mulberry32(seed + t * 7919)`, and the attempt with the most LETTER+CLUE squares wins. `given` is all false.

- [ ] **Step 1: Failing tests**
  - `WordListTest.normalizesAccents`: `normalizeWord("Wêreld") == "WERELD"` and `normalizeWord("spieël") == "SPIEEL"`.
  - `WordListTest.parsesAndDedupes`: `"KAT\tMiaau-dier\nkat\tdup\nBY\tx"` gives `[Entry("KAT","Miaau-dier")]`.
  - `GeneratorTest.rngMatchesPrototype`: the first 3 values of `Mulberry32(1234567)` equal the prototype's output; record them with `node` from `gen.js` before writing the test.
  - `GeneratorTest.validGrids`: for both styles, both languages and seeds 1..200:
    - every LETTER square has `acrossWord >= 0 || downWord >= 0`;
    - every word's letters match `solution`, and each answer is in the list with its clue;
    - no answer repeats;
    - every maximal horizontal or vertical run of ≥ 2 LETTER squares is exactly one word;
    - in ARROW, the square before each word is CLUE and lists that word in `clueAcross` or `clueDown`;
    - in NEWS, `number` is 1..n in reading order.
  - `GeneratorTest.deterministic`: two `generate` calls with the same inputs give equal `solution` and `words`.
  - `GeneratorTest.fillsPage`: averaged over 20 seeds, LETTER squares ≥ 140 (NEWS) and ≥ 125 (ARROW).
- [ ] **Step 2:** Run `./gradlew testDebugUnitTest --tests 'app.blokkies.puzzle.*'`. Expected: FAIL (unresolved references).
- [ ] **Step 3:** Implement the interfaces above. Read the assets in tests through `File("src/main/assets/words/en.tsv")`.
- [ ] **Step 4:** Run the same command. Expected: PASS.
- [ ] **Step 5:** Commit with "Android: word lists and puzzle generator".

### Task 3: Difficulty, puzzle spec and filled-in letters

**Files:**
- Create: `app/src/main/java/app/blokkies/puzzle/{Difficulty.kt,PuzzleSpec.kt,PuzzleFactory.kt}`
- Test: `app/src/test/java/app/blokkies/puzzle/PuzzleSpecTest.kt`

**Interfaces:**
- `enum class Lang(val code: String) { EN("en"), AF("af") }`
- `enum class Difficulty(val code: String, val maxLen: Int, val minLen: Int, val giveRatio: Double, val liveCheck: Boolean, val canReveal: Boolean)`:
  - EASY("easy", 6, 3, 0.25, true, true)
  - MEDIUM("medium", 99, 3, 0.08, false, true)
  - HARD("hard", 99, 4, 0.0, false, true)
  - EXPERT("expert", 99, 5, 0.0, false, false)
- `data class PuzzleSpec(val lang: Lang, val style: Style, val difficulty: Difficulty, val date: LocalDate? = null, val number: Int? = null)` with `val key: String` (format in Global Constraints) and `val seed: Int = fnv1a(key)`. Also `companion fun daily(lang, style, difficulty, clock: Clock)` and `fun fromKey(key: String): PuzzleSpec`.
- `object PuzzleFactory { fun make(spec: PuzzleSpec, entries: List<Entry>): Puzzle }` filters entries by word length and generates. Then a `Mulberry32(spec.seed xor 0x5bd1e995)` walks the squares in index order and marks a LETTER square as given when `next() < giveRatio`.

- [ ] **Step 1: Failing tests**
  - `keyFormat`: `PuzzleSpec(AF, NEWS, HARD, date = 2026-12-20).key == "af:news:hard:d:2026-12-20"`, and with `number = 42` it ends `":n:42"`.
  - `keysDifferPerSetting`: changing any one of lang, style or difficulty changes the key.
  - `dailyFollowsLocalMidnight`: with a fixed `Clock` at 23:59 and at 00:01 local, the dates differ by one day.
  - `difficultyFilters`: EASY puzzles have all answers ≤ 6 letters and EXPERT all ≥ 5.
  - `givenShare`: over 20 seeds, the given share is 0.20–0.30 for EASY, 0.04–0.12 for MEDIUM, and exactly 0 for HARD and EXPERT.
  - `fromKeyRoundTrips`.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit with "Android: difficulty levels and puzzle keys".

### Task 4: Game rules (plain Kotlin)

**Files:**
- Create: `app/src/main/java/app/blokkies/game/Game.kt`
- Test: `app/src/test/java/app/blokkies/game/GameTest.kt`

**Interfaces:**
- `class Game(val puzzle: Puzzle, val difficulty: Difficulty, saved: String? = null)`. `saved` is an entries string with one char per square and space for empty. Given squares always hold their solution letter.
- Members:
  - State: `entries: CharArray`, `cursor: Int`, `down: Boolean`, `wrong: Set<Int>`, `solved: Boolean`, `currentWord(): Word?`, `orderedWords: List<Word>` (across by number, then down by number), `entriesString(): String`, `progress(): Float` (filled non-given ÷ non-given).
  - Selection: `tap(cell)`, `tapClue(cell: Int, lowerHalf: Boolean)`, `select(word: Word)`, `nextWord(step: Int)`, `move(dRow: Int, dCol: Int)`, `toggleDirection()`.
  - Entering letters: `type(c: Char)`, `backspace()`, `write(cell: Int, c: Char): Boolean`.
  - Help: `check(): Int`, `revealLetter(): Boolean` and `revealWord(): Boolean` (both false and no change when `!difficulty.canReveal`), `clearAll()`.
  - Every change re-checks `solved`. When `liveCheck` is on, `wrong` is recomputed after every change.
- Behaviour copies the prototype `app.js`:
  - `select`: the first empty square of the first unfinished word is chosen at start.
  - `type`: skips given squares (`stepCell`).
  - `backspace`: clears the square, or steps back and clears.
  - `tap`: tapping the same square again toggles direction when there's a word that way.

- [ ] **Step 1: Failing tests** (build puzzles with `PuzzleFactory`, using a fixed spec and entries from the en asset)
  - `typeAdvancesAndSkipsGiven`
  - `backspaceStepsBack`
  - `tapTogglesDirection`
  - `writeOnGivenIsRejected`: `write` on a given square returns false and leaves `entries` unchanged.
  - `liveCheckOnlyOnEasy`
  - `expertCannotReveal`
  - `solvedWhenAllCorrect`: reveal every word on MEDIUM, then `solved == true`.
  - `restoresFromSavedString`
  - `clearKeepsGiven`
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit with "Android: game rules".

### Task 5: Settings, progress and recent puzzles

**Files:**
- Create: `app/src/main/java/app/blokkies/data/{Settings.kt,SettingsRepository.kt,ProgressStore.kt,RecentStore.kt}`
- Test: `app/src/test/java/app/blokkies/data/{ProgressStoreTest.kt,RecentStoreTest.kt}`

**Interfaces:**
- `data class Settings(val lang: Lang? = null, val style: Style? = null, val difficulty: Difficulty = Difficulty.MEDIUM, val fingerWrites: Boolean = false, val keyboardShown: Boolean = true)`. A null `lang` or `style` means first run.
- `class SettingsRepository(context: Context)` with `val settings: Flow<Settings>` and `suspend fun update(f: (Settings) -> Settings)`, backed by DataStore keys `lang`, `style`, `difficulty`, `finger`, `keyboard`.
- `@Serializable data class Progress(val entries: String, val seconds: Int, val solved: Boolean)`
- `class ProgressStore(dir: File)` with `fun load(key: String): Progress?` and `fun save(key: String, p: Progress)`. There's one JSON file per key; the file name is the key with `:` replaced by `_`. Writes go to a temp file, then a rename.
- `@Serializable data class Recent(val key: String)`
- `class RecentStore(file: File)` with `fun list(): List<String>` and `fun push(key: String)`: newest first, unique, at most 12.

- [ ] **Step 1: Failing tests**
  - `ProgressStoreTest.roundTrip`
  - `ProgressStoreTest.keepsSeparateKeys`
  - `ProgressStoreTest.missingIsNull`
  - `RecentStoreTest.newestFirstUniqueMax12`
  - Use `TemporaryFolder` for all of them.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit with "Android: settings and progress storage".

### Task 6: Handwriting recognisers

**Files:**
- Create: `app/src/main/java/app/blokkies/ink/{Ink.kt,PointCloudRecogniser.kt,MlKitRecogniser.kt}`
- Test: `app/src/test/java/app/blokkies/ink/{PointCloudRecogniserTest.kt,InkTargetTest.kt}`

**Interfaces:**
- `data class Pt(val x: Float, val y: Float, val t: Long = 0)`, `typealias Stroke = List<Pt>`
- `interface Recogniser { suspend fun recognise(strokes: List<Stroke>): List<Char> }` returns A–Z only, best first, no duplicates.
- `class PointCloudRecogniser : Recogniser` with `fun rank(strokes: List<Stroke>): List<Char>`. This is a port of `ink.js`: the same templates and $P with 32 points.
- `class MlKitRecogniser(context: Context, private val fallback: PointCloudRecogniser) : Recogniser`, with `fun startModelDownload()` (`DigitalInkRecognitionModelIdentifier.fromLanguageTag("en-US")`, `RemoteModelManager.download`, no Wi-Fi requirement) and `val ready: StateFlow<Boolean>`.
  - When ready, it builds `Ink` from the strokes with timestamps and calls `recognize`.
  - It takes the first character of each candidate, uppercased, normalised and filtered to A–Z.
  - It then appends the fallback ranking for letters not yet listed.
  - When not ready, or on any error, it returns the fallback ranking.
- `fun inkTarget(strokes: List<Stroke>, puzzle: Puzzle): Int` returns the square under the centre of the strokes' bounding box (world units), or −1.
- `fun isTap(strokes: List<Stroke>): Boolean` is true for one stroke of path length < 4.

- [ ] **Step 1: Failing tests**
  - `PointCloudRecogniserTest.distortedTemplates`: the prototype's `inktest.js` generator, seed 7, 20 samples per letter. First guess ≥ 90%, top 3 ≥ 99%.
  - `InkTargetTest`:
    - a stroke from square A into square B, with its box centre in B, gives B;
    - ink outside the grid gives −1;
    - `isTap` is true for a single point.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement. `MlKitRecogniser` has no unit test; it is exercised on the device.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit with "Android: handwriting recognisers".

### Task 7: Page drawing, zoom maths and input routing

**Files:**
- Create: `app/src/main/java/app/blokkies/ui/page/{PageGeometry.kt,ViewTransform.kt,PageColors.kt,PageRenderer.kt,InputRouter.kt}`, plus fonts in `app/src/main/res/font/` (Libre Franklin 400/600/800 and Archivo Narrow 600 TTFs from github.com/google/fonts, with their OFL.txt).
- Test: `app/src/test/java/app/blokkies/ui/page/{ViewTransformTest.kt,InputRouterTest.kt}`

**Interfaces:**
- `object Page { const val S = 40f; GX = 30f; GY = 63f; W = 660f; H = 933f; fun cellAt(p: Puzzle, x: Float, y: Float): Int }`
- `data class ViewTransform(val scale: Float, val ox: Float, val oy: Float)`:
  - `fun toWorld(px: Float, py: Float): Pair<Float, Float>`
  - `fun zoomAt(f: Float, px: Float, py: Float, min: Float, max: Float): ViewTransform`
  - `fun clamp(vw: Float, vh: Float, margin: Float = 80f): ViewTransform`
  - `companion fun fit(vw: Float, vh: Float): ViewTransform` uses 0.96 × min(vw/W, vh/H), centred.
  - `fun revealing(rect: Rect, cell: Rect, vw: Float, vh: Float, margin: Float = 24f): ViewTransform`
- `data class PageColors(...)`, with `light` and `dark` taken from the prototype's PAL, including `given`.
- `class PageRenderer(measurer: TextMeasurer, fonts)` with `fun DrawScope.draw(p: Puzzle, s: PageDrawState)`:
  - `PageDrawState(entries, cursor, wordCells, wordId, wrong, title, ink, colors)`.
  - Clue text is fitted from 9 sp down to 4 in 0.5 steps, with line height 1.06, and cached by `clue|height`.
- `class InputRouter` is pure Kotlin. `fun onEvent(e: PointerEv): Action?`:
  - Input: `PointerEv(id, kind: PEN|TOUCH|MOUSE, phase: DOWN|MOVE|UP|CANCEL|HOVER, x, y, t)`.
  - Output: one of `Ink.Start/Move/End`, `Tap(x,y)`, `Pan(dx,dy)`, `Pinch(scaleFactor, cx, cy)`.
  - Pen always inks. Touch pans or taps (an 8 px slop separates them); with `fingerWrites` it inks.
  - Two touches pinch and cancel any touch ink.
  - Touch DOWN events are ignored while a pen is down or has hovered within the last 300 ms.

- [ ] **Step 1: Failing tests**
  - `ViewTransformTest`:
    - `fitCentres`;
    - `zoomKeepsPointFixed`: the world point under (px, py) is unchanged;
    - `clampKeepsPageVisible`;
    - `revealMovesWordIntoView`.
  - `InputRouterTest`:
    - `penInks`;
    - `touchTapVsPan`;
    - `twoFingersPinch`;
    - `ignoresTouchWhilePenActive`;
    - `fingerWritesMakesTouchInk`.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement. The renderer copies `drawPaper`, `drawClueCell` and `drawArrows` from `app.js`, with the same coordinates.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit with "Android: page renderer, zoom and input routing".

### Task 8: Play screen

**Files:**
- Create: `app/src/main/java/app/blokkies/ui/play/{PlayViewModel.kt,PlayScreen.kt,PageCanvas.kt,LetterKeyboard.kt,ClueBar.kt,ClueSheet.kt,SolvedDialog.kt}`, `app/src/main/java/app/blokkies/ui/Strings.kt`, `app/src/main/java/app/blokkies/AppGraph.kt`
- Test: `app/src/test/java/app/blokkies/ui/play/PlayViewModelTest.kt`

**Interfaces:**
- `class Strings(...)` holds every UI string, with `Strings.of(lang: Lang)` and `en`/`af` values copied from `app.js` TXT.
- `class AppGraph(context)` holds singletons: `settings`, `progress`, `recent`, `recogniser`, and `suspend fun puzzle(spec): Puzzle`. Word lists are read once from assets, and generation runs on `Dispatchers.Default` with an LRU cache of 8.
- `class PlayViewModel(spec: PuzzleSpec, graph-provided deps, clock)`:
  - State: `state: StateFlow<PlayUi>`, where `PlayUi` = puzzle, entries, cursor, down, wrong, solved, seconds, chips, toast, ink.
  - Methods: `onType(c)`, `onBackspace()`, `onTap(cell)`, `onTapClue(cell, lower)`, `onInk(strokes)`, `onChip(c)`, `onCheck()`, `onRevealLetter()`, `onRevealWord()`, `onClear()`, `onNextWord(step)`, `tick()`, `onPause()`.
  - Saving: through `ProgressStore`, debounced 300 ms, and immediately in `onPause`.
- `PageCanvas` feeds Compose pointer events, with `PointerType.Stylus` mapped to PEN, into `InputRouter`. It applies `Pinch`/`Pan` to a `ViewTransform` held in `rememberSaveable`, and draws with `PageRenderer`.
- `PlayScreen` follows the prototype's layout:
  - top bar: back, title, timer, keyboard toggle, menu;
  - clue bar: previous/next, opens `ClueSheet`;
  - canvas, zoom buttons (+, −, whole page) and the pen toggle;
  - chips row and `LetterKeyboard`.
  - Hardware keys come through `onKeyEvent`: letters, Backspace, arrows, Tab, Space.

- [ ] **Step 1: Failing tests** (`StandardTestDispatcher`, `TemporaryFolder` store, fixed clock)
  - `savesAfterTyping`: after `onType('A')` and advancing 300 ms, the store holds the entry.
  - `restoresFromStore`
  - `inkOnGivenShowsToastAndKeepsLetter`
  - `chipsReplaceLetter`
  - `timerStopsWhenSolved`
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement the view model, then the composables.
- [ ] **Step 4:** Run `./gradlew testDebugUnitTest assembleDebug`. Expected: PASS, and the APK builds.
- [ ] **Step 5:** Commit with "Android: play screen".

### Task 9: First run, Home and Settings

**Files:**
- Create: `app/src/main/java/app/blokkies/ui/home/{HomeState.kt,HomeScreen.kt,FirstRunScreens.kt,SettingsScreen.kt,PageThumbnail.kt}`
- Modify: `MainActivity.kt`, which picks the screen from `Settings`: no lang → Language; no style → StylePick; otherwise Home, Play or Settings.
- Test: `app/src/test/java/app/blokkies/ui/home/HomeStateTest.kt`, `app/src/test/java/app/blokkies/ui/ScreenshotTest.kt`

**Interfaces:**
- `fun homeState(settings: Settings, clock: Clock, recent: List<String>, progressOf: (String) -> Progress?): HomeUi`. `HomeUi` holds `todaySpec`, `todayStatus`, and `continueList` filtered to the current lang, style and difficulty.
- The Home screen recomputes on every resume (`LifecycleResumeEffect`).
- Settings shows three sections: Language (two options), Puzzle style (two `PageThumbnail` cards), and Difficulty (four options with one-line descriptions). Each change writes straight to `SettingsRepository`.
- The handwriting model download starts on first launch (`MlKitRecogniser.startModelDownload()` in `MainActivity.onCreate`).

- [ ] **Step 1: Failing tests**
  - `HomeStateTest.todayFollowsClock`: same settings, clock moved past midnight, a different `todaySpec.key`.
  - `HomeStateTest.continueFiltersBySettings`
  - `ScreenshotTest` (Robolectric + Roborazzi, `@Config(qualifiers = "w411dp-h891dp")`) records Language, StylePick, Home, Settings, Play-arrow and Play-news to `app/build/outputs/roborazzi/`.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `./gradlew testDebugUnitTest recordRoborazziDebug assembleDebug`. Expected: PASS. Look at every screenshot and fix anything that doesn't match the prototype.
- [ ] **Step 5:** Commit with "Android: first run, home and settings".

### Task 10: Full word lists

**Files:**
- Modify: `app/src/main/assets/words/en.tsv`, `af.tsv`
- Test: `app/src/test/java/app/blokkies/puzzle/WordAssetsTest.kt`

- [ ] **Step 1: Failing test** `WordAssetsTest.listsAreComplete`. For each language:
  - ≥ 1,900 unique normalised entries;
  - every word is 3–15 letters after normalising;
  - every clue is 1–25 characters;
  - no clue contains its own answer (case-insensitive, accents stripped);
  - ≥ 250 entries for each length 3, 4, 5, 6 and ≥ 400 entries of 7+ letters.
- [ ] **Step 2:** Run the test. Expected: FAIL (about 430 / 410 entries).
- [ ] **Step 3:** Write the lists in batches of about 250, in common everyday vocabulary, with short definition-style clues. Afrikaans uses standard spelling (AWS) with natural clues, not translated English. Re-run the generator tests after each batch.
- [ ] **Step 4:** Run `./gradlew testDebugUnitTest`. Expected: PASS, with `GeneratorTest.fillsPage` still passing.
- [ ] **Step 5:** Commit with "Android: full English and Afrikaans word lists".

### Task 11: Release build and hand-over

**Files:**
- Modify: `android/README.md` (install steps, how to build, what the first stylus use downloads)

- [ ] **Step 1:** Run `./gradlew clean testDebugUnitTest assembleDebug`. Expected: BUILD SUCCESSFUL and all tests pass.
- [ ] **Step 2:** Check that `apksigner verify --print-certs` shows the committed debug key, and that `aapt2 dump badging` shows `app.blokkies`, minSdk 26 and targetSdk 35.
- [ ] **Step 3:** Copy the APK to `android/dist/blokkies-debug.apk` (gitignored), send it to the user, and commit the README.
