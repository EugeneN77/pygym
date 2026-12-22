# Bridge horde shooter for Android: design

Working title: **Bridgehold** (the final name is the owner's decision)

Status: waiting for approval

## Why

The owner saw a video ad for a "drag left or right" horde shooter and wants
that game as a real Android app to give to other people. Ads like this often
show a game that the installed app doesn't deliver. This one should play the way
the ad looks.

"Going to other people" means a stranger has to understand it without help, have
a reason to come back, and be able to install it on their own phone.

## References

- **Video** (11 seconds): the game to build. Zombie horde on a bridge, +1 cards
  on the left, x5 / x20 / x100 gates in the middle, a frozen mech showing 636 on
  the right with +99 cards behind it.
- **Screenshots PDF**: a different, medieval game with the same idea. Used only
  for what the video never shows: starting with one soldier, a final boss with a
  health bar, and losing.

## Goals

- The moment-to-moment play matches the video.
- 30 levels that get harder and keep adding something new.
- Progress is saved.
- Runs smoothly on ordinary phones and is ready to submit to Google Play.

## Not in this version

Ads, purchases, accounts, internet access, analytics, a shop or upgrades,
endless mode, languages other than English, iPhone.

## What would make it a failure

- Names, art, sound or logos copied from either game.
- One spot on the bridge where you can park and win every level.
- Stutter when the horde fills the screen.

## How a level plays

Portrait, one thumb. Drag anywhere to slide the squad left and right. It fires
straight ahead on its own. The camera sits above and behind, as in the video.

```
   . . z z z z z z z z z . .
  +1 |=======  x100  ======| +99     grey: horde is in front of it
  +1 | z z z z z z z z z z | +99
  +1 |=======  x20   ======| +99     blue: lit, multiplies bullets
  +1 |                     | [ICE]
  +1 |=======  x5    ======| [636]
  +1 |                     |
  +1 |        squad        |
```

**Squad.** Starts at one soldier unless the level says otherwise. The count is
always shown. Up to about 60 soldiers are drawn. Above that the number keeps
rising and damage keeps growing.

**Shooting.** The squad fires in volleys, and a volley's total damage equals the
number of soldiers. Bullets travel straight ahead from where each soldier
stands, so a squad straddling two lanes splits its fire.

**Middle lane: gates and horde.**
- A bullet crossing a lit gate multiplies its damage by the gate's number and
  fans out into more bullets. Gates stack.
- A gate is lit only while no enemy is on the squad's side of it. If the horde
  pushes back past it, it goes grey and stops multiplying.
- Visible bullets are capped. Beyond the cap, each bullet carries more damage,
  so the total is always right.

**Left lane: +1 cards.** They stream towards the squad and are collected on
touch. Shots fired up this lane miss the horde.

**Right lane: ice block and +99 cards.** The block shows its remaining health
and drops as it is shot. Shots fired here miss the horde. When it breaks, the
mech inside fights beside the squad for a short time, and a limited number of
+99 cards slide down to be collected.

**The trade-off.** Left grows slowly and safely, right is a big gamble, and only
the middle holds the horde back.

**Being hit.** The horde walks forward all the time and closes in on the squad
over the last stretch, so nothing slips past. Each zombie that reaches the squad
removes one soldier and dies.

**Boss.** Arrives last on boss levels with a health bar and number. Walks down
the middle and counts as an enemy for gates. Once it reaches the squad, each
swing removes a share of the soldiers until one side is gone.

**Winning and losing.** Win when the horde, and the boss if there is one, is
dead. Lose when the squad reaches zero. Winning gives 1 to 3 stars, based on
soldiers left. Losing offers an instant retry.

## Levels

30 levels of roughly 45 to 90 seconds, on three bridges of ten (harbour by day,
desert at sunset, frozen at night). There is a boss every fifth level.

| Level | New element |
|---|---|
| 1 | Moving, shooting, +1 cards |
| 2 | x5 gate |
| 3 | Ice block, mech and +99 cards |
| 5 | First boss |
| 6 | x20 gate |
| 8 | Fast runners |
| 11 | x100 gate |
| 13 | Red minus cards mixed into the left lane |
| 16 | Armoured zombies |
| 21 | A second, tougher ice block |

An element never appears before the level listed for it. Minus cards can't take
the squad below one soldier. Any unlocked level can be replayed for more stars.

New elements are taught by one short on-screen hint the first time they appear.
All level settings live in one data file so they can be tuned without touching
the game's code.

## Screens

- **Level map:** 30 levels with stars. The next one is highlighted.
- **Game:** squad count, level progress, boss bar when needed, pause button.
- **Pause / win / lose:** resume, retry, next, map.
- **Settings:** sound, vibration, privacy note.

Leaving the app or taking a call pauses the game. The back button pauses during
a level and otherwise goes up one screen.

## Look and sound

Chunky, colourful low-poly 3D, all original and generated by the project's own
code. Hit zombies flash white and burst, gates flash as bullets cross, ice chips
fly, and "+1" pops off the squad, all as in the video. Sound effects are made
for the game. The font has an open licence that allows app use.

## Constraints

- Android 7.0 and up, OpenGL ES 3.0, portrait, fully offline.
- Must target Android 16 (API 36) or higher, which Google Play has required for
  new apps since 31 August 2026.
- Native libraries must support 16 KB memory pages. Checked: the 64-bit ARM
  library in libGDX 1.14.2 does.
- Target 60 frames per second on a mid-range phone with about 1,000 zombies on
  screen. If a phone can't keep up, it draws fewer zombies. The rules and
  difficulty don't change.

## Approaches considered

| Approach | For | Against |
|---|---|---|
| **libGDX + Kotlin (chosen)** | Small download, handles large hordes, the same game runs on a desktop so it can be played and checked during development | No visual editor |
| Godot | Visual editor for later changes | Much larger download, and it can't be fetched in the build environment |
| Web game wrapped as an app | Fastest to make | Most likely to stutter with a large horde on cheaper phones |

The owner left technical choices to the builder. This one is the builder's call.

## How it is built

- **Rules:** plain Kotlin with no graphics code. Takes finger position and time,
  and produces the state of the level. The same inputs always give the same
  result.
- **Drawing and sound:** reads that state and never changes it.
- **App shell:** screens, saving, settings, Android packaging.

The repository has no existing code, so the game takes its top level.

## How we know it works

- Automated tests for every rule above, written before the rule.
- A scripted player that plays sensibly must win all 30 levels.
- Scripted players that stay left, middle or right all level must lose from
  level 6 onwards.
- Screenshots of the running game compared with the video.
- **Needs a real phone:** smoothness, touch feel and vibration. The build
  environment has no phone and no fast emulator, so the owner checks these.

## What gets delivered

- An APK to install directly, and the app bundle Google Play asks for.
- App icon and store screenshots.
- A signing key, sent to the owner and never stored in the repository. Losing it
  makes future updates harder.

## The owner's part

- Pick the final name and app ID before the first Play upload. The app ID can't
  be changed afterwards.
- Hold the Google Play developer account and submit the app. Personal accounts
  created after 13 November 2023 must first run a closed test with at least 12
  testers for 14 days in a row.

## Left to the builder

Exact speeds, health values and star thresholds, camera angle, colours, mesh
detail, sound design, and file layout.
