# Version 0.6.0: decisions taken while building the closer drone, Switch, team sheet, reserves and try replays

Each line says what was decided, why, and what it costs if it was wrong.

## The design

- It was not put to the owner for approval, because they had asked for exactly these four things and prefer not to be asked. Cost: a change after they have seen it.

## Drone view

- It looks more steeply for one's own player under a high kick, and rises for a broad stretch as well as a long one. With the first numbers that player was out of the picture. Cost: more tilt than needed under high balls.
- 20 m of pitch from top to bottom hold in 99% of open play, and 17 m always. Cost: a moment with less pitch ahead.

## Switch

- It always gives the closest player to the ball carrier, also to whoever has them already. First a second press gave the next closest, but the owner had asked for a button that "keeps selecting the closest player", and one calm press in three took them away from that one. Cost: the second chaser can only be had once they are the closest.
- Pass right rests for 0.45 s after the last press of Switch, which has the same place on the screen. Otherwise a late tap threw away a ball that had just been won.

## Replay of tries

- No replay after a try that the TMO has just given, because everybody has seen it twice. Cost: no third look.

## Team sheet and reserves

- The shirt number stays the place for the rules, and what is printed is who plays there. Cost: a scrum-half on the wing still does not feed the scrum.
- A team that somebody picks is kept for each country and format, also in tournaments. Cost: one press on **Default team**.
- They come on at the kick-off after half-time and not at the whistle, which blows in the middle of a tackle.
- On small screens the list scrolls beside the ball, and the legend of the bars is left out. Cost: somebody with a very small phone has to guess what the bars are.
- When several come on together, the display only says how many. The pause shows who.
- **Reserves** stands on the line of the title in the pause. In the corner it lay under the pause icon, and the same tap could press it.
- Reserves are placed by what they have started as in the last ten matches, not by the number they wore, because teams bench six forwards. Cost: other numbers than in their last match.

## What the final review found

A fresh reviewer read all of it, played 280 matches with random changes, and lost the graphics around a try. Nobody was lost, doubled or changed in open play, and every try led to one conversion. Fixed, each with a test that failed first: Switch hopping away from the closest, the ball thrown away by a late tap, Switch grey after rucks, changes in the tackle that ends the half, and long names cut on the sheet.

Left as they are:

- When a new kicker comes on while the pointer runs, the pointer jumps.
- In one of 13 close-ups a defender's legs went through the diving scorer.
- In 14 teams two players have the same first letter and surname.
