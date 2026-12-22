#!/bin/bash
# Checks that a release APK is fit to give to people.
# Usage: ANDROID_HOME=/path/to/sdk tools/check_release.sh <apk>
set -euo pipefail
apk=${1:?usage: tools/check_release.sh <apk>}
tools=$(ls -d "${ANDROID_HOME:?set ANDROID_HOME to the Android SDK}"/build-tools/* | sort -V | tail -1)
failed=0
check() { if [ "$2" = "$3" ]; then echo "ok    $1: $2"; else echo "FAIL  $1: $2 (wanted $3)"; failed=1; fi; }

info=$("$tools/aapt2" dump badging "$apk")
value() { sed -nE "s/.*$1.*/\1/p" <<<"$info" | head -1; }
check "app ID" "$(value "package: name='([^']*)'")" com.bridgehold.game
check "lowest Android version" "$(value "[sS]dkVersion:'([0-9]+)'")" 24
check "target Android version" "$(value "targetSdkVersion:'([0-9]+)'")" 36
check "asks for internet" "$(grep -c 'permission.INTERNET' <<<"$info" || true)" 0
check "can be debugged" "$(grep -c 'application-debuggable' <<<"$info" || true)" 0
echo "      permissions: $(sed -nE "s/^uses-permission: name='([^']*)'.*/\1/p" <<<"$info" | xargs)"

# 64-bit libraries must work on phones with 16 KB memory pages, both inside the file and in the APK.
work=$(mktemp -d); trap 'rm -rf "$work"' EXIT
unzip -q "$apk" 'lib/*' -d "$work"
for type in arm64-v8a armeabi-v7a x86 x86_64; do
  check "library for $type" "$([ -f "$work/lib/$type/libgdx.so" ] && echo present || echo missing)" present
done
for library in "$work"/lib/arm64-v8a/*.so "$work"/lib/x86_64/*.so; do
  smallest=$(readelf -lW "$library" | awk '$1=="LOAD"{print $NF}' | sort -u | head -1)
  check "memory alignment of ${library#"$work"/lib/}" "$smallest" 0x4000
done
if "$tools/zipalign" -c -P 16 4 "$apk" >/dev/null; then echo "ok    libraries aligned to 16 KB in the APK"; else echo "FAIL  libraries not aligned to 16 KB in the APK"; failed=1; fi
if signer=$("$tools/apksigner" verify --print-certs "$apk" 2>/dev/null | grep -m1 'SHA-256 digest'); then echo "ok    signed: ${signer##*: }"; else echo "FAIL  not signed"; failed=1; fi
echo "      size: $(du -h "$apk" | cut -f1)"
exit $failed
