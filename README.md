# Bridgehold

An offline Android game. Drag a squad left and right on a bridge: collect +1 cards on the left, break the ice on the right, and hold back a zombie horde by shooting through multiplier gates in the middle. 30 levels on three bridges.

- App ID `com.bridgehold.game`, Android 7.0 or newer, OpenGL ES 3.0
- No ads, accounts, tracking or internet access
- All models, textures and sounds are made by code in this repository

## Where things are

| Folder | What it holds |
|---|---|
| `rules` | The whole game simulation in plain Kotlin, and `levels.csv` |
| `game` | Drawing, sound and screens, built on libGDX |
| `android` | The Android app |
| `desktop` | Runs the same game in a window, takes screenshots, and play-tests the app |
| `tools` | Level tuner, asset generators, release checker |
| `assets` | Generated fonts, textures and sounds, and the licences |
| `store` | Icon, screenshots and texts for Google Play |

## Everyday commands

You need Java 17 or newer, and the Android SDK (platform 36) with `ANDROID_HOME` set.

```bash
./gradlew :desktop:run                 # play with the mouse
./gradlew test                         # all automated tests
./gradlew :desktop:playTest --args="first 540x1200 build/playtest"   # also: later, wild
./gradlew :android:installDebug        # put it on a connected phone
```

## Changing levels

Edit `rules/src/main/resources/levels.csv`, one line per level, then:

```bash
./gradlew :tools:tuner:run             # how scripted players do on every level
./gradlew :rules:test                  # fails if a level can't be won, or can be won by standing still
```

`./gradlew :tools:tuner:run --args=write` works out new zombie health, boss health and star goals for all levels and overwrites those columns.

## Making a release

Raise `versionCode` in `android/build.gradle.kts`, then set the signing key and build:

```bash
export BRIDGEHOLD_KEYSTORE=/path/to/bridgehold-upload.jks
export BRIDGEHOLD_KEYSTORE_PASSWORD=...
export BRIDGEHOLD_KEY_ALIAS=bridgehold
export BRIDGEHOLD_KEY_PASSWORD=...
./gradlew test :android:lintRelease :android:assembleRelease :android:bundleRelease
tools/check_release.sh android/build/outputs/apk/release/android-release.apk
```

- `android/build/outputs/apk/release/android-release.apk` installs directly on a phone.
- `android/build/outputs/bundle/release/android-release.aab` is what Google Play wants.

Keep the key and its password somewhere safe and out of this repository. Updates must be signed with the same key.

## Changing the art and sound

Needs Python 3 with Pillow and NumPy.

```bash
python3 tools/make_assets.py                                    # fonts, textures, sounds
./gradlew :desktop:artwork && python3 tools/make_store_art.py   # icon and store pictures
```

Models are in `game/src/main/kotlin/bridgehold/render/Models.kt`, colours of the three bridges in `Theme.kt`.

## Before the first upload to Google Play

- Choose the final name (`android/src/main/res/values/strings.xml`, and the title in `MapScreen.kt`) and app ID (`android/build.gradle.kts`). The app ID can never change after the first upload.
- Put `store/privacy.md` on a public web page, because Google Play asks for a link to a privacy policy.

## Licences

Font: Lilita One, SIL Open Font License 1.1. libGDX and Kotlin: Apache License 2.0. The full texts are in `assets/licences` and ship inside the app.
