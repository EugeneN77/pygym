# Test Rugby 2026

A 3D fifteen-a-side rugby game for the browser and Android: 12 nations, 2026 line-ups, always seen from
behind your own team.

| Action | Keyboard | Phone |
| --- | --- | --- |
| Run | ↑ (or W, Space) | joystick, any direction; push further to go faster |
| Run left / right | ← / → | joystick |
| Pass left / right | A / D (or Q, E) | Pass left / Pass right |
| Pause | Esc | pause button |

Tackles, rucks, scrums and lineouts are automatic. Without the ball, Run (or pushing the
joystick at him) chases the carrier and the pass buttons switch player. At a kick at goal, press Run when the
marker is in the green; on a phone the pass buttons turn into Kick, and into Push at a scrum.

## Develop

```sh
npm install
npm run serve   # builds dist/ and hosts it on http://localhost:8080
npm test
```

`src/sim` is the match (no graphics, fixed step, repeatable by seed), `src/render` draws it, `src/ui` is input
and sound, and `src/data/teams.js` holds every squad and player look. `src/dev-*.js` are viewers for checking
players and match moments. Models and textures are built by `../tools`; see `CREDITS.md` for sources.

## Android

```sh
npm run build
cd android && ./gradlew assembleRelease   # needs the Android SDK (ANDROID_HOME)
```

The APK is in `android/app/build/outputs/apk/release/`. It bundles the web build, works offline and asks only
for vibration. It is signed with the machine's debug key, which is fine for side-loading but not for the Play Store.
