# Version 0.7.0: decisions taken while making the game fit for every Samsung

Each line says what was decided, why, and what it costs if it was wrong.

## The design

- It was not put to the owner for approval, because they had said what they want and prefer not to be asked. Cost: a change after they have seen it.
- The names are Low, Medium and High. Before, the light one was called Performance, and nobody could know that. Cost: none.

## What suits a phone

- The graphics chip decides, because it does the work, and the name of the phone is not known without asking Android for more. Cost: a phone with a slow processor beside a good chip starts too high, and then goes down by itself.
- Phones with 3 GB of memory or less start on Low, not those with 4 GB. The browser says 4 for a phone with 6 GB as well, so a Galaxy S20 FE would have started on Low. Cost: a phone with 4 GB and a fair chip starts on Medium.
- Whoever had Balanced or High in 0.6.0 gets Auto once, because that was mostly the game's choice and not theirs. Performance stays Low. Cost: one press for somebody who had picked High on purpose.
- When a phone is too slow, it gets 30 pictures a second at once, but lower graphics only after the match, because building another stadium takes a moment. Cost: a slow match to the end, once.

## Heat

- The limits for warm, hot and very hot are a first guess. Nobody has measured them on a phone. Cost: a phone that eases off too early or too late. The Long test reports what is needed to correct them.
- With 60 pictures chosen by hand, a hot phone keeps them until it is very hot. Cost: that phone gets warmer than on Auto.
- Players are not drawn with fewer bones on Low. It was measured: that saves 8% of the processor time, and looks worse.

## Pause

- Resume, pressed while another stadium is wanted, waits until it stands. Cost: a second or two in the pause instead of a frozen match.

## Phone test

- The Long test plays with the graphics and frames of the settings, no longer always on High. Each minute is held to the slowest pace that was asked for in it, and 30 passes with the slowest 1% at 25, because nobody can hold exactly 30 there. Cost: a kinder verdict.

## Screens

- Below 744 points of width the prompt stands under the score board, and on low screens the board of the start screen scrolls. On a closed Fold the weather could not be reached before.
- On high screens, such as an open Fold, the name of the player with the ball can lie under a button for a moment. Cost: nothing that anybody presses.

## What the final review found

A fresh reviewer read all of it and tried it with made-up phones. Nothing critical. Fixed, each with a test that failed first:

- A screen that stays at 90 Hz can only show 45 even pictures a second when 60 are asked for. The game took that for a slow phone, blurred the picture and lowered the graphics for good. It now measures the screen and expects no more than that allows. The app also asks for the rate nearest to 60 that the screen really has.
- After a slow match had lowered the level, the drone button built another stadium in the middle of play.
- A phone that was slow only because it was warm, or because it saved the battery, was marked as slow for good.
- High on a phone that Auto would give Medium ran at 60. On Auto it is now 30.
- A phone that gets hot at 60 and cools at 30 would have changed every other minute. After each time it now waits twice as long, up to eight minutes.
- Play again and Restart kept graphics that were too heavy.
- Small ones: a Resume that lost graphics had swallowed was made up for later; the screen never slept after a double crash; physics that failed while warming up would have stopped the game from loading; newer PowerVR chips; a missing headroom in the report.

Left as they are:

- Changing the graphics in the pause, in the middle of a tackle, lets everybody stand up. Score, clock and places are kept.
- Somebody with an S24 Ultra who had picked Performance gets Low at 30 now. 60 is one press away.
- The app asks for 60 Hz on the S24 Ultra as well, so the screen rests. A picture that comes late then waits 33 ms instead of 25.
- Menus run at 30 pictures a second on every phone.

## Blurry pictures

Players said that the pictures are blurry. Version 0.6.0 let a slow or warm phone go down to 60% of the width and height to keep 60 pictures a second, and Low had few pixels to begin with. Low showed half the fine detail of High.

- The lowest is now 70%. A phone that is still too slow gets 30 pictures a second instead.
- Low draws 0.9 million pixels instead of 0.65. At 30 pictures a second that is still less than a third of what 0.6.0 asked of the same phones.
- A picture that is stretched to fill the screen is sharpened, in the pass that sets the colours anyway. One that fits the screen is left exactly as it was.

On a screen of 2340 x 1080 Low now shows 78% of the detail of High, and Medium all of it. `phones.cjs sharp` holds that.
