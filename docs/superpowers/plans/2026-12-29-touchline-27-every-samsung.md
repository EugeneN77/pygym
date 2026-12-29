# Every Samsung, and cooler: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Version 0.7.0 starts with graphics that suit the phone, offers Low, Medium and High in Settings and in the pause, and eases off before a phone gets hot.

**Architecture:** Pure pieces decide, and the app only wires them: `suits` (what a chip can carry), `Cooling` (how warm it is), `effortOf` (pictures a second and sharpness). The Android part gains a second small bridge, `tl27Phone`, with two calls.

**Tech Stack:** TypeScript 7.1, Three.js 0.188, vitest, Playwright, Gradle. Nothing new.

**Spec:** `docs/superpowers/specs/2026-12-29-touchline-27-every-samsung-design.md`

## Global Constraints

- No Android permissions. Lowest Android 8 (API 26); newer calls behind `Build.VERSION.SDK_INT`.
- Numbers live in `src/config`. No allocation in frame loops, apart from one reading every ten seconds.
- At most 120 draw calls, 600,000 triangles, 200 MB of textures.
- Everything one presses is at least 44 px at 915 × 412, and still fits or scrolls at 740 × 360 and 640 × 296.
- The S24 Ultra looks and runs as in 0.6.0 while it is cool.
- No real player names in the repository.

## Review Focus

- **A browser or an older app without `tl27Phone`**, or one that answers nonsense (NaN, −1, a string, an exception): the game plays on as if cool.
- **Graphics changed in the pause at awkward moments**: during a review or a try replay, twice in a row, followed at once by Resume, Exit or Back, or by losing the graphics: one stadium, the same match, no crash, no frozen picture.
- **A phone that wavers round a limit**: no switching to and fro between 30 and 60.
- **Slow frames that are not the phone's fault** (first pictures after a build, coming back from another app, a hot phone): the level is not lowered for good.
- **Settings kept by 0.6.0 and older**: they load, Performance stays Low, Balanced and High become Auto once and only once.

---

### Task 1: What suits a phone, and the choice

**Files:** create `src/config/phones.ts`; modify `src/config/quality.ts`, `src/save/store.ts`; test `tests/unit/phones.test.ts`, `tests/unit/store.test.ts`.

**Produces:** `type Quality = 'performance' | 'balanced' | 'high'`; `type Fps = 30 | 60`; `interface Fit { quality: Quality; fps: Fps }`; `suits(gpu: string, memory?: number): Fit`; `weaker(fit: Fit): Fit | null`; `Settings.quality: 'auto' | Quality`; `Settings.fps: 'auto' | Fps`; `loadFit(gpu, memory?): Fit`, `saveFit(gpu, fit): void`, `forgetFit(): void`; `levelOf(settings, fit): Quality`; `loadSettings()` without a chip.

- [ ] Tests: a row for every chip in section 2 of the spec, also wrapped as `ANGLE (Qualcomm, Adreno (TM) 750, OpenGL ES 3.2)` and `ANGLE (Samsung Xclipse 940) on Vulkan`; 810 is Medium 30; 3 GB is Low whatever the chip; `weaker` goes High 60 → High 30 → Medium 30 → Low 30 → null; a kept fit counts for the same chip only and is repaired when damaged; the four cases of old settings.
- [ ] Watch them fail, build, watch them pass. `SINCE` becomes 2.
- [ ] Commit `feat(touchline27): graphics that suit the phone`.

### Task 2: Pace, sharpness, heat

**Files:** create `src/config/heat.ts`, `src/render/cooling.ts`, `src/render/effort.ts`; modify `src/render/pace.ts`, `src/render/resolution.ts`; tests `tests/unit/{pace,resolution,cooling,effort}.test.ts`.

**Produces:** `createPacer(): (now: number, fps?: Fps) => boolean`; `ResolutionScaler.aim(targetMs: number, most: number): void`, `.strained: boolean`; `interface Reading { status: number; headroom: number; battery: number; saver: boolean }` (`NaN` is unknown); `class Cooling { warmth: 0 | 1 | 2 | 3; saver: boolean; push(reading: Reading, seconds: number): void }`; `effortOf(asked: 'auto' | Fps, fit: Fit, level: Quality, cooling): { fps: Fps; most: number }`.

- [ ] Tests, pacer: at 60, screens of 60, 90, 120, 144 Hz give 60, 45, 60, 48; at 30 they give 30, 30, 30, 28.8; every gap the same; times that jitter by 1 ms change nothing.
- [ ] Tests, scaler: at a goal of 33.3 ms, frames of 33.3 keep full sharpness; `most` 0.8 holds it at 0.8 and gives it back later; `strained` after eight seconds at the lowest sharpness, not after one slow second, not after a pause in play, and gone after a new `aim`.
- [ ] Tests, cooling: every threshold of section 3 alone; the worst counts; unknown values count as cool; up at once, down one step a minute, and not while a value is within the margin; an hour of wavering by ±0.5 °C round 41 changes at most twice.
- [ ] Tests, effort: the table of section 3 for Auto and for 60; Low is 30 on Auto; the battery saver.
- [ ] Watch them fail, build, watch them pass.
- [ ] Commit `feat(touchline27): fewer pictures on a warm phone`.

### Task 3: The Android part

**Files:** modify `MainActivity.java`, `android/check-apk.sh`; create `src/phone.ts`; test `tests/unit/phone.test.ts`.

**Produces:** `tl27Phone.heat(): string` (JSON `{"status","headroom","battery","saver"}`, unknown is null) and `tl27Phone.awake(boolean)`; in TypeScript `readHeat(): Reading | null`, `keepAwake(on: boolean): void`.

- [ ] Tests: a good answer; null, text, nonsense and an exception give no reading or unknown values; no bridge gives null.
- [ ] Watch them fail, build. The window asks for 60 Hz and no longer keeps the screen on by itself. The app compiles, asks for no permission.
- [ ] Commit `feat(touchline27): the app tells how warm the phone is`.

### Task 4: In the game

**Files:** modify `src/ui/app.ts`, `src/ui/start.ts`, `src/ui/pause.ts`, `src/ui/words.ts`, `index.html`, `src/bench/report.ts` (names); test `tests/browser/phones.cjs` (new), `tests/browser/game.cjs`.

**Consumes:** everything above. **Produces:** `hooks.effort(): { fps, most, scale, warmth, level, fit }` for the checks.

- [ ] Browser checks, with a made-up chip and a made-up `tl27Phone`: an A15's Mali-G57 starts on Low and 30; an S24's Adreno 750 on High and 60; real time on both gives at most 31 and 61 pictures a second; a reading of 41.5 °C gives 30 within eleven seconds, and the note stands in the pause; menus draw at most 31, a paused match at most 3; awake is asked for in the match and given back in the pause; Low chosen in the pause keeps score, clock, positions and mud, also with Resume pressed at once, and during a try replay; strain in a match lowers the pace, and the level only at the start screen; Settings and pause fit at 915 × 412 and fit or scroll at 740 × 360 and 640 × 296.
- [ ] Watch them fail, build, watch them pass.
- [ ] Commit `feat(touchline27): Low, Medium and High, also in the pause`.

### Task 5: No stall at the first tackle, and the phone test

**Files:** modify `src/anim/falls.ts`, `src/bench/{app,runner,report}.ts`; tests `tests/unit/falls.test.ts`, `tests/unit/bench.test.ts`, `tests/browser/bench.cjs`.

**Produces:** `Falls.warm(): void`; `longTest(fit: Fit)`; `CaseResult.goal?: Fps`; `DeviceInfo.heat?: { from: Reading; to: Reading; worst: number }`.

- [ ] Tests: after `warm` nobody has a place and a fall ends exactly as without it; the first step of the physics in a match takes under 30 ms in Chromium; the long test plays at the fit's level and pace, and passes at 30 when 30 was the goal; the report has one line on heat, and none without readings.
- [ ] Watch them fail, build, watch them pass.
- [ ] Commit `fix(touchline27): no stall at the first tackle`.

### Task 6: Every screen, version 0.7.0

**Files:** `tests/browser/phones.cjs` (sizes), CSS where needed, `android/app/build.gradle`, `android/check-apk.sh`, `package.json`, `package-lock.json`, `README.md`, main spec section 8.

- [ ] Checks at the six sizes of section 6: nothing one presses lies on something else or outside, both in Sevens and in Fifteens; pictures looked at.
- [ ] All unit tests, all browser checks, APK 0.7.0 (9), one fresh reviewer, one fix pass, decisions document, pull request text.
