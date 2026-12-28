# Touchline Rugby 27 · phone test

This is **stage 0** of the game: the real players, stadium and weather, running on a phone, with a test that measures how fast they draw. There are no controls and no rules yet. The movement for **stage 1** (passing, kicking, tackles, falls, rucks, scrums) is built and can be looked at on a computer, but the app does not show it yet. The [design](../docs/superpowers/specs/2026-12-27-touchline-rugby-27-design.md) describes the whole game and its stages.

## Using the app

| Button | What it does |
| --- | --- |
| **Run test** | Six scenes, about 2 minutes. Unplug the phone, lay it down and leave it alone |
| **Long test** | One scene for 14 minutes, to see whether the phone slows down as it warms up |
| **Look around** | Pick the camera, weather and quality, and slow the players down |
| **Last results** | Opens the last report again, also after a restart |
| **Copy results** | Copies the full report, to paste into a message |

Leaving the app during a test restarts the current scene, so an interruption cannot spoil the numbers. A call that only drops down over the game, or an open notification shade, is not noticed. Use Do Not Disturb.

On a Galaxy S24 Ultra, first pick **QHD+** under Settings → Display → Screen resolution. At the usual FHD+ the screen is too small for Max to differ from High.

### Reading the results

- **Fps** is the typical number of pictures per second.
- **Slowest** is the speed of the slowest 1% of pictures. This is what stutter feels like.
- **Pass** needs both:

| Preset | Fps | Slowest | Meant for |
| --- | --- | --- | --- |
| Performance | 30 | 30 | Older phones |
| Balanced | 60 | 45 | Mid-range phones |
| High | 60 | 50 | Galaxy S24 Ultra |
| Max | no target | no target | High at full screen sharpness, to see what is left over |

**Not valid** means that the phone could not draw part of the picture. The numbers then say nothing, and the report says what was refused.

The report leaves out script memory, because the browser gives a page only a stale figure. `tests/browser/faults.cjs` measures it on a computer instead.

## Which phones

Android 8 or newer, with an up-to-date Android System WebView. The reference phone is the Galaxy S24 Ultra.

## Not tested

- **The app has never run on a real phone or an emulator.** The page inside it is tested in desktop Chromium with a software renderer, which says nothing about speed on a phone.
- The Android part is checked by its build, by Android's lint, and by `check-apk.sh`.
- Balanced and Performance have not been tried on a mid-range phone.

## Building

Needs Node 22, and Java 21 with Gradle 8.14 for the APK. The scripts expect Linux.

```bash
npm ci
```
```bash
npm run build
```
```bash
npm run serve
```

The page also has scenes for development: add `?scene=shots`, `players`, `lineup`, `world`, `moves` or `clip` to the address.

### Looking at a move

`?scene=moves&move=hitFrontWaist` plays one of the 71 moves, with everybody and everything it needs around it. Add `&view=side`, `front` or `match`, and `&speed=0.25` for slow motion.

| Key | What it does |
| --- | --- |
| Left, Right | Previous and next move |
| V | Next view |
| S | Next speed |
| Space | Hold still |

The names are in `src/anim/moves.ts`. An unknown name shows the first move and says so.

### Checks

```bash
npm run typecheck
```
```bash
npm test
```

The browser checks use Playwright, which has to be installed separately. Each reads the last build:

| Command | Checks |
| --- | --- |
| `node tests/browser/players.cjs` | Skinning, planted feet and detail levels |
| `node tests/browser/kits.cjs` | Draws every kit into `out/` to look at, and checks for errors |
| `node tests/browser/shots.cjs` | Draw calls, triangles and memory for every camera, weather and preset |
| `node tests/browser/bench.cjs` | Every screen of the phone test |
| `node tests/browser/faults.cjs` | Missing files, refused shaders, slow starts and memory growth |
| `node tests/browser/moves.cjs` | Plays all 71 moves and draws each as a strip into `out/moves/`, and checks the viewer |
| `node tests/browser/clip.cjs` | Records `out/match.mp4` and `out/stride.mp4`. Needs ffmpeg |
| `node tests/browser/clip.cjs --set movement` | Records running, passing and kicking, the ten tackles, and getting up as four films |

### The APK

Once per computer:

```bash
bash android/install-sdk.sh
```
```bash
bash android/make-key.sh
```

Then, after `npm run build`:

```bash
bash android/build-apk.sh
```
```bash
bash android/check-apk.sh out/touchline27-stage0.apk
```

`make-key.sh` puts the signing key in `~/tl27-keys`, outside this public repository. Android accepts an update only if it is signed with the same key, so keep a copy of both files somewhere safe. Set `TL27_KEYS` to use a key kept elsewhere.

### Rebuilding the bodies and movement

`assets/` holds finished files, so this is only needed after a change in `pipeline/`. The first run of this command or of `npm test` downloads about 350 MB, and checks every file against a fixed checksum.

```bash
npm run assets
```

After a change to movement alone, this takes a few seconds:

```bash
npm run motion
```

## Settings

All but `shots.ts` and `match.ts` check their numbers at start-up, so a typo fails at once instead of looking odd.

| File | Holds |
| --- | --- |
| `src/config/quality.ts` | The four presets: sharpness, shadows, grass, crowd, glow |
| `src/config/anim.ts` | Blending times, lean, planted feet, differences between players |
| `src/config/timing.ts` | How long contacts, passes, kicks and getting up take. The rules will use the same numbers |
| `src/config/light.ts` | Sun, floodlights, fog and exposure per weather |
| `src/config/shots.ts` | Cameras |
| `src/config/stadium.ts` | Pitch and stands |
| `src/config/match.ts` | Seed and starting weather |

[Credits and licences](CREDITS.md) · [Decisions made while building](../docs/superpowers/plans/2026-12-27-touchline-27-stage-0-decisions.md)
