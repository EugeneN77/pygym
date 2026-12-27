# Crydon

A dark fantasy vertical slice in Three.js. The towers fell, the jungle came, and a drowned cathedral still has five cold vigil fires. Crydon walks in to relight them.

Everything is generated from code when the page loads: architecture, statues, trees, textures, hero, animation and sound. There are no asset files, no paid assets or services, and no Blender step.

## Run it

Open `crydon.html`. It is one self-contained file (816 KB) and works offline, including from disk.

To change the source:

```bash
npm install
npm run build      # writes crydon.html
npm run dev        # http://localhost:5173, rebuilds on every reload
npm run verify     # headless checks, needs Playwright with Chromium
```

## Controls

| Input | Action |
| --- | --- |
| W A S D, Shift | Walk, run |
| Mouse or arrow keys | Look (click to capture the mouse; dragging works where capture is blocked) |
| Click or J | Attack; press again in time for a chain of three |
| Right-click or K | Block |
| Space | Roll |
| E | Kindle a vigil fire. Cold ones give off slow motes |
| H, X, V | Take a hit, fall and rise again, salute |
| 1 to 5, 0 | Vantage points, back to play |
| R, Tab | New seed, settings (every animation has a button there) |
| F3, P, M | Performance readout, hide the interface, sound |

Touch: left thumb moves, right thumb looks, tap attacks.

## Configure

`CONFIG` in `src/config.js` holds every parameter with its unit and marks which ones need a rebuild. Any value can also be set in the address:

```
crydon.html?seed=42&quality=medium&cathedral.naveHeight=46&water.floodDepth=0.8
```

The same seed always builds the same world. `window.CRYDON` exposes the running scene in the console.

## Performance

The target is 60 FPS at 1080p on a GTX 1060. **That has not been measured**: this was built on a machine with no GPU. What `npm run verify` does measure, at 1080p on the `high` preset across 29 viewpoints:

| | Worst case | Budget |
| --- | --- | --- |
| Draw calls, all passes | 144 (145 across three seeds) | 150 |
| Vertices drawn | 0.79 M | 2 M |
| Texture memory, render targets included | 410 MB | 512 MB |
| Simulation on the CPU | 0.2 to 0.4 ms | |

If the frame rate drops, internal resolution scales down automatically (to 65% on `high`). After that, use `?quality=medium` or `low`. Press F3 to see real numbers on your machine.

## Browsers

Needs WebGL 2 with half-float render targets: current Chrome, Edge, Firefox, or Safari 16.4 and later. Only Chromium has been tested. Phones should use `?quality=low`.

## How it is put together

| Folder | Contents |
| --- | --- |
| `src/core` | Seeded random streams, mesh builder, arch and vault curves, surface nets |
| `src/render` | Baked PBR textures, shared material, sky, shadow and visibility bakes, volumetric light, post |
| `src/world` | Terrain, cathedral, statues, ruins, jungle, water simulation, rain, fires, collision |
| `src/hero` | 66-bone skeleton, IK rig, twelve clips, cross-fader, armour, 56-bone cloth cape |
| `src/game` | Camera, input, sound, interface |
| `tools` | Build, checks, screenshot and pose-sheet helpers |

`npm run verify -- motion` steps all 132 state changes at 60 Hz and looks for pops, unnatural joint speeds, foot sliding and cape penetration. `seeds` checks determinism and leaks, `budget` the table above, and `play` runs the game through the keyboard.

Fonts: Pirata One and Cormorant SC, both under the SIL Open Font License.
