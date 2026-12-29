# Stage 3: decisions taken while building countries and tournaments

Each line says what was decided, why, and what it costs if it was wrong.

## Task 2: Player names

- Fifteen names for every country, from the owner's sheets first and else from the newest whole team sheet in World Rugby's records. None of them is in this repository. Some are years old, because those countries have not had a sheet published since. Two teams come from squad lists, with positions guessed. Cost: players who have retired since.

## Task 3: A match between any two

- The user's side always wears its home kit, and the other side changes if the shirts are too alike, also for people who cannot tell red from green.
- South Africa against New Zealand looks and plays exactly as before.

## Task 4: Strength

- `npm run versus` instead of an option of `npm run season`: the season plays equal sides and has nothing to do with this.
- Ten ranking points win 59 to 78% of matches, depending on the format. The plan wanted 65 to 90%. More would have made 40 points hopeless. Cost: favourites lose a little too often in short matches.

## Task 6: Tournaments

- In later legs of the Harbour Sevens Tour the pools are drawn from the standings so far, with the best two apart. The plan left this open. Cost: pools other than those of the real series.
- Club competitions are left out, because the teams are countries.

## Task 7: Saves

- A save holds the user's own results, the seed, the length and the level. Everything else is worked out again from those. Results of the other matches depend on the length, so length and level cannot change half-way. Cost: whoever finds the level too hard has to start again.
- `VERSION` in `src/save/cups.ts` has to be raised whenever the same results would no longer make the same tournament. Tournaments that are going on are then lost.

## Task 9: Playing a tournament

- The switch between Fifteens and Sevens is on the list of tournaments, not in each one.
- Restart and Exit both leave a tournament match to be played again. Cost: a defeat can be avoided by leaving in time.

## After the final review

Fixed, each with a test that failed first:

- The Coral Seas Cup crashed at its end unless the user won it, because its pools have three teams.
- Back, a call or a locked phone in the seconds after the whistle led to a pause menu whose Restart played the wrong match. It now leads to the result.
- A second tap on Continue deleted a finished tournament. It is now kept until the next one starts.
- Twelve pairs of countries wore the same striped shirts, such as Peru and Indonesia. The second side now changes.
- Namesakes had their shirt number twice on the name plate.

Left for later:

- Simulated scores stay near 25 points a side in Sevens of 14 minutes and Fifteens of 40 and 80 minutes, where played matches reach 40 to 98.
- No test ties the outcome of a kept tournament to the version of the save.
- In sudden death of an 80-minute match the computer may pass up a kick that would win it.
- `keptCups` is only used by its test.
- One picture in twelve matches between other countries has the ball 35 cm from the hand, where the limit is 30.
