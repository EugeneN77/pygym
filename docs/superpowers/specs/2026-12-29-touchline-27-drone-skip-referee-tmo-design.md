# Touchline Rugby 27 · Drone view, skip pass, referee and TMO

Asked for by the owner on 29 December 2026, for version 0.5.0. An addition to `2026-12-27-touchline-rugby-27-design.md`, whose constraints and budgets hold.

## What was asked, and why

1. The option to watch from a drone, "to have a bigger picture of what's going on".
2. The option to skip a player when passing.
3. A referee in the game, whom one can see.
4. A TMO who reviews discrepancies and penalties: a replay of, say, a high tackle or an infringement, so that one sees the TMO replaying it and then making the decision.

## Approaches

| Question | Considered | Chosen, and why |
| --- | --- | --- |
| How to replay | (a) Play the rules again from saved inputs. (b) Keep what was drawn | **(b).** Falls are physics and never come out twice the same. A replay has to show exactly what one saw. It is also the cheapest: a copy of the poses, thirty times a second |
| Who decides | (a) The picture looks for contact and the rules obey. (b) The rules know the truth and the picture shows it | **(b).** The rules stay free of graphics and repeatable. A high tackle really is drawn high, so the replay and the decision agree |
| Where the referee lives | (a) A 31st player in the rules. (b) Only in the picture | **(b).** Nobody can bump into them, nothing about results or seeds changes |
| Skip pass | (a) Hold the pass button. (b) Two more buttons | **(b).** Holding makes every normal pass wait until it is clear that it is not a long press |

## Drone view

- A setting, **View: TV or Drone**, under Settings and in the pause menu, and a button next to Pause that changes it during play. **V** on a keyboard. Kept on the phone.
- The drone hangs behind and high above the ball and looks down at about 50°, and one still attacks up the screen. It shows at least 45 m from side to side and 35 m of length around the ball on the phone, except in front of one's own goal line, where the stand is in its way and it looks down more steeply.
- Kicks at goal keep their own cameras, because one aims there. So do the referee and the replays.
- Rings on the turf are drawn wider, and whoever has the ball has one, whichever side they are on.

## Skip pass

- Two smaller buttons above the pass buttons: **Skip left** and **Skip right**. **Z** and **C** on a keyboard. They are there whenever passing is, and faint when there is nobody to skip to.
- The ball goes past the nearest receiver on that side to the next one, up to 24 m away, with the long wind-up. It flies for as long as its distance takes, so it can be intercepted for longer.
- Works in open play. An offload stays with the nearest.

## Referee

- One referee on the pitch, in a shirt that neither side can be mistaken for, without a number, clean-shaven or not like anybody else.
- Runs with play about 6 m from the ball towards the middle of the pitch, stands beside rucks, scrums and lineouts, next to kicks, and gives way to everybody.
- Signals: whistle, arm out for the side that gets a penalty, scrum or free kick, arm up for a try, the box drawn in the air for the TMO, and arms swept open for "no offence".

## TMO

What is reviewed:

| What | When | What the pictures show | Decision |
| --- | --- | --- | --- |
| **High tackle** (new offence, both formats) | A tackle around the chest from in front or behind is now and then high | Arms round the neck, or a legal tackle round the chest | Penalty against the tackler. Or no offence: scrum to the side that had the ball |
| **Grounding** | A carrier is brought down over the line | How the ball goes down | Try, or held up as the rules have it |
| **Holding on** (Fifteens) | Some of the penalties for it | The player on the ground with somebody's hands on the ball | Penalty. Or no offence: scrum to the side that had the ball |

How a review goes:

1. Whistle. The referee draws the box. "TMO review" and what is looked at.
2. The replay: the whole of it at half speed, run back, then closer and slower from another side, and the frame that matters stands still. A frame around the picture says that it is a replay, from which angle, how slow, and where in the replay one is.
3. The decision in words, with the referee's signal. Then play goes on with what follows from it.

- About 14 s. **Skip** goes straight to the decision at any time.
- The clock of the match stands still. If time is up, a penalty is still taken, as before, and a review that would end with "no offence" does not begin.
- If the side that was fouled scores before the whistle, nothing is reviewed.
- At least 75 s lie between two reviews, and more in a long match. A match of the usual length has one about every second time in Sevens, and one to three in Fifteens.
- If there is no footage, because the graphics were lost a moment ago, the match is shown as it stands and the decision comes all the same.
- Cards are not part of this. A sent-off player would change formations everywhere.

## Limits

At most 120 draw calls and 600,000 triangles in every view, also from the drone. The replay's footage is one block of memory of at most 20 MB, taken when the match is set up, and nothing is allocated while it runs. No match result may depend on the picture.
