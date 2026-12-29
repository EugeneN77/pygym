# Stage 0 · decisions made while building

Each line gives the decision, the reason, and after the last dash what it costs if it was wrong.

## Task 6

- player triangle ceiling is 180,000, not 160,000 — the plan's own per-level budgets allow it and the spec's 600k total still holds with shadows — costs up to 40k extra triangles with shadows if wrong

## Task 2

- LEVEL_BONES lists the bones that carry skin; at far detail neck2 is posed but unskinned — a 22-bone set closed under parents is impossible with the spec's 71-bone list, since head hangs from neck2 — costs one extra joint calculation per far player
- thighTwist/upperArmTwist take the body-side half of the limb (upperleg01/upperarm01), swapped from the plan's mapping — main bones must carry the full rotation so knees and elbows stay plain hinges for foot placement — wrong would show as a pinched hip or shoulder
- MakeHuman and CMU sources pinned to commits, not the moving master branch the plan listed — checksums would break on the next upstream commit — none

## Task 3

- garment is male_casualsuit06, not male_casualsuit04 — 04 has a flat, crease-free shirt normal map; 06 has real shirt folds, same CC0 pack — none
- players are lifted 1-2 cm so boot soles, not bare feet, touch the ground; standing height includes soles — avoids boots sinking into turf — none
- boots texture is converted to grey — the original colourway resembles a real maker's design and the spec bans maker's marks — none
- poke-through is tested as 'no hidden skin on shoulder or upper sleeve' at every level, checked by mutation, plus visual review — nearest-vertex distance gave false alarms at the sleeve edge — none, a small underarm spot was fixed in task 7

## Task 4

- run loop is CMU 102_10 and jog loop is 35_17, not 143_01 and 16_45 — 143_01 is a mislabelled 60 fps file (hips fall at 36 m/s² in flight), really a 3 m/s jog; 102_10 scaled to our leg length runs 5.49 m/s at 3.1 steps/s with no retiming, 35_17 gives 3.43 m/s; same free CMU database — none
- twist-bone rotation is worked out at runtime, not stored in clips — foot IK changes the thigh after the clip is read, so stored twist would be wrong — none
- moving loops are averaged with their own mirror image, so left and right steps match exactly — guarantees the half-way right landing and removes the seam — loses a little natural asymmetry; per-player rhythm and arm offsets in Task 5 add variety back
- idle uses only the still part of 111_28 (frames 780-1060), played forward and back — the rest of the clip shuffles its feet and clasps its hands. 77_03 ("ready stance") is noted for stage 1 defenders — none

## Task 5

- added two behaviours the plan did not name: heels peel up when a planted leg over-reaches (instead of the hips sinking), and standing players take a small step when they turn on the spot — both needed for planted feet to look human — none

## Task 6

- PlayerRenderer.update takes an optional camera — off-screen players cannot be skipped without it — none, old calls still work

## Task 7

- RSA green is #076A32, not #0B7A3B — gold numbers on the planned green reach only 3:1, and the same task's test asks for 4.5 — slightly darker shirts
- added a generated face.webp (eyebrows, stubble, scalp) and irises — MakeHuman bodies have none and the brief asks for human faces — 79 KB more download
- painted over three stripes on the boot sides and a small logo under the heel in the CC0 boot texture — spec bans maker's marks — none

## Task 8

- split plans from drawing (pitchPlan.ts, stadiumPlan.ts, meshBuilder.ts), and buildStadium/createPitch/createCrowd also return dispose, update and light controls — plans stay testable without a browser, and switching presets must free memory — none

## Task 9

- floodlit players get three soft tower shadows plus the key light's real one, not four plus one — the spec asks for four shadows — none
- picture stored in packed 11-bit colour where the phone supports it, half float otherwise — halves memory and bandwidth; dithering hides banding — slight banding in dark skies
- two shadow maps share the sun (sharp one follows play, still one for the whole stadium), by patching a three.js shader chunk — stand shade must reach the whole pitch — must be rechecked when three.js is upgraded
- added config/light.ts, config/shots.ts, render/{sun,shader,groundShadows,matchView}.ts beside the files the plan names; createWeather takes lamps and quality, createPost takes exposure and bloom and has setScale — tunables belong in config, and stage 1 needs one place that builds the match view — none

## Task 10

- added bench/app.ts (frame loop and scene switching) beside the files the plan names, and BenchRunner.frame takes a cost and a facts object instead of one number — the report needs them — none
- Max preset has no pass mark, it is only there for information — the spec sets none — none
- weather called 'night' in the report and screens, 'floodlit' in code — plainer — none

## Task 11

- check-apk.sh also checks that the app can serve every file type in dist and is not a debug build — a missing type would fail on the phone alone — none

## Task 12

- the attack in the phone test now keeps close to its carrier, so 9 or more of 15 attackers are in the picture instead of 3 — the first version made the test easier than a real match — the numbers come out a little lower, which is the honest direction
- added a Credits screen and credits.txt with the full three.js and Barlow licences — the spec asks for a credits screen, and both licences must travel with every copy, but the build stripped them — none
- scenes for recording live in src/dev/clip.ts and the match scene moved to src/bench/stage.ts so that both use the same one — none

## Final

- losing a finished report to Back or a graphics reset is regraded Minor to Important — 14 minutes of the owner's time — none
- memory growth is no longer reported on the phone, a browser check measures the real script heap here instead — Chromium freezes the figure a page can read, and Java cannot see the page's process — a leak that happens only on the phone shows as a closed page, not as a number
- a rejected shader does not stop the test, it marks every result NOT VALID and puts the driver's message in the report — one round trip then tells the most — none
- wrong README statements are corrected in the fix pass although they are Minor — the README is what a reader goes by — none

## Known small issues, left for later

- only leaving the app restarts a case, a call banner or notification shade does not
- Back may need two swipes, the first may only show the hidden bars
- in the Performance preset every player casts a shadow, the spec says near players only
- the frame loop makes some small throwaway objects, and a few tunables sit outside src/config
- Max equals High at FHD+, noted in the README
