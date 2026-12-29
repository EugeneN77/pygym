# Version 0.7.1: decisions taken while giving players their real skin tone

The owner saw that well-known players had the wrong colour. Each line says what was decided, why, and what it costs if it was wrong.

- **The cause:** skin was drawn from the seed of the match, so the same player changed colour from one match to the next, and nothing tied it to the name. There were two dark skins and two light ones with nothing in between.
- Six tones instead of four skins. The two new ones are painted skins multiplied by a colour in the shader. Cost: none in memory, a multiplication per pixel.
- What is written down is a tone to draw with, 0 to 5, not a race or an origin. It is in `tones.local.json`, which git ignores, as the names do. Cost: somebody who builds the game from the public repository gets made-up people.
- Tones of well-known players come from how they appear in public coverage. Where little is published, mostly in small rugby countries, the tone follows the country and the name, or is left to the mix of the country. Cost: some are wrong. One line in the file puts that right.
- Whoever is not in the file has a tone drawn from their country, and keeps it in every match and in both formats. Cost: matches between the same two countries no longer look different from each other.
- Someone who would be mistaken for another player in the match gets other hair or another beard, never another tone. Cost: among the twenty best teams one in seventy has other hair or another beard than in another match.
- Faces and hair stay made up. Tight curls are for the three darkest tones, straight hair is not for the two darkest, and the face shape of East Asia is only for countries there and around it. Cost: a player of such descent elsewhere has another face shape.
- The build stops when the file has a tone that does not exist or a name that nobody has. Cost: after a new team sheet the file has to follow.
