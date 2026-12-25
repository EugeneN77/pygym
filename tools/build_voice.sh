#!/bin/sh
# Records the commentary again after a change to game/src/data/commentary.js or teams.js. Only what is new is recorded.
# usage: PYTHON=<python with chatterbox-tts etc.> tools/build_voice.sh <work>     needs <work>/ref/en.wav and <work>/ref/sa.wav, see build_voice.py
set -e
here=$(cd "$(dirname "$0")" && pwd); game=$here/../game; work=$(cd "$1" && pwd); py=${PYTHON:-python3}
(cd "$game" && node --input-type=module -e "
import fs from 'node:fs'; import { TEAMS } from './src/data/teams.js'; import { LINES, HEAT, MAX_POINTS, words } from './src/data/commentary.js';
fs.writeFileSync(process.argv[1], JSON.stringify({ teams: TEAMS.map(t => ({ id: t.id, name: t.name, last: t.players.map(p => p.last) })), LINES, HEAT, words: Array.from({ length: MAX_POINTS + 1 }, (_, i) => words(i)) }));" "$work/script.json")
"$py" "$here/build_voice.py" takes "$work" en
"$py" "$here/build_voice.py" takes "$work" sa
"$py" "$here/build_voice.py" pack "$work" "$game"
