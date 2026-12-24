# Rugby game: design

**Status:** approved in chat 2026-12-24 ("go ahead and build"), with one addition: it must be playable on an Android phone.

## Intent
A realistic 15-a-side rugby union game with real 2026 international players you can recognise, very simple controls, and a camera that is always behind your own team, so play runs up the screen.

## Goals
- 12 countries of the 2026 Nations Championship, with real 2026 starting line-ups.
- Five actions only: Run, Run left, Run right, Pass left, Pass right. Everything else is automatic.
- Camera behind the user's team in attack, defence and after half-time.
- As close to photoreal as a browser / phone GPU allows.
- Plays on desktop (keyboard) and Android (touch), at a steady frame rate on both.

## Non-goals
Online play, career mode, manual kicking from hand, licensed logos or face scans.

## Controls
| Action | Keyboard | Phone |
|---|---|---|
| Run | Up | RUN button (right thumb) |
| Run left / right | Left / Right | arrows (left thumb) |
| Pass left / right | A / D | PASS buttons (right thumb) |

Defence: nearest defender is chosen for you; Run chases the ball carrier, tackles on contact.
Kicks at goal: Run stops a moving aim marker.

## Approaches considered
1. **Browser, Three.js/WebGL (picked):** runs everywhere from one codebase, testable here.
2. **Unreal/Unity:** higher visual ceiling, but heavy to install and cannot be built or tested here.
3. **2D/pre-rendered sprites:** cheap, but does not meet the realism goal.

## Structure
- `game/src/sim/`: pure rules and AI, no rendering, deterministic from a seed, unit-tested in Node.
- `game/src/render/`: Three.js scene (players, stadium, pitch, camera, effects).
- `game/src/ui/`: menus, HUD, touch input. `game/src/data/`: teams and players.
- `tools/`: offline asset pipeline (MakeHuman CC0 bodies, CC0 textures) -> `game/assets/`.
- `android/`: thin WebView wrapper that produces an installable APK.

## Recognising players
Hair, beard, skin tone, build, headgear, shirt number and surname on the back, plus a name tag. Generic faces, not copies of real ones.
