#!/usr/bin/env bash
# Installs the parts of the Android SDK that the build needs into $ANDROID_HOME (default ~/android-sdk).
set -euo pipefail
sdk="${ANDROID_HOME:-$HOME/android-sdk}"
manager="$sdk/cmdline-tools/latest/bin/sdkmanager"
if [ ! -x "$manager" ]; then
  work="$(mktemp -d)"
  trap 'rm -rf "$work"' EXIT
  curl -fsSL -o "$work/tools.zip" https://dl.google.com/android/repository/commandlinetools-linux-17093898_latest.zip
  unzip -q "$work/tools.zip" -d "$work/unpacked"
  mkdir -p "$sdk/cmdline-tools"
  mv "$work/unpacked/cmdline-tools" "$sdk/cmdline-tools/latest"
fi
yes 2>/dev/null | "$manager" --sdk_root="$sdk" --licenses >/dev/null || true
"$manager" --sdk_root="$sdk" "platforms;android-36" "build-tools;36.0.0"
echo "Android SDK is in $sdk"
