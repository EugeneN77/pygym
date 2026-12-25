# Credits

## Models, textures and fonts

| What | Source | Licence |
| --- | --- | --- |
| Base body, morph targets, skins, hair, eyes | MakeHuman / MPFB asset data | CC0 |
| Player movement (running, turning, stopping, standing) | Motion capture by the Open Motion Project, ACCAD, The Ohio State University (accad.osu.edu), converted to this game's skeleton, mirrored and re-timed | CC BY 3.0 |
| Grass | ambientCG, Grass001 | CC0 |
| Skies | Poly Haven, `kloofendal_48d_partly_cloudy_puresky` and `belfast_sunset_puresky` | CC0 |
| Commentators' voices | Synthetic, made with Chatterbox (Resemble AI, MIT) from speakers p232 (Southern England) and p347 (Johannesburg) of the CSTR VCTK Corpus 0.92, Centre for Speech Technology Research, University of Edinburgh (doi.org/10.7488/ds/2645), which volunteers recorded for building synthetic voices. Pitch and tone were changed afterwards | CC BY 4.0 |
| Lettering | Barlow Condensed | SIL Open Font License |
| Renderer | three.js | MIT |

Kits, crests, ball, boots, headgear, stadium, crowd and all other sounds are made for this game. The commentators are not, and do not imitate, real broadcasters. No team, union,
competition or sponsor logos are used, and the game is not affiliated with or endorsed by any of them.

## Line-ups

The 24 nations are those qualified for the 2027 World Cup: the 12 of the 2026 Nations Championship and the 12 of the 2026 Nations Cup. Starting XVs come from published team news:

| Team | Match | Source |
| --- | --- | --- |
| France, South Africa | Final, 29 Nov 2026 | florugby.com/articles/16472012 |
| England, New Zealand | 28 Nov 2026 | florugby.com/articles/16468940 |
| Ireland, Australia | 27 Nov 2026 | florugby.com/articles/16466540 |
| Scotland | v Argentina, 29 Nov 2026 | scottishrugby.org |
| Wales | v Australia, 21 Nov 2026 | wru.wales |
| Fiji, Italy | 27 Nov 2026 | allthingsrugby.com, fbcnews.com.fj |
| Japan | v England, 14 Nov 2026 | en.rugby-japan.jp |
| Argentina | v Wales, July 2026 | ultimaterugby.com (the November XV was not found) |
| Georgia, USA | 21 Nov 2026 | all.rugby, eagles.rugby |
| Hong Kong China, Tonga | 21 Nov 2026 | all.rugby, hkrugby.com |
| Samoa, Spain | 21 Nov 2026 | all.rugby |
| Zimbabwe, Chile | 21 Nov 2026 | all.rugby |
| Romania, Canada | 20 Nov 2026 | all.rugby |
| Portugal | v Samoa, 14 Nov 2026 | all.rugby |
| Uruguay | v Zimbabwe, 14 Nov 2026 | all.rugby |

The captains of Tonga, Canada, Romania and Uruguay in those matches were not found; the ones in the game are a guess.

## Abilities

`src/data/abilities.js` gives every player a top speed and ratings for acceleration, power, hands, tackling, kicking
from hand and goal kicking. `PUBLISHED` in that file lists the figures taken from published articles:

| What | Players | Source |
| --- | --- | --- |
| Top speed | Rees-Zammit, R. Ioane, Bielle-Biarrey, Arendse | ruck.co.uk and rufcrules.co.uk lists of the fastest players, 2026; rugbypass.com |
| Top speed | Baird, Stockdale; averages for wings and full-backs | rugbypass.com |
| Goal kicking | Mo'unga, Feinberg-Mngomezulu, Costelow | rugbypass.com, 2026 Nations Championship top performers; dailymaverick.co.za; planetrugby.com |
| Goal kicking | Libbok, Prendergast, Fin Smith, Allan, Albornoz, Garbisi, Russell, Ramos, Gordon | irishtimes.com, planetrugby.com, rugbypass.com, therugbypaper.co.uk, Stats Perform, rugby.com.au |

Short runs of kicks (such as 10 out of 10) are pulled towards a player's longer record. **All other numbers are
estimates** from position, build and match reports, not measurements.

Player hair, beard, build, height and weight are hand-written approximations, not measured data. Faces are
generated from generic morphs, not scans or photographs.
