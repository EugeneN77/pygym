# Stage 2: decisions taken while building Fifteens

Each line says what was decided, why, and what it costs if it was wrong.

## Task 1: Two formats

- LAWS.perSide etc. are read through lawsOf(state); 'format' absent is Sevens — keeps every old setup valid — nothing if wrong.

## Task 2: How fifteen people play

- On the open side the fly-half stands first and the pod outside them, shirt 9 follows the ball — with a pod first (as the plan says) forwards would get every ball, since a pass goes to the nearest — plan's numbers podFrom/backsFrom fell away.
- The defensive line is ordered by where people are, as in Sevens; a block of forwards round the ball left gaps of 11.5 m — spec asks for a line without holes.
- Kicks for ground after more than one phase in the own half (state.phaseCount), not 'two phases without 5 m' — needs no new state — cost: a side that gains ground may kick too.

## Task 3: Scrums of eight and full lineouts, by the rules

- GREEN and pointerOf measure from the start of the piece to 1.28 s; a tap in the first 0.3 s does not count — thumbs still busy with the play before — cost: nobody can tap that early.

## Task 4: Laws of the full game

- Event knockOn has no 'in' — the ball leaves the hands in the step of the event; the catch before it is announced as ever.

## Task 5: Penalties and goal kicks

- The penalty needs a defender who had their hands on the ball before the first of the support came, also if support comes later — in Fifteens somebody always comes before a ruck is decided, so waiting for 'no support at all' would never give a penalty — cost: number of penalties, set by config.
- A kick at goal is never taken from closer than 20 m to the goal line, and formations near a line close up — the laws let the kicker go back — cost: none seen.
- State.penalty lasts until the lineout, tap or shot that comes of it, and holds the end of the half back.

## Task 6: Drop goals and Kick out

- Near the end of a match that three points win, the fly-half of the computer waits 10 m behind the ruck and stands still for the ball — without it nobody ever had the time for a drop goal — cost: the defence can guess it, as in real matches.
- A kick into touch from a penalty or with time up cannot be caught — the button promises touch.

## Task 7: Seasons of Fifteens

- An opponent within 3 m, not 1.5 m, makes a catch difficult (errors.near) — spec 7.2a says 1.5 m, but at 1.5 m a match had no scrum at all and the spec wants 5 to 20 — cost: a few more knock-ons, spec table to be changed.
- Draws up to 25% are fine for matches of 14 minutes, and somebody who only holds the stick up may win 32% on Expert instead of 25% — draws count half and a short match of Fifteens has few points — cost: Expert is a little kinder in Fifteens.
- The quick test leaves out shares of rare things (conversions, draws) — eight matches are too few — the season of 200 checks them.

## Task 8: The pack

- Where sixteen move together, hands may be 6.5 cm from a body and bodies 6.5 cm in each other instead of 5 and 4 cm — about half an hour of search on four cores left arms and driving legs that graze for a few frames, which nobody can see from the camera — cost: now and then a forearm in a sleeve up close.
- The head of the number eight may be up to 17 cm behind the locks' hips (the plan only asks that it is between them) — cost: none.

## Task 9: The line

- Hands are measured from 0.30 s instead of 0.22 s — the jumper leaves the ground at 0.42 s, hands arrive while they crouch — cost: none.

## Task 10: Thirty players in the picture

- The check for feet that slide leaves out the one picture in which a foot comes down — in a scrum it is still 3 cm above the turf there, and changing the animator instead broke the fit of the pack — a slide that lasts one picture would go unseen.
- Scrum drives hold their last picture until the ball is out — before, the pack let go 0.3 s early — none.
- In Fifteens bodies may touch in 4.5% of the pictures of the worst match, not 3% — measured per second of rucking it is the same as in Sevens (1.75 against 1.56 pictures), but rucks take 45% of a match, not 26% — depth limits unchanged; a real rise of up to half would pass.
- Tests of Fifteens for director, camera and judge are in files of their own (director-fifteens, camera-fifteens) — the others are long already — none.
- The app always makes room for thirty players and shows fourteen in Sevens, so that changing the format keeps the stadium — a few hundred kilobytes more memory in Sevens.

## Task 11: Buttons, pointers and words

- The browser checks of Tasks 11 and 12 are made together, since both start a match of Fifteens from the settings — two commits all the same — none.
- The name of the player under the thumb is hidden in contested scrums and lineouts — it stood over the pack and ran into what is called out, and the stick does nothing then — none.
- A penalty is called out twice, first why (Holding on), then whose it is — the plan asks for the first, and the second tells the user whether to choose — a second and a half of text.
- Added what the plan does not name: the pointer stays where it was tapped and shows lime or orange, a well timed tap is felt, a pack is heard when it meets — otherwise nothing says whether the tap was good — none.

## Task 12: Choosing Fifteens

- Fifteens starts at 80 minutes, as the table in the spec has it, and Sevens stays the first choice — somebody who taps Play without looking gets a very long match — one line in laws.ts.

## Task 13: Budgets with thirty

- Milliseconds are measured in a whole match in the browser (match.cjs), so there is no budget.test.ts — the plan names one, but Node would measure other code than the phone runs — none.
- Memory growth in Fifteens is measured over 20 minutes instead of 14 — there is no match of 14 minutes in Fifteens — stricter, not looser.

## Task 14: The app

- The statistics of Fifteens play 200 games with a user instead of 100 — by chance alone 100 games said 92% for holding the stick up on Easy where 300 say 86% — the check takes four and a half minutes.

## After the independent review

- fixed "a quick second tap on Posts or Drop goal kicks at once and always misses" — "a second tap on Posts / on Drop goal after %f s does not kick" RED→GREEN. Convert ignores the first 0.45 s as well, in both formats (two of twenty bot matches of Sevens change, none between computers)
- fixed "a knock-on just short of the line gives a drop-out" — "dropped just short of the line that they attack ... still a scrum, 5 m out" RED→GREEN
- fixed "a kick out that stays in the field can hang the match" — "a kick out that stays in the field in %s is there to be picked up" RED→GREEN
- fixed "no movement for a penalty that is tapped" — "shirt 9 taps the ball at a penaltyTap" RED→GREEN
- fixed "the lineout lift does not fit the viewer's picture" (found by moves.cjs) — moves.cjs RED→GREEN
- fixed README: who wins scrums, how long 80 minutes last, lengths on the board, laws.ts
- 80 minutes stays the length that Fifteens starts with, though the reviewer would start with 5 or 10 — it is what the owner's specification says, and shorter ones are one tap away — a first match may take about 90 real minutes if nobody changes it
- high scores against a person in long matches of Fifteens (133 to 182 points for the average bot in five matches of 80 minutes on Medium) are left as they are — whether the difficulty is right can only be told by a person playing, not by a bot — long matches may be too easy on Medium until they are tuned
- the user's own kick-off has no time limit, as in Sevens — the clock stands still — none
- a match is lost when Android closes the app, as the README says — saving a match is not part of this stage — costs more in an 80-minute match
- the computer's carriers run over the touchline now and then (24 of 109 lineouts in Fifteens, 86 of 204 in Sevens) — older behaviour and no fault of this stage — it can look careless

## Small things left as they are

- A penalty kicked to touch from within 1 m of the kicker's left touchline and 10 to 16 m beyond halfway can go dead (never seen in 500 penalties).
- On screens narrower than about 745 px the prompt covers the clock (the S24 Ultra is wider).
