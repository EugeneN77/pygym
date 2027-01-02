# Nova Drift: a Three.js pinball table

Status: approved in chat (plan of 31 Dec 2026).

**Why.** A personal, browser-playable pinball game in the spirit of the reference video
(https://youtube.com/shorts/6LVS2Hmk59w, 3D Pinball: Space Cadet on Android), with Mint as the source of 3D models.

**Goals.** Same table layout and feel as the reference: right-hand plunger lane and top arc, four saucer bumpers,
curved ramp to a raised left deck with three more bumpers, fuel orbit, wormholes, hyperspace hole, target banks,
rank ring in the centre, mission play, tilt. Works with keyboard and touch, portrait and landscape.

**Non-goals.** Online scores, a table editor, several tables.
**Anti-goals.** Copying the original's artwork, names or sounds. A ball that sticks, tunnels or feels floaty.

## Approaches considered
| | Trade-off |
|---|---|
| **2D physics (Rapier) on two layers, 3D rendering (chosen)** | Stable and fast; the ramp and deck are a second collision layer with a height function. No airborne balls. |
| Full 3D physics | Airborne balls, but trimesh ramps and flippers are much harder to keep stable. |
| Hand-written physics | No dependency, but re-solves what Rapier already does well. |

Models: free Mint library (CC0), because the account has 0 credits. Flippers and bumper bases are built in code, as the
library has none. Each model is a named slot, so a generated Mint model can replace it without touching gameplay.

## Structure (`pinball/`)
- `src/table.ts`: the table as data (walls, bumpers, targets, sensors). Physics and visuals both read it.
- `src/sim.ts`: Rapier world at 480 steps a second; emits events. No rendering.
- `src/rules.ts`: scoring, missions, ranks, ball save, multiball, tilt. Pure state.
- `src/view/*`: Three.js scene, playfield art, models, lights. `src/audio.ts`, `src/dmd.ts`: sound and score display.
- `scripts/fetch-models.mjs`: downloads and shrinks the Mint models; sources are listed in `public/models/CREDITS.md`.

## Checks
Rule tests, physics tests (launch, no tunnelling, no stuck ball, every shot reachable) and browser screenshots.
