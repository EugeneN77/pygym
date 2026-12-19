# Handheld UI + settings screen — design

**Intent:** replace the graphite "modern" chrome with the look of the reference screenshot the user supplied
(blue handheld body, POWER light, speaker grille, lime LCD in a dark frame, raised cross D-pad in a round
recess, 3D round + yellow pill buttons) and add the settings screen it shows.

**Goals:** match the reference's look; a settings screen drawn on the LCD; speed, edges, vibrate,
controls and sound settings, all persisted. **Non-goals:** levels/mazes, online anything.
**Anti-goals:** settings that live outside the LCD (no Android preference screens); losing the
game-in-progress when opening settings.

## Approaches
- **Settings as an LCD screen inside GameView (chosen):** one rendering path, pixel font, matches the reference exactly.
- Separate Android Activity/dialog for settings: breaks the handheld illusion — rejected.
- Overlay view on top of the LCD: duplicates LCD drawing code — rejected.

## Look
- Whole screen is the device body: blue vertical gradient (#2E4C96 → #213A7C).
- Top strip: green LED + letter-spaced "POWER" at left, seven slanted grille slots at right.
- LCD module: dark navy rounded frame with a lighter bevel line; LCD lime (#C3DA72) with a dark inner border.
  LCD palette changes to lime/olive (ink #1C2512, ghost #B4CB66); layout and pixel font unchanged.
- Button row under the LCD: left round button, centre yellow pill, right round button — raised, with shadows.
- D-pad: cross with raised faces, white triangle arrows, concave centre, sitting in a circular recessed well.
- Touch mode: the same area becomes a recessed blue pad; lime glow + trail stay.
- The `D-pad | Touch` pill is removed (the choice moves into settings).

## Buttons
| | Left round | Centre pill | Right round |
|---|---|---|---|
| In game | sound on/off (speaker icon) | ▶ PLAY / ❚❚ PAUSE / ▶ RESUME | settings (gear) |
| In settings | sound on/off | ✓ DONE (save + close) | ✕ (discard + close) |

## Settings screen (on the LCD)
Title `SETTINGS`; rows `SPEED` (5-block bar), `EDGES` (WALLS / WRAP), `VIBRATE` (ON / OFF),
`CONTROLS` (ARROWS / TOUCH); hint `TAP OR USE D-PAD`. Selected row is inverted (ink bar, LCD text);
values show ◀ ▶.
- D-pad / touch pad: up/down select row, left/right change value, centre = DONE.
- Tapping a row selects it; tapping its left/right half steps the value down/up.
- Opening settings pauses a running game; closing leaves it paused. Changes apply to the current game.
- Changing CONTROLS swaps the D-pad / touch pad immediately so the user sees it.

## Rules changes
- Speed levels 1–5 (default 3 = today's timing: 180 ms, −8 ms per point, floor 70 ms).
  Table: L1 260/−10/110, L2 220/−9/90, L3 180/−8/70, L4 140/−6/55, L5 110/−5/45.
- WRAP: leaving one edge re-enters on the opposite edge; self-collision still kills.
- Sound (default ON): short square-wave blip on eating, falling tone on death; generated in code, no assets.
- Vibrate (default ON): existing death buzz, now switchable.

## Persistence
SharedPreferences `snake`: `hi`, `controls` (existing key reused), `speed`, `wrap`, `vibrate`, `sound`.

## Builder's calls
Exact colours/sizes beyond the above, icon shapes, sound frequencies, how tap zones on rows are sized.
