# Touchline Rugby 27 · Closer drone, switch button, team sheet and try replays

Asked for by the owner on 29 December 2026, for version 0.6.0. An addition to `2026-12-27-touchline-rugby-27-design.md`, whose constraints and budgets hold.

## What was asked, and why

1. The drone is a bit far away: bring it in a bit closer.
2. When chasing the opposition, one button that keeps selecting the player closest to the ball carrier.
3. The team roster before the match begins: there is a default team, one can change who runs on, and swap in a reserve during the match.
4. After a try a replay of it, closer and clearer than normal play.

## Approaches

| Question | Considered | Chosen, and why |
| --- | --- | --- |
| Which player the button gives | (a) Step through everybody by distance. (b) Always the closest, and nothing when one has them already. (c) The closest, and from there, a moment later, the next one | **(c).** Hammering the button stays on the closest. A calm second press gives another chaser when the closest is beaten |
| When a reserve comes on | (a) At once. (b) When play next stops | **(b)**, as the laws have it, and nobody changes in full view. If play stands already, at once |
| Where the try replay runs | (a) The session holds the rules and plays a film. (b) The rules wait during the try, as they do for the TMO | **(b).** Skip, pause, lost graphics and the clock work already that way |
| How the chosen team is kept | (a) In the settings. (b) By country and format, on its own | **(b).** Every country has its own people, also in tournaments |

## Drone view

- About one and a half times as close: 17 m up instead of 28. Players look at least 1.5 times as tall as before, and it still shows more than the television camera: at least 32 m from side to side on the phone and 20 m of length.
- It still rises for a long kick until the ball, where it lands and one's own player fit.

## Switch

- **Switch**, above Tackle, whenever the other side has the ball in open play. **E** on a keyboard.
- A press gives the player closest to the ball carrier who is on their feet and onside. Within 0.8 s of the last change it stays with them. After that a press by whoever has the closest already gives the next closest.
- Whoever was picked stays under the thumb for 4 s, even if the computer would hand control on, unless they are on the ground or out of play, or one's own side gets the ball.

## Team sheet

- **Play**, also in a tournament, opens the team sheet. Fifteens has eight reserves, shirts 16 to 23. Sevens has five: 7, 8, 21, 22 and 23.
- Everybody is there with number, name, position and three bars for pace, tackling and kicking. Tap two players and they change places: a reserve comes in, or two starters swap positions. **Default team** puts it back. The other side can be looked at, not changed.
- The choice is kept on the phone for each country and format. **Kick off** begins the match. **Restart** and **Play again** begin at once with the same team.
- Whoever takes a place plays there: the number 10 place kicks, whoever stands in it, with their own ratings, build, face and shirt number.
- During the match: Pause, then **Reserves**. Tap a player and a reserve, and they change over when play next stops. Until then it can be taken back. Whoever has gone off stays off. The display tells who came on for whom.
- Reserves have real names in the owner's build, from the same match records as the starters, and made-up ones or positions in the public code.

## Try replay

- After every try, and after the joy, the try once more in slow motion: the last strides from beside the scorer, then the ball going down from close by. About eight seconds. A try that the TMO has just shown is not shown again.
- Closer: the scorer fills at least a third of the height of the picture in the first look, four times as much as in play from the drone.
- **Skip** ends it. The clock stands. A frame and a strip say that it is a replay, who scored, and where in it one is.

## Budgets

A longer film needs more memory: one block of at most 26 MB per match (20 before). Everything else stays.
