// What the two commentators say. en = the lead, an Englishman, who calls the play; sa = the expert beside him, a South African.
// {p} a player's surname, {t} a team, {n} points: spoken from their own recordings, so they stand at the start or the end of a sentence.
// Recorded by tools/build_voice.py. After a change here run that again: a line without a recording is never said.
export const LINES = {
  en: {
    day: ['Good afternoon, everyone, and a very warm welcome to the rugby.', 'Good afternoon. The stadium is full, the sun is out, and we have a cracking match for you.'],
    night: ['Good evening, everybody, and welcome to a big night of rugby.', 'Good evening. The floodlights are on, and the stadium is full. This should be a cracking match.'],
    crown: ['It is the Northern Crown, and there is a lot of pride at stake.'], oceans: ['It is the Four Oceans Trophy, and nobody gives an inch in this one.'],
    equator: ['It is the Equator Cup. North against south.'], planet: ['It is Planet Fifteen, and the whole world is watching.'],
    opener: ['It is the opening round, and everybody wants a good start.'], knockout: ['It is a knockout match. Lose today, and you go home.'], final: ['And it is the final. Eighty minutes, and a trophy at the end of it.'],
    lineup: ['Here come the teams. First, {t}.'], captain: ['And they are led out by their captain, {p}.'],
    kickoff: ['And we are under way!', 'The kick goes up, and we are off!', 'Here we go, then. The match has started.'], second: ['The second half is under way.', 'Off we go again for the second half.'],
    restart: ['Back to halfway, and we go again.', 'High kick for the restart.'], extra: ['Extra time. The next points will win it.'], dropout: ['It will be a drop-out from the twenty-two.'],
    name: ['{p}.'], carry: ['{p} takes it on.', '{p} carries it up.', '{p} looks for the gap.', '{p}, into contact.'], wide: ['They spread it wide.', 'And they move it out to the backs.'],
    gather: ['{p} takes it cleanly.', 'Safely gathered by {p}.'], loose: ['It is loose! Who wants it?'],
    break: ['{p} goes through the gap!', 'He is through! What a break!', 'He has got space ahead of him!', 'He is away! Look at him go!'], line: ['He can see the line! Can they catch him?', 'Nobody is going to catch him from here!'],
    tackle: ['Good tackle.', 'And he is brought down.', 'He is stopped there.', 'Tackled by {p}.', 'Well tackled.'], hit: ['Oh, what a hit!', 'Big tackle from {p}!'],
    beaten: ['He has beaten the first man!', 'Lovely footwork!', '{p} shakes off the tackle!'], offload: ['What a clever offload!', 'He gets the pass away in the tackle!', 'Out of the tackle it comes!'],
    phases: ['Phase after phase here.', 'They are building patiently.', 'Quick ball again.', 'They keep hold of it.'], zone: ['They are inside the twenty-two now.', 'This is a real chance.'], close: ['They are only metres away!', 'They are knocking on the door!'],
    turnover: ['Turned over!', 'It has been stolen at the breakdown!', 'Big turnover for {t}!'], intercept: ['Intercepted! {p} picks it off!', 'It is an interception!'],
    kick: ['{p} kicks.', 'He sends it long.', 'Up it goes, high into the air.', '{p} puts boot to ball.'], fifty: ['It is a fifty twenty-two! What a kick that is!'], full: ['That is straight out on the full.'], charged: ['Charged down!'],
    touch: ['That is into touch.', 'And the ball is out of play.'], lineout: ['Line-out to {t}.', 'The throw goes to {t}.'], steal: ['They have stolen the line-out!'], won: ['Good clean ball from the top.'],
    scrum: ['It will be a scrum to {t}.', 'Scrum down.'], knock: ['He has knocked it on.', 'It has gone forward. Knock-on.'], penalty: ['Penalty to {t}.', 'Up goes the arm of the referee. Penalty to {t}.'],
    posts: ['{p} will go for the posts.'], extras: ['{p} to add the extras.'], good: ['It is good!', 'Straight through the middle.', 'Over it goes.'], miss: ['He has missed it!', 'It drifts wide.', 'No. He has pulled it.'],
    try: ['He is over! It is a try! What a score that is!', 'Try! That is a brilliant try!', 'He is in! He scores! It is a try!', 'Over the line he goes! Try!'], scorer: ['The try goes to {p}!', '{p} gets the score!'], corner: ['Right in the corner!'], under: ['Right under the posts!'],
    tryfor: ['Try for {t}!'], score: ['{t}, {n}. {t}, {n}.'], late: ['We are into the last ten minutes.'], last: ['The clock is in the red. This is the last play.'],
    half: ['And that is half-time.', 'The whistle goes, and that is the end of the first half.'], fulltime: ['And there is the final whistle!', 'That is it! It is all over!'], win: ['Victory for {t}!', 'The day belongs to {t}!'], draw: ['And it finishes all square.'], trophy: ['And the trophy goes to {t}!'],
  },
  sa: {
    hello: ['Howzit, everybody. I have been looking forward to this one all week, hey.', 'Ja, lekker to be here. You can feel the buzz in the stadium already.', 'Howzit. These two do not like each other much. This is going to be a proper scrap.'],
    lineup: ['Thanks, my friend. And now for {t}.', 'Ja, and here come the opposition. This is {t}.'], captain: ['They will want a big one from the captain, {p}.'], watch: ['And keep your eye on {p}. He can light this place up.', 'The danger man is {p}. Do not give him any space.'],
    try: ['Ag, that is beautiful rugby. Just beautiful.', 'That is lekker, hey! Straight out of the top drawer.', 'You cannot coach that. That is pure instinct.', 'The defence just went to sleep there.', 'Yoh, that guy has got serious gas.', 'That started up front. The big boys did all the hard work.'],
    hit: ['Eish! He is going to feel that one in the morning.', 'Yoh! That one rattled the ribs.', 'That is how you make a tackle. Low, hard, and wrap the arms.'],
    turnover: ['That is what you want at the breakdown. Strong, low and quick.', 'You have got to look after the ball better than that, hey.', 'Ja, he was on his own there. Where was the support?'],
    miss: ['Ag, shame. He will be disappointed with that one.', 'You have got to make those at this level.'], good: ['Never in doubt. He struck that beautifully.', 'Ja, lovely technique. Head down, follow through.'],
    knock: ['Ag no, man. You have got to hold on to those.', 'That is just bad hands, hey.'], penalty: ['The ref had no choice there, hey.', 'That is just ill discipline.'],
    scrum: ['This is where the big boys earn their money.', 'I love a good scrum. This is where matches are won.'], lineout: ['Watch the jumpers here.', 'Get up early, and you can steal this one.'], steal: ['He read that one like a book.', 'Great work in the air, hey.'],
    break: ['Go, boet, go!', 'Look at that. He just glided through.'], offload: ['Soft hands, hey. Lovely.', 'That is a special piece of skill.'], intercept: ['He read that one all the way.', 'He was just waiting for that pass.'], fifty: ['What a boot. That is a massive play.'],
    close: ['They are camped on the line. Something has to give.', 'Be patient here, boys. Just keep the ball.'], idle: ['The forwards are blowing now. You can see it.', 'It is all about patience now. Keep the ball, work the phases.', 'They need to get the ball to the backs, hey.', 'The defence is holding up well, hey.', 'It is a proper arm wrestle, this.'],
    tight: ['It has been so tight, hey. One mistake could settle it.', 'There is nothing between these two.'], ahead: ['One side is running away with this, hey.', 'It is going to take something special to come back from here.'],
    end: ['What a game of rugby. They gave it everything.', 'Too good on the day. It is as simple as that.'], champions: ['What a moment. They will be singing all night, hey.'],
  },
};
/** how loud: 0 talking, 1 lively, 2 at the top of his voice */
export const HEAT = { en: { kickoff: 1, break: 2, line: 2, hit: 2, beaten: 1, offload: 1, close: 1, turnover: 2, intercept: 2, fifty: 2, charged: 2, steal: 1, try: 2, scorer: 2, corner: 2, under: 2, tryfor: 2, good: 1, miss: 1, fulltime: 1, win: 1, trophy: 2, loose: 1, last: 1, final: 1 }, sa: { try: 1, hit: 1, break: 1, fifty: 1, champions: 1 } };
export const MAX_POINTS = 70;
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy'], ONES = ['nil', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
export const words = n => n < 20 ? ONES[n] : TENS[n / 10 | 0] + (n % 10 ? '-' + ONES[n % 10] : '');
/** a line cut at its slots: 'Tackled by {p}.' -> ['Tackled by', '{p}'] */
export const pieces = line => line.split(/(\{[a-z]\})/).map(s => s.replace(/^[.,!?\s]+|\s+$/g, '')).filter(s => /[a-z]/i.test(s));
