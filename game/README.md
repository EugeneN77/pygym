# Test Rugby 2026

A 3D fifteen-a-side rugby game for the browser and Android: 24 nations, 2026 line-ups, always seen from
behind your own team.

| Action | Keyboard | Phone |
| --- | --- | --- |
| Run | ↑ (or W, Space) | joystick, any direction; push further to go faster |
| Run left / right | ← / → | joystick |
| Pass left / right (in defence: switch player) | A / D (or Q, E) | Pass left / Pass right |
| Offload: pass as you are tackled, before you are on the ground | A / D | Offload (the pass buttons light up) |
| Kick (hold for distance, let go to kick) | S (or ↓) | Kick |
| Intercept, when the button lights up | S | Intercept |
| Counter-ruck, tap fast at their ruck | S | Counter |
| Push in a scrum, take a kick at goal | S | Push / Kick |
| Lineout: pick your man, then jump (their throw) or have it thrown to him (yours) | ← / →, then S | joystick, then Jump / Throw |
| Pause | Esc | pause button |

One action button does the last few: it always names what it does at that moment. Tackles are automatic. Without the
ball, Run (or pushing the joystick at him) chases the carrier and the pass buttons switch player.

Play a **single match** against any of the other 23 nations, or a **tournament**. The tournaments are made up; their formats follow
the real ones:

| Tournament | Modelled on | Format |
| --- | --- | --- |
| Northern Crown | Six Nations | 6 European sides, everyone once, three extra points for winning all five |
| Four Oceans Trophy | Rugby Championship | 4 southern sides, home and away; try bonus for three more tries than the other side |
| Equator Cup | Nations Championship | 6 northern against 6 southern sides, then a finals weekend by rank |
| Planet Fifteen | World Cup | 24 sides in six pools of four; the top two and the four best third-placed sides go on to a round of 16, then quarter-finals, semi-finals, third place and final |

A win is worth four points, a draw two, with bonus points for four tries and for losing by seven or less. Knockout matches that are level
go to extra time: the next points win. The other matches are drawn up from the strength of the sides (`src/sim/tournament.js`). A
tournament is saved after every match.

Two commentators, an Englishman who calls the play and a South African expert, introduce the teams and then follow the match. They
have their own on/off button in the pause menu.

There are four levels (Easy, Medium, Hard, Expert), chosen after Play, and an eleven-lesson tutorial in the menu.
Players are as fast, strong and good at kicking as in real life, as far as published figures go (see `CREDITS.md`); **Players** in
the menu shows the numbers. The side's best goal kicker takes the shots, and the target is smaller and quicker for a poor one.

At a lineout an orange **!** marks a man. On their throw he is the one it is for: stand opposite him and go up as the ball comes. On
your throw he is the one watching: throw to somebody else. Harder levels show it later and win more in the air.

Kicks from hand follow the touch laws: out on the full, 50:22, and a scrum back if the ball is kicked dead.

## Develop

```sh
npm install
npm run serve   # builds dist/ and hosts it on http://localhost:8080
npm test
```

`src/sim` is the match and the tutorial lessons (no graphics, fixed step, repeatable by seed), `src/render` draws it, `src/ui` is input
and sound, and `src/data/teams.js` holds every squad and player look. `src/ui/commentary.js` decides who says what and when,
`src/data/commentary.js` is the script and `assets/voice` has the recordings; after a change to the script or a squad run
`../tools/build_voice.sh`, because a line or name without a recording is never said. `src/dev-*.js` are viewers for checking
players and match moments. Models and textures are built by `../tools`; see `CREDITS.md` for sources.

Movement: `motion.js` picks, several times a second, the moment in the motion capture (`assets/motion.bin`, built by
`../tools/build_motion.mjs`) that best continues what a player is doing. `body.js` takes over in contact: tackles, falls and
dives are simulated bodies. Kit creases come from a cloth simulation (`../tools/bake_folds.py`). `post.js` is the camera.

## Android

```sh
npm run build
cd android && ./gradlew assembleRelease   # needs the Android SDK (ANDROID_HOME)
```

The APK is in `android/app/build/outputs/apk/release/`. It bundles the web build, works offline and asks only
for vibration. It is signed with the machine's debug key, which is fine for side-loading but not for the Play Store.
