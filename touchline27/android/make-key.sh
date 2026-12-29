#!/usr/bin/env bash
# Makes the key that signs the app, outside the repository, in $TL27_KEYS (default ~/tl27-keys).
# Android only accepts an update signed with the same key, so keep both files safe.
set -euo pipefail
here="$(cd "$(dirname "$0")/../.." && pwd)"
keys="${TL27_KEYS:-$HOME/tl27-keys}"
mkdir -p "$keys"
keys="$(cd "$keys" && pwd)"
case "$keys/" in "$here"/*) echo "Refusing: $keys is inside the repository, which is public." >&2; exit 1;; esac
if [ -e "$keys/touchline27.jks" ] || [ -e "$keys/touchline27-password.txt" ]; then
  echo "Refusing: there is already a key in $keys. Replacing it would make updates impossible." >&2; exit 1
fi
umask 077
head -c 24 /dev/urandom | base64 | tr -d '/+=\n' > "$keys/touchline27-password.txt"
keytool -genkeypair -keystore "$keys/touchline27.jks" -storetype PKCS12 -alias touchline27 \
  -keyalg RSA -keysize 4096 -validity 10957 -dname "CN=Touchline Rugby 27" \
  -storepass:file "$keys/touchline27-password.txt" -keypass:file "$keys/touchline27-password.txt" 2>/dev/null
echo "Key and password are in $keys"
