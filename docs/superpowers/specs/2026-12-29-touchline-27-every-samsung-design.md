# Touchline Rugby 27, version 0.7.0: every Samsung, and cooler

**Asked for, 29 December 2026:** "can you change the app in a way to be playable on any Samsung? So not only this, the Ultra, but also on another phone. So maybe there should be an option there where you can switch between um, high quality and then lower quality. Because other people play the game and they say that the phones are heating up."

This is the first report from real phones. It goes into section 8 of the main design.

## What is wrong today

Found by reading the code and measuring version 0.6.0 in Chromium.

| # | Finding | What it does to a phone |
| --- | --- | --- |
| 1 | The game draws every refresh of a 90 Hz screen. Its limit of 60 pictures a second works for 120 Hz only | Galaxy A phones with 90 Hz screens draw half as much again as an S24 Ultra |
| 2 | Nothing reacts to heat. Sharpness drops only when a phone is too slow | A phone that just keeps up runs flat out until Android slows it down |
| 3 | Menus are drawn as often as the match, a paused match ten times a second, and the screen never sleeps | It stays warm between matches |
| 4 | Every phone that is not known to be fast starts on Balanced | An entry phone does more than twice the work it should |
| 5 | The Adreno 810, a mid-range chip, counts as one of the fastest | It starts on High |
| 6 | The first tackle after a start stalls for 130 ms on a fast computer, because the physics is compiled then | On an entry phone, close to a second |
| 7 | There is a choice of graphics, under Settings, called Performance, Balanced and High | Nobody who is not a developer knows which of these is the light one |

## Goals

- Any Samsung with Android 8 and a current WebView can play: phones, folding phones and tablets.
- It starts with what suits the phone, and never needs a setting to be playable.
- One choice between high and lower quality, in Settings **and** in the pause.
- The game eases off **before** a phone gets hot.

**Not goals:** a new look for the lower levels, another engine, Android permissions, network.

**It would be a failure if** the S24 Ultra looked or ran worse than today while it is cool.

## Approaches

| | What | For | Against |
| --- | --- | --- | --- |
| A | Lighter defaults only | Small | Good phones look worse, and nothing stops the heat |
| **B** | **Level by phone, a choice, and a guard that watches the temperature** | Each phone gets what it can carry, and heat is dealt with whatever its cause | Some code in the Android part |
| C | A second, light version of the app | Lightest | Two apps to look after |

**B.** Heat comes from work per second, so the strongest means is fewer pictures a second: 30 instead of 60 halves everything.

## 1. The choice

**Graphics:** Auto, Low, Medium, High. Low, Medium and High are what Performance, Balanced and High were. Auto is the default.

**Frames a second:** Auto, 30, 60. Never more than 60 on any screen.

| | Auto gives |
| --- | --- |
| Low | 30 |
| Medium | 60 on former top phones, 30 on others |
| High | 60 on phones that suit it, 30 on others |

- Both are in Settings. Graphics is in the pause as well, and changes the stadium there: the match, its score, the mud and the replay stay.
- A line under them says what Auto chose: "Auto is Medium at 30 on this phone. Low and 30 keep it coolest."
- Whoever has chosen Performance keeps Low. Everybody else starts with Auto, because Balanced and High were set without being asked for. This happens once.

## 2. What suits a phone

| Suits | Graphics chips | Galaxy phones, for example |
| --- | --- | --- |
| High, 60 | Adreno 740, 750 and 820 or more; Xclipse 940 or more; Immortalis | S23, S24, S25, Z Fold5, Tab S9 |
| Medium, 60 | Adreno 640 to 690 except 642 to 644, 725 to 735; Xclipse 9xx below 940; Mali-G76 to G78, G710 to G720 | S10, S20, S21, S22, Note 20 |
| Medium, 30 | Adreno 642 to 644, 700 to 724, 800 to 819; Xclipse 5xx; Mali-G68, G610, G615; anything unknown | A33 to A36, A52s, A53 to A56, A73 |
| Low, 30 | Adreno below 640; Mali-T, G31 to G57, G71, G72; PowerVR; any phone with 3 GB of memory or less | A0x, A1x, A2x, A50 to A52, S8, S9 |

A phone that turns out slower than its chip suggests goes down by itself: when the picture is at its least sharp for eight seconds of play and still too slow, first to 30 pictures a second, at once, and if it was there already, to the next lower level when the player is back at the start or tournament screen. The phone remembers it. Choosing Auto again forgets it. Explicit choices are not touched. This does not count while a phone is hot, because every phone is slow then.

## 3. The guard against heat

Every ten seconds the game asks Android for three things, none of which needs a permission: the thermal status (Android 10), the thermal headroom (Android 11) and the temperature of the battery (all). The worst of them counts.

| | Status | Headroom | Battery | Pictures a second | Sharpness, at most |
| --- | --- | --- | --- | --- | --- |
| Cool | 0 | under 0.80 | under 38 °C | as chosen | 100% |
| Warm | 1 | 0.80 | 38 °C | as chosen | 80% |
| Hot | 2 | 0.92 | 41 °C | 30, unless 60 was chosen | 80% |
| Very hot | 3 or more | 1.00 | 44 °C | 30 | 60% |

- Up at once. Down one step at a time, after a minute in which everything was clearly below the line: 1.5 °C, 0.08 of headroom.
- With Android's battery saver on, Auto gives 30.
- While it holds back, Settings and the pause say "The phone is warm, so the game draws less for now."

These numbers are a first guess. Reports from the phone test will correct them.

## 4. Doing less where nobody looks

- Menus: 30 pictures a second. A paused match: two, and at once after a change.
- The screen stays on only during a match and a phone test. Elsewhere it sleeps as the phone is set to.
- The app asks for 60 Hz, so that the screen itself rests.
- The physics is compiled behind the loading screen.

## 5. The phone test

- The long test plays at the level and the pace that suit the phone, with the guard on, so that it shows what a match does.
- The report says how warm it became: battery at the start and at the end, and the highest status.

## 6. Every screen

The start, the team sheet, the match, the pause and the settings are checked at 740 × 360 (Galaxy A0x), 882 × 344 (Fold, closed), 829 × 690 (Fold, open) and 1280 × 800 (tablets), besides 915 × 412 and 640 × 296.

## Limits

Those of the main design. New ones, measured in Chromium: no single step of the physics over 30 ms in the first minute of a match; Low at 30 no more than a third of the pictures that 0.6.0 draws on a 90 Hz screen.

**What a computer cannot tell:** how warm a phone becomes. Only reports from phones can.
