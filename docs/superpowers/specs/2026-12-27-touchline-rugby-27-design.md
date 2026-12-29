# Touchline Rugby 27 · Design

**Status:** approved by the owner on 27 December 2026 · **Date:** 27 December 2026 · **Replaces:** the Rugby26 v4 specification, as the spec for a new game

## 1. Intent

Build a new Android rugby union game from scratch. It keeps the rules, modes and controls of Touchline Rugby 26 (v4) and exists for two reasons, in the owner's words: **better graphics and more realistic player animation**.

When two goals compete, player movement wins first, then image quality, then everything else.

**Success looks like this:** someone glancing at the phone takes it for a TV broadcast, and someone playing it feels weight in every run, step and tackle.

### Goals

1. Players with real human proportions, visible muscle and cloth, and distinct builds by position.
2. Movement with planted feet, momentum, lean, and contact that involves both bodies.
3. A stadium, pitch, light and weather that look like a broadcast.
4. Smooth play on the owner's phone, a Samsung Galaxy S24 Ultra, with lighter settings for mid-range phones.
5. All of v4's rules and features, delivered in stages.

### Non-goals

Online multiplayer, likenesses of real athletes, mauls, cards, injuries, substitutions, penalty tries, charge-downs, full advantage, iOS. A browser build exists for testing but is not a polished release.

### Anti-goals: this fails if, even though it works,

- feet slide, players glide, or bodies pass through each other in a tackle
- players look like shiny plastic dolls, or teammates run in step like clones
- it looks good in screenshots but stutters on a phone
- the rules are thinner than v4's

### Constraints

- **Engine:** Three.js in an Android wrapper (owner's choice).
- **Spend:** no paid assets or services. The example prompt's $20 is treated as a ceiling that isn't needed.
- **Licences:** only assets that allow commercial use. Credits screen included.
- **Offline:** no account, no network, no Android permissions.
- **No phone here:** the build machine can make the APK, run the game in Chromium and capture images. Frame rate, touch and sound can only be confirmed on the owner's phone.

## 2. Approaches considered

| Approach | Trade-off | Outcome |
| --- | --- | --- |
| Godot 4 | Animation blending, ragdolls and detail scaling built in. Larger app. | Recommended, not chosen |
| **Three.js + Android wrapper** | Small, runs in a browser for fast testing. Lower graphics ceiling, and animation systems must be built. | **Chosen by owner** |
| Kotlin + Filament | Excellent lighting, but draws only. Menus, animation and physics from zero. | Not chosen |

**What the choice means:** the player animation system (section 5) and the many-player renderer (section 6) are custom work and carry most of the risk. Stage 0 tests that risk on a real phone before the game is built on top of it.

## 3. Stages

This is several projects. Each stage ends with an installable APK and short video clips, and each gets its own plan.

| Stage | Delivers | Done when |
| --- | --- | --- |
| **0 · Phone test** | An APK with 30 animated players running under full lighting, an fps readout, and a button that copies the results. | The owner has run it and the budgets in section 8 are confirmed or lowered. |
| **1 · Sevens match** | South Africa v New Zealand, complete from kick-off to full time. New players, animation, stadium, weather, touch controls, effects sounds. | Section 10 passes for Sevens. |
| **2 · Fifteens** | 30 players, scrums, lineouts, penalties, drop goals, 50:22. | Section 10 passes for Fifteens. |
| **3 · Full game** | 114 countries with ratings, twelve tournaments, saves. The tutorial and choosing the goal kicker moved to stage 4. | The checks of its plan pass. |
| **4 · Broadcast** | Tutorial, choice of goal kicker, commentary, crowd that reacts, replays of tries, polish. | Final release. |

**Stage 0 is kept, not thrown away.** It uses the real player mesh, renderer and CMU running loops that stage 1 builds on.

**Stage 1 start screen:** choose South Africa or New Zealand, match length, difficulty, kick or receive, weather, graphics quality and sound. Choices are remembered. Squad, tutorial and tournament menus wait for stage 3. A referee on the pitch, a TMO with replays, a drone view and skip passes came with version 0.5.0: see `2026-12-29-touchline-27-drone-skip-referee-tmo-design.md`.

**Approval of this document covers stages 0 and 1 in full.** Sections marked *(stage 2)* and later fix the target, and are checked with the owner again before that stage starts.

## 4. How the example prompt was applied

The prompt's rigour carries over. Its fantasy content does not.

| Prompt asks for | This game does |
| --- | --- |
| Hero with 56+ bones | Every player has a 71-bone skeleton (63 body, 8 kit) |
| 10+ animation states | 71 moves in stage 1, listed in section 5 |
| Cape with 35 cloth bones | Shirt and shorts that swing and ripple with speed, contact and wind |
| Gothic cathedral | A seeded stadium with tiers, roof, tunnel, hoardings and floodlight towers |
| God rays, torchlight | Floodlight shafts in mist and rain, low afternoon sun |
| Flooding and water caustics | Rain that wets kit and skin, darkens turf and forms reflective puddles |
| Cobblestones and rubble | Instanced grass, crowd, rain and turf divots |
| Seeded generation | One seed sets stadium, crowd, weather, player looks and AI choices |
| Smooth blending, set speeds | Transition times live in one config file |
| 60 fps on a GTX 1060 | 60 fps on a Galaxy S24 Ultra at High quality, with phone-sized budgets |
| <150 draw calls, <512 MB textures, <2M vertices | ≤120 draw calls, ≤200 MB textures, ≤600k triangles |
| Five vantage points | Five fixed camera shots, captured for every build |
| Config object at the top | Typed config files with units and safe ranges |

## 5. Players and animation

### 5.1 Bodies

- **Source:** the MakeHuman base mesh and its body-shape targets, released under CC0.
- **Six builds:** prop, hooker/flanker, lock, number 8/centre, half-back, wing/full-back. Height, limb length, mass and muscle differ, so a prop is recognisable by outline alone.
- **Variety:** 8 head shapes, a range of skin tones, 10 hairstyles, beards, headgear, strapping, boot and sock styles. All are fictional and picked by seed. Since 0.7.1 there are six skin tones, everybody looks the same in every match, and a git-ignored file can say which tone a named player has.
- **Kit:** shirt, shorts and socks are fitted around the body rather than painted on. Colours, stripes, numbers and collars are drawn at runtime from team data.
- **Wear:** mud, grass stains and sweat build up from the player's own contact with the ground.

| Detail level | Used for | Triangles | Bones |
| --- | --- | --- | --- |
| Near | Up to 4 players on Balanced: the controlled player, ball carrier and those in contact | 12,000 | 71, with fingers and kit |
| Middle | Other players within about 30 m of the camera | 4,500 | 32, no fingers or kit |
| Far | Everyone else | 1,200 | 22 |

Levels cross-fade, so a change is never visible as a pop.

**The 71 bones:** root, pelvis, 4 spine, 2 neck, head, jaw (10) · clavicle, upper arm, upper-arm twist, forearm, forearm twist, hand per side (12) · 15 finger bones per hand (30) · thigh, thigh twist, calf, foot, toe per side (10) · ball socket (1) · 4 shirt-hem and 4 shorts bones (8).

### 5.2 Where the movement comes from

Clips from the free libraries were measured for this design:

| Need | Finding | Decision |
| --- | --- | --- |
| Walk, jog, run | Carnegie Mellon (CMU) has many clips, mostly 1–3 s long and up to about 5 m/s | Use them, cut into clean loops |
| **Full sprint, 7–10 m/s** | **No clip found is that fast. The quickest briefly reached about 6 m/s** | **Hand-build, starting from the CMU run and following the sprint targets in 5.3** |
| Cuts, side-steps, sudden stops, dives, rolls | CMU has usable clips (sets 16, 127, 128) | Use and adapt |
| Getting up from front, side and back | CMU sets 139 and 140 | Use |
| Kicks | CMU soccer kicks (sets 10, 11) | Use as reference for leg swing, rebuild for punt, drop and place kick |
| Passing | American football throws only | Hand-build the two-handed spin pass |
| Side shuffle and backpedal | 100STYLE dataset, slow but clean | Use, with the required CC BY credit |
| Tackles, rucks, scrums, lineouts | No free capture found | Hand-build in pairs, finish with physics |

Hand-built moves are made as code-driven keyframes in Blender's Python module, so every clip can be regenerated from the repository.

### 5.3 Running

Six matched loops (idle, walk 1.5, jog 3.5, run 5.5, fast 7.5, sprint 9.5 m/s) are blended by actual speed, with footfalls kept in phase. Stride length then stretches slightly so feet match the ground exactly.

| Design target | Jog 3.5 m/s | Run 5.5 m/s | Sprint 9.5 m/s |
| --- | --- | --- | --- |
| Steps per second | 2.7 | 3.1 | 4.4 |
| Step length | 1.30 m | 1.77 m | 2.16 m |
| Foot on ground, each step | 0.26 s | 0.19 s | 0.11 s |
| Forward lean | 4° | 6° | 8°, up to 35° when accelerating |
| Peak knee bend in swing | 90° | 105° | 125° |

- **Planted feet:** a foot that has landed is locked to the turf until it lifts.
- **Momentum:** speed changes at limited rates. Turning leans the body into the curve. A sharp cut above 5 m/s needs a visible plant step and costs speed.
- **Carrying:** one arm in space, two hands when a defender is within 5 m or a pass is being lined up.
- **Eyes and head** follow the ball, the pass target or the nearest threat.
- **Individuality:** each player has a slightly different rhythm, arm carriage and stride. Props run heavier than wings. No two neighbours run in step.
- **Fatigue:** breathing, posture and recovery jog change through the match. Looks only.

### 5.4 Contact

A tackle runs through four phases:

1. **Approach.** The tackler shortens stride, drops the hips and picks a side.
2. **Hit.** One of ten paired moves is chosen from direction (front, left, right, behind), height (legs, waist, chest) and closing speed. Over 0.15 s the two bodies are brought into exact alignment, and the tackler's hands and shoulder are placed on the carrier.
3. **Fall.** A physics skeleton takes over, driven towards the intended pose so players brace and reach instead of going limp. Mass and speed decide how far the pair travel.
4. **Recover.** The body settles, then the matching get-up plays (front, side or back).

The simulation always decides who wins. Physics decides only how the fall looks, so results stay fair and repeatable.

**Rucks:** arriving players lower their height, step over, bind a hand onto a real teammate's back or hip, and drive with short steps. The ball is presented by the tackled player's arm and played by the scrum-half.

### 5.5 Ball handling

- The ball sits in a hand socket with fingers shaped around it, and is never glued to a chest or palm.
- Passes leave from the fingertips on the release frame, spin on their long axis and follow the simulated path.
- Receivers turn their head early. Hands reach the arrival point before the ball does and give with the catch.
- Kicks keep v4's timing: 0.650 s to drop-kick contact, 0.416 s to punt contact, 0.460 s follow-through. Boot and ball meet on the frame the simulation launches the ball.

### 5.6 Move list, stage 1

| Group | Moves | Count |
| --- | --- | --- |
| Locomotion | idle ×3, walk, jog, run, fast, sprint, start, stop, shuffle L/R, backpedal | 13 |
| Evasion | cut L/R, side-step L/R, spin, fend L/R, stumble | 8 |
| Ball | short and long pass L/R, offload L/R, catch at chest, overhead, low and jumping, pick up, dive on ball | 12 |
| Kicking | chip, punt, drop kick, place kick with run-up | 4 |
| Tackling | ten paired hits, missed tackle, held-up wrestle | 12 |
| Breakdown | present ball, clear out, bind and drive, steal attempt, scrum-half dig and pass | 5 |
| Ground | get up from front, back, left and right side | 4 |
| Scoring and mood | dive over the line, touch down, celebrate ×3, dejected ×2, kicker's routine | 8 |
| Sevens set pieces | three-player scrum bind, scrum drive, lineout throw, lineout jump, tap and go | 5 |
| | **Total** | **71** |

Stage 2 adds the eight-player scrum (crouch, bind, set, drive, ball out), the full lineout (lift pod, steal, landing) and drop-goal and penalty routines.

### 5.7 Blending

Transitions carry the old movement's speed into the new one and fade the difference out, instead of cross-fading two poses. Defaults: 0.20 s for running changes, 0.12 s for ball actions, 0.08 s into contact, 0.30 s out of get-ups. Upper and lower body can play different moves, so a player passes without breaking stride.

## 6. Graphics

### 6.1 Picture

```text
┌──────────────────────────────────────────────────────────────┐
│ RSA 12  ▌ 7–5 ▐  NZL     1:24  2nd half · Phase 3 · 18 m     │
│            floodlight glow, mist, blurred crowd              │
│                       H  posts                               │
│            ·    ·  far players, long shadows  ·              │
│                 ▲ defender (orange ring = carrier)           │
│        support        ● YOU  11 NDLOVU         support       │
│                    (lime ring)                               │
│  ◯ stick                              [Pass L] [Pass R]      │
│                                            [ Kick ]          │
└──────────────────────────────────────────────────────────────┘
```

### 6.2 Light and weather

| Preset | Look |
| --- | --- |
| Clear afternoon | Low warm sun, long hard shadows, half the pitch in stand shade |
| Overcast | Soft even light, rich turf colour |
| Floodlit night | Four towers, four faint shadows per player, bright pitch against dark stands |
| Night rain | As above, with rain streaks in the beams, splashes, puddles and wet kit |

- Surfaces use physically based materials: skin, cotton jersey, leather boots, ball rubber, turf, painted steel.
- Skin gets a soft light wrap and sweat shine, so it doesn't read as plastic.
- Ambient light and reflections come from a captured image of the generated stadium and sky.
- One shadow map follows the play. Soft contact shadows under every boot stop players from floating.
- Broadcast colour grading, gentle glow around floodlights, and slight background blur in replays only.
- **Weather is visual only.** It does not change ball flight, handling or bounce, so v4's tuned balance still holds.

### 6.3 Pitch

Mown bands with visible direction, worn patches, painted lines with grass showing through, and real grass blades near the camera. Turf scuffs and turns muddy where rucks happen, and stays that way for the match.

### 6.4 Stadium and crowd

A generator builds the stadium from the seed and config: number of tiers, roof type, capacity, corner gaps, tower height, hoardings with fictional sponsors, tunnel, dugouts and flags. The same rules always produce a stadium that makes sense.

The crowd is 6,000–20,000 instanced figures in team colours that sit, stand, clap, wave and leap. Reactions spread from the stand nearest the action.

### 6.5 Camera

v4's behaviour stays: always behind the user's team, always attacking up the screen. It pulls back for high balls and moves over the kicker's shoulder for kicks. New: gentle lag and sway like a cable camera, a small kick on heavy hits, and a low angle for tries.

### 6.6 Quality presets

The app calls Performance **Low** and Balanced **Medium**. Which one a phone starts with, and at how many pictures a second, is in the [design of 0.7.0](2026-12-29-touchline-27-every-samsung-design.md).

| | Performance | Balanced | High (default on the S24 Ultra) |
| --- | --- | --- | --- |
| Rendered pixels, at most | 0.9 M | 1.55 M | 3.0 M |
| Shadow map | 1024, near players only | 2048 | 2048, softer |
| Edge smoothing | Fast filter | 4× multisample | 4× multisample |
| Near-detail players | 2 | 4 | 6 |
| Grass blades | Off | Near camera | Wider area |
| Crowd | 6,000 | 12,000 | 20,000 |
| Glow, light shafts | Off | Shafts | Both |

Resolution drops automatically, to 70% at the lowest, before the frame rate does. A picture that is stretched to fill the screen is sharpened, the more the further it is stretched.

## 7. Game rules and features

These carry over from v4. Where a number is listed, it is a starting value.

### 7.1 Formats

| | Sevens | Fifteens *(stage 2)* |
| --- | --- | --- |
| Players | 7 a side: shirts 9–15 | 15 a side |
| Match length, total minutes | 1, **2**, 3, 5, 14 | 1, 2, 3, 5, **10**, 20, 40, 80 |
| Restart after a score | Scoring team kicks | Conceding team kicks |
| Points | Try 5, conversion 2 | Also penalty 3, drop goal 3 |
| Conversion timer | 30 s | 60 s |
| Scrum and lineout | 3 a side, assisted | 8-player scrum with timed Drive, lineout with timed Jump |
| Extra time in knockouts | 5-minute periods, first try wins | Two 10-minute periods, then next score wins |

Pitch 100 × 68 m plus 7 m in-goals. Halfway is zero, goal lines at ±50 m, 22 m lines at ±28 m. Default first kick-off: the user kicks.

### 7.2 Flow of play

- **Clock** runs in open play, contact, rucks and set-piece sequences. It stops for restarts, conversions and stoppages. At zero, play continues to the next stoppage, and a try still earns its conversion. The side that received first kicks off the second half.
- **Kick-off** must travel 10 m. Short range 17–22 m, deep range 34–44 m. The nearest onside runners chase.
- **Pass** goes to the nearest runner on that side who is level or behind, less than 15 m away and more than 0.85 m across. One follow-up pass can be queued.
- **Tackle:** one offload is allowed before the tackle completes. A mistimed tackle costs recovery time.
- **Ruck:** Secure or Steal once per ruck. Arrival time, distance and tackle quality decide it. There is no phase limit.
- **Interception** immediately turns the defender into the attacking carrier.
- **Try** grounding is automatic. The conversion is taken in line with the grounding spot.
- **Touch:** a carrier in touch gives the opposition the lineout. A direct punt into touch from outside the kicker's 22 gains no ground.
- **Bad restart:** free kick in Sevens, scrum option in Fifteens.
- **In-goal:** when the defence grounds an attacking kick, the restart is a 22 m drop-out in Sevens and a try-line drop-out in Fifteens. A defender who takes the ball back and makes it dead concedes a 5 m attacking scrum.

**Fifteens additions *(stage 2)*:** 50:22 kicks keep the throw. A held-up attacker can lead to a try-line drop-out. A pressured receiver may knock on, giving a scrum. An isolated carrier may be penalised for holding on. Penalties offer Tap, Touch or Posts (within 55 m, 30 s to choose). Drop goals are available within 42 m and more than 5 m out, with a 3.5 s aiming window. Missed three-point shots restart with a 22 m drop-out. The chosen kicker takes penalties, and the carrier takes drop goals. Defenders close more slowly in matches of 10 minutes or less. Section 7.2a has the remaining detail. The v4 spec it comes from isn't stored here because it contains real players' names.

### 7.2a Fifteens in detail *(stage 2)*

Added 2026-12-28, after the owner said to go on with the next steps. Everything not listed here works as in Sevens.

| Situation | What happens |
| --- | --- |
| **Shirts** | 1 and 3 props, 2 hooker, 4 and 5 locks, 6 and 7 flankers, 8 number eight, then 9 to 15 as in Sevens. Forwards' ratings come from their position |
| **Clock at zero** | The half ends at the next stoppage, but a penalty is always taken, and so is the lineout after a penalty kicked to touch |
| **After points** | The side that conceded kicks off |
| **Scrum** | Eight a side in a 3–2–3. Crouch, bind and set take 1.0 s. The ball goes in at 1.28 s, in the middle of the green band. One tap of **Drive** counts. The scrum is decided at 1.65 s, the ball reaches the number eight's feet and the scrum-half picks it up at 3.2 s |
| **Lineout** | Hooker throws, seven stand in the line, and one jumper is lifted by two, at the front or in the middle. Both sides jump at 1.28 s, in the middle of the green band. One tap of **Jump** counts, decided at 1.65 s, caught at 2.08 s, and away to the scrum-half by 2.9 s |
| **Who wins it** | Feed 90%, throw 85%, before timing. Well timed adds 8 points for the side that has it, or takes 30 from the side that does not. Badly timed costs the user 12 points of their own ball. Each step of difficulty above Medium takes 3 points from the user, and below it gives 3 |
| **Bad restart** | Scrum on the middle of the line it was taken from, never nearer than 5 m to the goal line |
| **Try-line drop-out** | Taken from the goal line. It has to go 5 m |
| **Held up** | A carrier who is wrapped up on their feet over the line is held up 25% of the time: try-line drop-out |
| **Knock-on** | Somebody who takes a pass or a high ball with an opponent within 3 m drops it 6% of the time. Scrum to the other side. In the in-goal that they attack: try-line drop-out |
| **Holding on** | When the first defender has hands on the ball before any support is there, the tackled side is penalised 45% of the time instead of just losing the ball |
| **Penalty** | **Tap** from the mark. **Touch**: the kicker finds the touchline 20 to 40 m further on, by their Punt, never nearer than 5 m to the goal line, and keeps the throw. **Posts** within 55 m: a place kick worth 3. After 30 s the game chooses: Posts within 40 m, else Touch |
| **Conversion and penalty goal** | Place kicks from a tee, within 60 s. A conversion that is late is lost. A penalty that is late gives a scrum to the other side |
| **Drop goal** | The first tap starts the pointer, which runs for 3.5 s while play goes on. The second kicks. A tackle in between ends it |
| **Missed penalty or drop goal** | 22 m drop-out |
| **50:22** | Kicked from the own half by a side that won the ball there, bounced in the field, out inside the other 22: the kicking side throws in |
| **Kick out** | When time is up, **Kick** with the stick pulled back finds touch by itself, in both formats |
| **Short matches** | With 10 minutes or less in all, the side without the ball moves up at 85% of its pace |

A season of 80-minute matches between two Medium sides has to look like rugby: 35 to 75 points, 2 to 6 tries a side, 12 to 35 lineouts, 5 to 20 scrums, 5 to 25 penalties, 25 to 90 kicks in play, 85 to 98% of rucks kept.

### 7.3 Controls

Left thumb: round joystick, 12% dead zone, speed follows displacement. Right thumb: buttons that change with the situation.

| Situation | Touch | Keyboard (testing) |
| --- | --- | --- |
| Move | Stick | W A S D |
| Kick off, short kick-off | Aim, **Kick off**. Pull back for short | A/D + Space, S + Space |
| Pass or offload | **Left**, **Right** | Q, E |
| Chip, long punt | Tap **Kick**, or hold and release | Space |
| Catch, intercept | **Catch**, **Intercept** | F |
| Tackle, Secure, Steal, convert | Matching button | Space |
| Scrum, lineout *(stage 2)* | **Drive**, **Jump** in the green band | Space |
| Penalty *(stage 2)* | **Tap**, **Touch**, **Posts** | Q, E, Space |
| Drop goal *(stage 2)* | **Drop goal**, then **Shoot** | G twice |
| Pause | Icon or Android Back | Esc |

New: a light vibration on tackles and kicks, which can be turned off. It uses the web vibration call only if that works without an Android permission. Otherwise it is dropped.

**Display:** scoreboard with flags, codes, score, time, half, phase and distance to the line. Lime ring for the controlled player, orange for the opposing carrier. Nameplate, kick guide, landing ring, power bar and conversion meter appear when needed. Losing focus pauses the match. Full time shows score, passes, offloads, tackles, kicks and interceptions.

### 7.4 Tuning values

| Value | Setting |
| --- | --- |
| Top speed | 9.0 m/s × (0.70 + 0.0037 × Pace). Pace 99 is about 9.6 m/s |
| Kick power | 0 to 1 at 1.12 per second |
| Open-play kick range | 13 + 0.05 × (Punt − 55) + power × (17 + 0.125 × Punt) metres |
| Ball flight | Gravity 9.81 m/s². First bounce keeps 42% of vertical and 51% of forward speed |
| Pass time | 0.18 + 0.05 × distance, seconds. Can be intercepted from 15% to 94% of flight |
| Tackle, intercept | Actions 0.49 s and 0.74 s. Lockouts 1.04 s and 0.87 s |
| Ruck | Commit within 1.48 s. Resolves from 1.62 s (Sevens) or 2.55 s (Fifteens) |
| Successful kick at goal | Crosses above 3.1 m, within 2.72 m of centre |
| Scrum and lineout *(stage 2)* | Green band centred 1.28 s after the start. Within 0.34 s counts as well timed |

```text
Kick at goal: x = distance from pitch centre, G = Goal rating, t = seconds
spread        = (4.12 + 0.154 × |x| + D) × (2.14 − 0.013 × G)
D             = 0 for conversions, 0.085 × max(0, 30 − forward position) for penalties and drop goals
pointer speed = 3.94 − 0.021 × G
lateral error = spread × cos(t × pointer speed)
green share   = 2.72 / spread
```

| Difficulty | Offload window | First AI pass decision |
| --- | --- | --- |
| Easy | 630 ms | 790 ms |
| Medium (default) | 548 ms | 540 ms |
| Hard | 507 ms | 415 ms |
| Expert | 466 ms | 290 ms |

Harder levels also run, react, pass, intercept, support and convert better. In 0.3.1 Medium, Hard and Expert each became harder by one step, because the owner found Medium too easy. The user's team-mates, and both sides of a match without a user, play at 589 ms and 665 ms whatever the level. Stage 1 ships all four, selectable on the start screen.

### 7.5 Countries and tournaments *(stage 3)*

Changed on 29 December 2026 at the owner's request: every country with its players' names, and all the big tournaments under other names.

- **Countries:** the 114 national sides in the appendix, each with a flag, a home kit in its national colours, a strength from the World Rugby ranking points of 28 December 2026, and faces that suit it. The user picks both sides of a single match.
- **Kits never clash:** the user's side wears its home kit. The other side changes when the two shirts are too alike.
- **Strength** shifts the ratings that belong to a shirt number. South Africa and New Zealand keep the ratings of stage 2. The level of difficulty still counts.
- **Names:** the app has 15 real names for every country. They come from the owner's 75 team sheets of 2026 and, for the other 39, from the newest sheet or squad that could be found. The names stay out of this repository. A build without them shows position names.
- **Tournaments**, each with a save of its own for each format. The user plays their own fixtures, and the rest is worked out from the strengths. Match length and level are chosen before the first match and stay the same to the end. A match that is left, or that was on when the app closed, is played again from its start.

| Here | Stands for | Teams | Structure |
| --- | --- | --- | --- |
| Atlas Grand Trophy | World Cup | Top 24 | Six pools of four, round of 16 to final, bronze match |
| Crownvale Shield | Six Nations | FRA IRE SCO WAL ENG ITA | Single round robin. Winning all five adds 3 points |
| Crosswind Series | Rugby Championship | RSA NZL ARG AUS | Home and away. The try bonus needs 3 more tries than the opponent |
| Meridian Twelve | Nations Championship | Crownvale six v Crosswind four, FIJ, JPN | Every team in the other group, then placement finals |
| Equator Twelve | Nations Cup | CAN CHI SAM TGA URU USA v GEO HKG POR ROU ESP ZIM | Every team in the other group. The table decides |
| Coral Seas Cup | Pacific Nations Cup | FIJ SAM TGA and JPN USA CAN | Two pools of three, semi-finals, final, bronze match |
| Amber Road Cup | Rugby Europe Championship | GEO ESP NED SUI and POR ROU BEL GER | Two pools of four, semi-finals, final, bronze match |
| Savanna Crown | Africa Cup | ZIM NAM KEN MAR ALG SEN UGA CIV | Quarter-finals to final, bronze match |
| Monsoon Cup | Asia Championship | HKG KOR UAE SRI | Single round robin |
| Condor Cup | South American Championship | URU CHI PAR BRA | Single round robin |
| Golden Laurel | Olympic sevens | FRA RSA FIJ AUS NZL ARG IRE USA KEN URU SAM JPN | Three pools of four, quarter-finals to final, bronze match. Sevens only |
| Harbour Sevens Tour | World sevens series | ARG AUS FIJ FRA NZL RSA ESP KEN | Six legs of two pools of four, semi-finals, finals. 20, 18, 16, 14, 12, 10, 8 and 6 points a leg. Sevens only |

Club competitions are left out, because the teams are countries.

Atlas pools: A FRA GEO JPN HKG · B IRE ITA SAM ROU · C NZL FIJ POR BEL · D RSA WAL USA CAN · E ENG AUS CHI URU · F SCO ARG TGA ESP. The top two and four best third-placed teams advance.

Table points: win 4, draw 2, losing by 7 or fewer 1, scoring four or more tries 1. Ties are split by score difference, tries, then ranking.

A knockout or placement match cannot end in a draw. Extra time is as in 7.1, with periods as long in proportion as the match, and at least a minute.

Moved to a later stage: the tutorial, and choosing who kicks at goal.

### 7.6 Sound

Stage 1 has a referee whistle, boot on ball, contact, crowd bed and crowd swells, all generated in code or CC0. Stage 4 adds two-voice offline commentary made with a synthetic voice whose licence allows commercial use.

## 8. Performance budget

**Reference phone:** Samsung Galaxy S24 Ultra. It is a high-end phone, so High is its default preset.

**Other phones:** Android 8.0 or newer with an up-to-date System WebView and WebGL 2. Balanced and Performance exist for mid-range phones, but they are unproven until someone runs the test app on one.

**Heat:** since 0.7.0 the game draws at most 60 pictures a second and eases off when Android says that the phone gets warm. The limits for that are a first guess. The Long test reports battery temperature, headroom and thermal status, and those reports correct them.

| Measure | Limit |
| --- | --- |
| Frame rate, High on the S24 Ultra | 60 fps typical. Slowest 1% of frames no worse than 50 fps |
| Frame rate, Balanced on a mid-range phone | 60 fps typical. Slowest 1% of frames no worse than 45 fps |
| Frame rate, Performance | Never below 30 fps in a full match |
| Draw calls, shadows included | 120 |
| Triangles, shadows included | 600,000 |
| Texture memory | 200 MB |
| Simulation, animation and physics per frame | 5 ms |
| Players in physics falls at once | 6 |
| Memory growth over a 14-minute match | Under 20 MB |
| APK size | 80 MB |
| Cold start to menu | 8 s |

All players of one detail level are drawn together from one shared mesh, with poses and body builds read from textures. That keeps 30 players to a handful of draw calls.

If stage 0 misses these numbers, cut in this order: grass blades, crowd size, glow, shadow resolution, near-detail count. Animation quality is cut last.

## 9. Structure

The simulation knows nothing about graphics. It runs in fixed 1/60 s steps, takes a seed and inputs, and gives the same match every time. Animation and rendering only read from it.

| Part | Responsibility |
| --- | --- |
| `sim/` | Rules, players, AI, ball, restarts, scoring. Testable without a screen |
| `anim/` | Clip player, running blend, foot and hand placement, paired tackles, physics falls |
| `render/` | Many-player renderer, materials, light, weather, camera, presets |
| `world/` | Seeded stadium, pitch, crowd |
| `ui/` | Menus, match display, touch controls |
| `audio/`, `save/` | Sound mixing. Settings and progress under the key `tl27` |
| `config/` | Every tunable value |
| `pipeline/` | Offline scripts that turn MakeHuman and motion data into game assets |
| `android/` | WebView wrapper and APK build |

Config is typed, commented and range-checked. For example:

```ts
export const match = {
  seed: 27,                 // any integer; same seed + same inputs = same match
  weather: 'floodlit',      // 'clear' | 'overcast' | 'floodlit' | 'rain'
};
export const anim = {
  blend: { run: 0.20, ball: 0.12, contact: 0.08, getUp: 0.30 }, // seconds
  maxLeanDeg: 35,           // 0–45
  footLock: true,           // plant feet on turf
  fallStiffness: 0.6,       // 0 = limp, 1 = rigid
  clothSwing: 1.0,          // 0–2
};
export const stadium = {
  tiers: 2,                 // 1–3
  roof: 'ring',             // 'none' | 'sides' | 'ring'
  towerHeight: 48,          // metres, 25–70
};
```

**Technical calls**

- TypeScript with a pinned Three.js release, using WebGL 2. The newer WebGPU path is skipped because its support inside Android's WebView could not be confirmed.
- Rapier (Apache 2.0) for physics falls.
- Android minimum API 26, target API 36. New app ID `game.touchline.rugby27`, so it installs beside v4.
- The game lives in `touchline27/` in this repository.
- The signing key is never committed. It is handed to the owner, who must keep it: without it, later versions cannot update the installed app.
- A README covers controls, expected performance, supported devices, config and rebuilding every asset.

## 10. Verification

Every stage must pass these. Items marked **phone** need the owner's device.

| Area | Check |
| --- | --- |
| **Seeds** | Ten seeds give ten different, sensible stadiums and squads. The same seed twice gives identical results. All player meshes rebuild from the pipeline |
| **Feet** | A planted foot moves less than 2 cm while on the ground |
| **Popping** | No unexplained jump in any joint between frames, checked automatically over full matches |
| **Hands** | Ball stays within 3 cm of the carrying hand. Tackler's hands within 5 cm of the opponent during the hold |
| **Bodies** | Overlap in contact under 4 cm |
| **Kicks** | Boot meets ball within 2 cm on the launch frame |
| **Kit** | Cloth visibly differs between idle, sprint and tackle, and doesn't cut into legs |
| **Five shots** | Behind the carrier, tackle close-up, conversion over the shoulder, corner flag, high establishing view. In all four weathers, each reads as a broadcast frame |
| **Grounding** | Shadows anchor every player. Wet turf reflects lights and stands |
| **Rules** | Automated tests for every rule in section 7. Hundreds of simulated matches finish with plausible scores at each difficulty |
| **Budget** | Draw calls, triangles and memory measured in Chromium. Frame rate, heat and battery on the **phone** |
| **Feel** | Touch delay, vibration, sound, pause and resume on the **phone** |

**Your part each stage:** watch the clips, install the APK, and say what looks wrong. Movement that passes the numbers but looks wrong to you has failed.

## 11. Risks

| Risk | Plan |
| --- | --- |
| Hand-built sprints and tackles look stiff | Built first in stage 1 and shown as clips before match code depends on them |
| Three.js cannot hold 30 players at 60 fps on the phone | Stage 0 finds out early. Cut order in section 8 |
| It runs well on the S24 Ultra but badly on ordinary phones | Budgets stay sized for mid-range phones. Test on one before any public release |
| Physics falls look floppy or explode | Driven towards poses, time-limited, with a plain animated fall as fallback |
| WebView version differs between phones | Check at start-up, clear message if too old |
| Heat slows long matches | 14-minute test on the phone, automatic resolution scaling |

## 12. Left to the builder

File formats, shader details, physics settings, AI internals beyond the values above, menu styling, sponsor names, test tooling, and exact clip selection within section 5.2.

## Credits required

- "The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217."
- 100STYLE dataset, CC BY 4.0.
- MakeHuman base mesh and targets, CC0 (credit by courtesy).
- Three.js, Rapier, fonts and flags, per their licences.

## Appendix · Teams in ranking order

World Rugby men's rankings, 21 December 2026, as bundled with v4.

France FRA, Ireland IRE, New Zealand NZL, South Africa RSA, England ENG, Scotland SCO, Argentina ARG, Australia AUS, Wales WAL, Fiji FIJ, Italy ITA, Georgia GEO, Japan JPN, Samoa SAM, Portugal POR, USA USA, Chile CHI, Tonga TGA, Spain ESP, Uruguay URU, Canada CAN, Belgium BEL, Romania ROU, Hong Kong China HKG, Zimbabwe ZIM, Netherlands NED, Namibia NAM, Czechia CZE, Switzerland SUI, Poland POL, Paraguay PAR, Russia RUS, Brazil BRA, Kenya KEN, Mexico MEX, Germany GER, Sweden SWE, Malta MLT, Korea KOR, Tunisia TUN, Morocco MAR, United Arab Emirates UAE, Colombia COL, Cayman Islands CAY, Philippines PHI, Algeria ALG, Madagascar MAD, Senegal SEN, Sri Lanka SRI, Uganda UGA, Ukraine UKR, Trinidad & Tobago TTO, Croatia CRO, Luxembourg LUX, Lithuania LTU, Moldova MDA, Malaysia MAS, Israel ISR, Barbados BAR, Chinese Taipei TPE, Denmark DEN, Jamaica JAM, Austria AUT, Latvia LAT, Zambia ZAM, Cook Islands COK, Cote D'Ivoire CIV, Kazakhstan KAZ, Bermuda BER, Serbia SRB, Thailand THA, Singapore SGP, Botswana BOT, Guyana GUY, Nigeria NGR, Venezuela VEN, Bulgaria BUL, Finland FIN, Peru PER, Andorra AND, Ghana GHA, St Vincent and the Grenadines VIN, Slovenia SLO, Turkey TUR, Hungary HUN, India IND, Burkina Faso BUR, Guam GUM, Qatar QAT, Lesotho LES, Iran IRI, Costa Rica CRC, China CHN, Bosnia & Herzegovina BIH, Papua New Guinea PNG, St Lucia LCA, Bahamas BAH, Uzbekistan UZB, Eswatini SWZ, Rwanda RWA, Mauritius MRI, Norway NOR, Pakistan PAK, Nepal NEP, Laos LAO, Cameroon CMR, Niue Island NIU, Burundi BDI, Solomon Islands SOL, Indonesia INA, Monaco MON, Greece GRE, Vanuatu VAN, American Samoa ASA.
