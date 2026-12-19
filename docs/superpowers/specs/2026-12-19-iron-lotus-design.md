# Iron Lotus — design (approved)

**Intent:** an original mid-80s-style one-on-one arcade martial-arts fighter for Android, in the genre the user
loves. Its own name, characters, art, stages and sounds; it is *not* a copy of any existing game.

**Goals:** single-player ladder of five original opponents, each with a gimmick; snappy arcade feel; chunky
8-bit look; phone controls that work. **Non-goals:** 2-player, online, music tracks, story.
**Anti-goals:** reproducing any existing game's characters, art, stage layouts, HUD layout or music.

## Approaches
- **Fixed-step simulation in pure Kotlin + procedural pixel rendering (chosen):** logic JVM-testable;
  fighters drawn from poses on a 240x160 buffer, scaled up with nearest-neighbour; no assets, no deps.
- Hand-drawn sprite sheets: much more art work, nothing gained for a code-drawn retro look — rejected.
- Game engine (libGDX/Godot): heavy toolchain for a 2D fighter — rejected.

## Game
- Title → per stage: intro ("STAGE n", opponent name, FIGHT) → bout → KO → next stage.
- One bout per opponent; 60 s timer (time over: more health wins, ties go to the opponent).
- 3 lives; losing a bout costs a life and retries the same opponent; 0 lives = game over.
- After the 5th opponent: ending screen, then the ladder loops at higher difficulty keeping score/lives.
- Score: hits (punch 100, kick 200, flying kick 300), KO bonus 1000 x stage, 10/s time bonus, perfect +2000. HI saved.

## Fighting
- Kai (player, blue gi). P: neutral = mid punch, forward = high punch, down = low punch, air = air punch.
  K: neutral = mid kick, forward = high kick, down = sweep, air = flying kick. Up = jump (diagonals jump
  forward/back), down = crouch, back = walk back and block (standing blocks high/mid, crouching blocks mid/low).
- Zones: crouching dodges HIGH; airborne dodges LOW. Hits cause hitstun + knockback; blocks cause blockstun.
- Opponents use the same rules, driven by AI that produces inputs:
  1. River — slow tai-chi master; parries and counters.
  2. Spark — fast; flying knee.
  3. Tetsu — iron claws, long reach; lunging grab-strike.
  4. Hollow — big masked monk; throws spinning cymbals.
  5. Grand Master — chi blast (high or low) and teleport behind you.

## Look & sound
- 240x160 virtual screen, integer-scaled. Stage: mountain courtyard at dusk — dithered sunset sky, layered
  mountains, low stone wall, two cherry trees with drifting petals, stone-tile floor.
- HUD (own layout): top row SCORE / HI / STAGE; second row names, segmented health bars and the timer between.
- Fighters drawn procedurally from poses (limbs as thick pixel lines), each with own colours and accessory.
- Sound: generated square-wave/noise effects (hit, block, KO, special, start).

## Phone
- Separate app module `lotus` (applicationId `com.example.ironlotus`), landscape, immersive.
- Left: virtual D-pad (8-way). Right: PUNCH and KICK buttons. Multi-touch. Hardware keys also work.
