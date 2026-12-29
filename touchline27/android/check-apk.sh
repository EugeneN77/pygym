#!/usr/bin/env bash
# Checks a finished APK: signature, versions, no permissions, all game files inside, size and rotation handling.
# Usage: android/check-apk.sh out/touchline-rugby-27.apk
set -uo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
apk="${1:?Name the APK to check}"
tools="${ANDROID_HOME:-$HOME/android-sdk}/build-tools/36.0.0"
failed=0
ok() { echo "ok   $1"; }
bad() { echo "FAIL $1"; failed=1; }
has() { if grep -qF -- "$2" <<<"$1"; then ok "$3"; else bad "$3"; fi; }

[ -f "$apk" ] || { bad "no APK at $apk"; exit 1; }
[ -x "$tools/aapt2" ] || { bad "Android build tools not found in $tools. Run android/install-sdk.sh"; exit 1; }

if "$tools/apksigner" verify --min-sdk-version 26 "$apk" >/dev/null 2>&1; then ok "signed"; else bad "signature is missing or broken"; fi

# Android installs an update only over an app with the same certificate. This is the one of 0.1.0, which is public: every APK holds it.
first=98a3bf0c8c5adf70577c05f51fb7daa5008a4b8329a73a11047311f3b9c7b811
has "$("$tools/apksigner" verify --print-certs --min-sdk-version 26 "$apk" 2>/dev/null)" "SHA-256 digest: $first" "can update 0.1.0, because it has the same certificate"

badging="$("$tools/aapt2" dump badging "$apk")"
has "$badging" "package: name='game.touchline.rugby27'" "app ID is game.touchline.rugby27"
has "$badging" "versionCode='10' versionName='0.7.1'" "version is 0.7.1 (10)"
if grep -qE "^(sdkVersion|minSdkVersion):'26'" <<<"$badging"; then ok "runs on Android 8 and newer"; else bad "lowest Android version is not 26"; fi
has "$badging" "targetSdkVersion:'36'" "targets Android 16"
if grep -q "uses-permission" <<<"$badging"; then bad "asks for permissions: $(grep uses-permission <<<"$badging")"; else ok "asks for no permissions"; fi
if grep -q "application-debuggable" <<<"$badging"; then bad "is a debug build"; else ok "is a release build"; fi

inside="$(unzip -Z1 "$apk")"; missing=0
while read -r file; do grep -qxF "assets/www/$file" <<<"$inside" || { bad "misses $file"; missing=1; }; done < <(cd "$here/../dist" && find . -type f | sed 's|^\./||')
[ $missing = 0 ] && ok "holds every file of the game"

# The app serves only file types it knows. An unknown one would be "not found" on the phone alone.
types="$(cd "$here/../dist" && find . -type f | sed 's/.*\.//' | sort -u)"
for t in $types; do grep -q "\"$t\", \"" "$here/app/src/main/java/game/touchline/rugby27/MainActivity.java" || bad "the app does not know how to serve .$t files"; done
[ $failed = 0 ] && ok "knows every file type: $(echo $types)"

size=$(stat -c %s "$apk")
if [ "$size" -lt $((80 * 1024 * 1024)) ]; then ok "size is $((size / 1024)) KB"; else bad "is over 80 MB"; fi

# orientation, screenLayout, screenSize, smallestScreenSize, density
need=$((0x80 | 0x100 | 0x400 | 0x800 | 0x1000))
flags="$("$tools/aapt2" dump xmltree --file AndroidManifest.xml "$apk" | grep -oP 'configChanges\S*=\K0x[0-9a-f]+' | head -1)"
if [ -n "$flags" ] && [ $((flags & need)) = $need ]; then ok "turning the phone does not restart the game"; else bad "configChanges is ${flags:-missing}"; fi

# A swipe from the left edge must steer, not leave the match.
if grep -q setSystemGestureExclusionRects "$here/app/src/main/java/game/touchline/rugby27/MainActivity.java"; then ok "a thumb at the left edge steers"; else bad "a thumb at the left edge goes back"; fi

# What the page calls by name has to be there under that name after the build.
dex="$(unzip -p "$apk" 'classes*.dex' | strings)"
for name in tl27Touch tl27Phone feel heat awake; do grep -qxF -- "$name" <<<"$(sed 's/^[^a-zA-Z]*//' <<<"$dex")" || bad "the app does not offer $name to the page"; done
[ $failed = 0 ] && ok "offers the page touch, heat and a screen that stays on"

[ $failed = 0 ] && echo "all passed"
exit $failed
