# Nova Drift

A 3D space pinball table in the browser: Three.js for graphics, Rapier for physics, models from
[Mint's free 3D library](https://mint.gg/free-3d-models) (CC0, listed in `public/models/CREDITS.md`).

    npm install
    npm run dev      # play at the printed address
    npm test         # physics, shots, rules and whole-game tests
    npm run build    # static site in dist/

**Controls:** Z or Left, / or Right: flippers. Space: hold and release to launch. X, Up, `.`: nudge.
C: view. M: mute. P: pause. On a phone, use the buttons or tap either half of the table.

**How to score:** hit a yellow mission target, shoot the purple ramp to accept, finish before the fuel lights run out
(the right orbit refuels). Three missions give a promotion and multiball.

**Swapping a model:** put a GLB at `public/models/<slot>.glb` (slots are in `scripts/fetch-models.mjs`).
Collisions come from `src/table.ts`, so play does not change.
