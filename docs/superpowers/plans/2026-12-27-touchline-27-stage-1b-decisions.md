# Stage 1B: decisions taken while building the rules

Each line says what was decided, why, and what it costs if it was wrong. Stage 1C builds on these.

## Before the first task

- functions take only `state`, yet need chance, ratings, setup and events. **So:** MatchState also holds setup, events, seeds of every random stream and each player's ratings, so it is one plain object that can be saved and restored — the plan wants "one plain state object" and "no hidden copies" — if wrong: 1C sees a few more fields than it needs.
- Match.events and buttons() are typed in Task 9 but needed in Task 1. **So:** types.ts is written whole in Task 1 — none.
- steer returns nothing in the plan, but a planted foot must emit `evade`. **So:** the plant is a timer on the player, and the movement step of the match emits the event — none.
- 1C calls getUp "once the simulation frees the player", but a get-up takes 1.3 to 1.6 s. **So:** new event `getUp` when they start to rise, and the player is freed when they stand — if wrong: 1C ignores the event.
- lining up for restarts, set pieces and conversions moves players at once. **So:** only in the step that emits `setPiece`, which gains the kind `conversion`, so that 1C can cut the camera there — if wrong: 1C needs its own signal.

## Task 1: Match shell

- Scrums and lineouts need three players with the builds of forwards (0 to 2, all that 1A's places are tuned for), but Sevens wears 9 to 15 here. Shirts 12, 13 and 14 get builds 1, 2 and 1 and pack down — if wrong: 14 looks sturdier than a wing usually does.
- The pitch's measures moved from src/world/pitchPlan.ts to src/config/rules.ts, because the rules may not import from src/world; pitchPlan exports them on — none.

## Task 2: Running

- Speeding up fades with the square of speed (6 × (1 − (v/top)²)) and not evenly — an even fade needs 4.7 s to 95% of top speed, over the plan's own limit of 3.5 — if wrong: one line in movement.ts.

## Task 5: Tackles

- Whoever still has the ball on the ground stays down until the ball is away, then needs the time of getting up — otherwise the tackled player stands up in the middle of the ruck — if wrong: the carrier rises late once.
- The chance of a tackle also depends on whether the tackler goes straight at the carrier (the plan's closing angle), and a beaten carrier steps 0.6 to 1.15 m aside within 0.36 s — numbers are in src/config/play.ts, Task 11 balances them — none.
- A tackle on somebody whose arms already pass comes too late and counts as a miss — if wrong: Tackle feels unfair when pressed in that tenth of a second.

## Task 6: Rucks

- Two of the attack and one of the defence come to a ruck by themselves, a tap calls one more; the user's own player is only called when nobody else is nearer than 6 m extra — the plan names only the limit of three — numbers are in src/config/play.ts.
- Support under 0.6 s away is waited for after 1.62 s, and at 3.9 s the ruck is decided whatever happens — the plan says 'later if support is still arriving' without a number — if wrong: a ruck lasts a little longer.
- With nobody to pass to on either side the digger picks the ball up and runs, and whoever steals it always runs — the plan does not say — none.
- The phase counts up when the ball leaves the ruck, not when it is won — if wrong: the counter on screen changes half a second late.

## Task 7: Kicks, restarts and set pieces

- Between the whistle and the next line-up there is a second of pause in which everybody comes to a stop; then all are put in place in one step, which emits setPiece — the plan has them there at once — if wrong: stops feel a second long (pieces.pause).
- The defence grounds an attacking kick by itself as soon as it gathers it in its own in-goal — the spec has automatic grounding for tries and no button for this — if wrong: nobody can run such a ball out.
- Being tackled in the own in-goal after bringing the ball back counts as making it dead (5 m scrum) — follows from the same law — none.
- A kicker can be tackled until the ball has left their hands, after that the kick gets away — there are no charge-downs — if wrong: kicks feel too safe.
- Kick-offs aimed fully sideways can miss the 10 m or go straight into touch, all others are always good — the spec has the penalty for it but not how it happens — kicks.asideRestart.
- Shirts 12, 13 and 14 pack down and jump, because their builds are those of forwards; 9 feeds, and 14 throws in — none.
- A high kick can be caught between 1.45 m and 0.4 m above the ground, so that whoever stands in the landing ring gets it — none.

## Task 8: Tries and conversions

- The ball is on the turf 0.55 s after the line for a dive and 0.60 s for a touch-down, instead of the plan's 0.35 s — those are the moments in the moves that 1A made, so hand and ball agree — none.
- A carrier who is over the line while being tackled scores as well, how 'tackled', so that the picture shows the tackle and no dive — the plan has only dive and touchDown — none.
- Play goes on 1.2 s after a conversion has passed the posts, and opponents take at least 1.5 s before they kick — none.

## Task 9: Control, buttons and events

- There is no stats.ts; every number is counted where it happens (passing, tackling, kicking, scoring) — a file that only adds one would hide where — none.
- Kicks counts kicks in open play only, not kick-offs, drop-outs or conversions — the spec does not say — none.
- Without the stick the controlled player goes after a high or loose ball as well, not only after a carrier — same idea as the plan's tracking — if wrong: a player who wants to stay put has to hold the stick a little.
- While one of theirs is being brought down, Tackle shows but is dimmed — the plan's table has no line for it — none.

## Task 10: Opponents and teammates

- Src/sim/ai/think.ts added beside attack, defence and kicker; it holds when somebody makes up their mind and how they carry it out — the plan names think() but no file — none.
- TimeTo() is solved exactly; the approximation from Task 9 swung between two values for runners who meet head-on, so defenders and carriers misjudged each other — found by the two-on-one test — none.
- Whoever fetches a lost ball runs round the ruck, and one who gets up in the middle steps over the player on the ground — without it 12 of 40 matches never ended — none.
- Carrying the ball costs 5% of speed, computer players dive as far as the user's button reaches, and defenders square up in front of a carrier — none of it is in the plan; without it nobody was ever caught from behind and there were 32 tries a match — if wrong: tune running.carrying and minds.square.
- The chance of a tackle counts how the two close in on each other, not the way the tackler looks — somebody running beside the carrier was punished before — none.
- Computer kickers' goalKickError raised to 0.25/0.19/0.14/0.095 s — the starting values gave 87–90% good on Medium, the limit is 80% — none.

## Task 11: Seasons and balance

- After time the half also ends when the ball is lost in a ruck for the second time (rules.lastChances) — otherwise 1% of 2-minute halves ran over by 2 to 5 minutes — cost if wrong: one number in src/config/rules.ts
- Opponents and teammates kick the ball into touch after time when their side leads, and before half-time when far from a try — real sides do, and it ends matches — cost if wrong: endIt in src/sim/ai/kicker.ts goes
- The stick steers somebody whom a pass, an opponent's kick or a ball on the ground within a second is coming to only as far as their hands still reach — with the stick held up, 13 to 27% of passes fell and 2% of kick-offs were caught; Sevens has no knock-ons in the spec — cost if wrong: passes.strays and passes.helps, less freedom for the thumb while the ball is on its way
- Teammates go for a free ball without counting on the user's player — nobody covered when the user ran the wrong way — cost if wrong: two players at one ball now and then
- Difficulty got one new number, the opponents' tackling, and pace, reaction and ruck support changed; the plan said change starting values only — with the starting values the bot won 27% on Easy and 3% on Expert, and without a difference in tackling the steps between the levels stayed too small — cost if wrong: re-tune src/config/skill.ts
- A crowded ruck lets the one who fetches the ball pass through bodies 2 s after it was won — seven bodies wedged together stopped a match for good — cost if wrong: bodies overlap for a moment in a rare jam
- 'nothing happens for 20 s' counts phase and holder, and leaves out a kick that waits for the user — an idle user may take their time — cost if wrong: none for players
- 'play one by hand on each difficulty' was done by a script with real key presses and by looking at the pictures, as nobody can hold a controller here — how it feels under a thumb is not tested — cost if wrong: found in 1C on the phone
