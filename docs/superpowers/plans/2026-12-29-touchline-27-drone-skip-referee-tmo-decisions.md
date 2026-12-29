# Version 0.5.0: decisions taken while building the drone view, skip pass, referee and TMO

Each line says what was decided, why, and what it costs if it was wrong.

## The design

- It was not put to the owner for approval, because they had asked for exactly these four things and prefer not to be asked. Cost: a change after they have seen it.

## Task 2: Drone view

- The drone rises from 28 to 39 m for long kicks. Near one's own goal line it shows less than 35 m of length, because the stand is in its way. Cost: a slightly smaller picture there.
- A loose or flying ball has one more ring under it. From up there it is a speck.

## Task 4: The referee

- The arm points to the side that gets the ball, as in the real law, and goes up once everybody is in place rather than at the whistle, when the picture is about to cut. Cost: a moment's delay.
- They stay 4 to 14 m from the ball for at least 85% of open play instead of always. On a breakaway they are outrun, as in life.

## Task 5: What is reviewed

- At least 75 s lie between two reviews, or 8% of a long match. Otherwise an 80-minute match would have had thirty. Cost: one number in `src/config/tmo.ts`.
- A tackle into touch is reviewed before the lineout. A review that would end in "no offence" never begins once time is up.
- Only tackles on a carrier at 1.5 m/s or more are looked at. Around a ruck nobody could see them. Cost: no reviews of slow tackles.

## Task 6: What a high tackle looks like

- One arm goes round the neck and the other holds on as in every other tackle. With both, they cut through each other on some builds.
- At a sprint the arm may cut 11 cm into the carrier's own for two or three pictures on its way up. Cost: a flicker in slow motion.

## Task 7: Replays

- What was drawn is kept, thirty times a second, instead of playing the rules again. Falls never come out twice the same.
- The angles are looked for in one picture, 10 to 18 ms on a computer, at a cut. Cost: one dropped picture on the phone.
- A try that is given is celebrated 1.3 s longer than another. The points are the same.
- The ball of a try under review is put on the turf as the carrier lands. Before that the picture stopped at a ball in the air.
- The referee's arm goes up at the decision and not once more at the penalty that follows.

## Task 8: The TMO on the display

- Question, pictures and decision share one strip at the foot, and nothing is called out above it, so that the referee's arms stay in sight.
- The stick and the name plate are away meanwhile. There is nothing to steer.
- Changing the view during a review counts from the moment play goes on.
- Long names in the question may end in dots on the smallest phones, below 740 px in width.

## Task 9: Balance

- With high tackles there were 8 more penalties in 80 minutes of Fifteens, and with them more lineouts than the limit allows. Holding on is now called for 38% of the balls lost that way instead of 45%, and there are as many lineouts as before. Cost: a few more balls lost without a penalty.

## After the final review

Fixed, each with a check that failed first:

- Changing the view while the camera was on the referee, a kick at goal or the end of a half made the picture jump by up to 5.6 m.
- After a tackle that was fine, a knock-on in the same moment was forgotten, and the side that had knocked on got the scrum.
- On a computer, Space flipped the view after a click on the drone button.
- "Penalty, High tackle" could be called out again after the decision when a picture held more than one step of the rules.
- Textures took 203 MB of the 200 allowed in clear weather, because the referee's kit is one more layer. The map of folds in the cloth now has half the size, which cannot be seen, and it is 199 MB.

Settled:

- Behind the pause menu a new view shows at once, as a preview.
- Skip waits for 0.7 s, so that a thumb that is still tapping does not skip every review.
- After "no offence" the scrum is for whoever has the ball at the whistle, even after a steal.

Left for later:

- If the side that made a high tackle steals the offload and scores within 0.9 s, the try stands. It did not happen once in 750 minutes.
- If the graphics are lost during a review, the referee stands on the centre spot until the decision.
