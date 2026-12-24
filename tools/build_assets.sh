#!/bin/sh
# Rebuilds game/assets/players.bin and textures. $1 = folder with the unpacked CC0 downloads (see game/CREDITS.md)
set -e
D=$(dirname "$0")
"${PYTHON:-python3}" "$D/build_players.py" "$1/mpfb/data" "$1/mhsys" "$1/hair01_cc0" "$1/skins02_cc0" "$D/../game/assets"
