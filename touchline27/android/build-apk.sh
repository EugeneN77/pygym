#!/usr/bin/env bash
# Packs dist/ into out/touchline27-stage0.apk. Run "npm run build" first.
# Extra words go to Gradle, such as --max-workers=2 when a slow network refuses many downloads at once.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
export TL27_KEYS="${TL27_KEYS:-$HOME/tl27-keys}" ANDROID_HOME="${ANDROID_HOME:-$HOME/android-sdk}"
[ -f "$here/../dist/index.html" ] || { echo 'There is no build in dist/. Run "npm run build" first.' >&2; exit 1; }
[ -f "$TL27_KEYS/touchline27.jks" ] && [ -f "$TL27_KEYS/touchline27-password.txt" ] || {
  echo "There is no signing key in $TL27_KEYS. Run android/make-key.sh once, or set TL27_KEYS to the folder that holds your key." >&2; exit 1; }
[ -d "$ANDROID_HOME/platforms/android-36" ] || { echo "The Android SDK is missing. Run android/install-sdk.sh once." >&2; exit 1; }
gradle -p "$here" --no-daemon --quiet "$@" :app:assembleRelease
mkdir -p "$here/../out"
cp "$here/app/build/outputs/apk/release/app-release.apk" "$here/../out/touchline27-stage0.apk"
echo "Built out/touchline27-stage0.apk"
