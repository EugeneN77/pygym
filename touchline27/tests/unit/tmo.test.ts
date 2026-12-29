import { describe, expect, test } from 'vitest';
import type { SimEvent } from '../../src/sim/types';
import { playbackOf, SHOTS, lengthOf } from '../../src/config/tmo';
import { plateOf } from '../../src/ui/hud';
import { captionOf, shareOfKey, wordsFor } from '../../src/ui/tmo';
import { tapFor } from '../../src/haptics';
import { callIn, tmoShows } from './helpers/hudTmo';
import { clinging, inDoubt, suspect } from './sim/driveTmo';
import { match, play, runOver } from './sim/drive';
import { scoreTry } from '../../src/sim/scoring';
import { IDLE } from '../../src/sim/match';
import type { Match } from '../../src/sim/types';

const reviewed = (m: Match): Match => { while (!m.state.review) m.step(IDLE); return m; };
const triedBy = (team: 0 | 1): Match => { const m = match({ team, carrier: [0, team ? 50.5 : -50.5] }), { state } = m; scoreTry(state, state.players[state.ball.holder]); play(m, 0.1); return m; };
const named = (m: Match, id: number): string => { const n = m.squads[0].length; return plateOf(m.squads[id < n ? 0 : 1][id % n]); };

describe.each([
  ['a high tackle', () => suspect({ high: true }), true, 'High tackle?', 'Penalty', 'High tackle by $player'], ['a tackle that was fine', () => suspect({ high: false }), false, 'High tackle?', 'No offence', 'The arms were below the shoulders'],
  ['a try', () => inDoubt({ upheld: true }), true, 'Is it a try?', 'Try', '$player got it down'], ['one that was held up', () => inDoubt({ upheld: false }), false, 'Is it a try?', 'Held up', 'The ball never touched the turf'],
  ['holding on', () => clinging({ upheld: true }), true, 'Holding on?', 'Penalty', '$player did not let go'], ['somebody who let go', () => clinging({ upheld: false }), false, 'Holding on?', 'No offence', '$player let go in time'],
] as const)('%s', (_, make, upheld, asks, title, more) => {
  const m = reviewed(make()), review = { ...m.state.review! }, words = wordsFor(review, m);
  test('is asked about by name', () => { expect(words.asks).toBe(asks); expect(words.about).toBe(review.what === 'highTackle' ? `${named(m, review.player)} on ${named(m, review.other)}` : named(m, review.player)); });
  test('and decided in plain words, for the side that gets the ball', () => { expect(review.upheld).toBe(upheld); expect(words.title).toBe(title); expect(words.more).toBe(more.replace('$player', named(m, review.player))); });
});

test('the caption tells the angle and how fast it runs', () => {
  const at = (t: number) => captionOf(playbackOf('highTackle', t)), [first, second] = SHOTS.highTackle, end = (first.to - first.from) / first.speed;
  expect(at(0.5)).toEqual({ angle: 'Wide angle', speed: 'Half speed' }); expect(at(end + first.back / 2)).toEqual({ angle: 'Wide angle', speed: 'Back' });
  expect(at(end + first.back + 0.2)).toEqual({ angle: 'Close-up', speed: 'One-fifth speed' }); expect(at(lengthOf('highTackle') - second.stands / 2)).toEqual({ angle: 'Close-up', speed: 'Stopped' });
});
test('and at a try, that it goes along with them', () => {
  const at = (t: number) => captionOf(playbackOf('try', t), 'try'), [first] = SHOTS.try, end = (first.to - first.from) / first.speed;
  expect(at(0.5)).toEqual({ angle: 'Alongside', speed: 'Three-quarter speed' }); expect(at(end + first.back / 2)).toEqual({ angle: 'Alongside', speed: 'Back' }); expect(at(end + first.back + 0.5)).toEqual({ angle: 'Close-up', speed: 'One-third speed' });
});
test('the strip names the scorer and their side while a try is shown again, with the frame, and is gone with the conversion', () => {
  for (const make of [() => runOver(), () => triedBy(1)]) {
    const m = make(), { player, by } = m.state.scored!; m.state.placed = -99; expect(wordsFor({ what: 'try', player, other: by, upheld: true }, m)).toMatchObject({ asks: 'Try', about: named(m, player) }); const said = tmoShows(m); expect(said.map(s => [s.part, s.framed])).toEqual([['', false], ['replay', true], ['', false]]);
    expect(said[1].seconds).toBeWithin(lengthOf('try') - 0.4, lengthOf('try') + 0.1);
  }
});
test('Skip takes it away at once', () => { const m = runOver(); expect(tmoShows(m, true, { main: true }, 1)[1].seconds).toBeLessThan(1.3); });
test('a try that nobody filmed has no strip', () => expect(tmoShows(runOver(), false).map(s => s.part)).toEqual(['']));
test('the tick on the line is at the moment that matters', () => { for (const [what, [first]] of Object.entries(SHOTS)) expect(shareOfKey(what as keyof typeof SHOTS)).toBeCloseTo(-first.from / (first.to - first.from), 6); });

test('the strip shows the question, then the pictures, then the decision, and is gone when play goes on', () => {
  for (const make of [() => suspect(), () => suspect({ high: false }), () => inDoubt({ upheld: true }), () => inDoubt({ upheld: false })]) { const said = tmoShows(make()); if (!said[0].part) said.shift(); expect(said.map(s => s.part)).toEqual(['call', 'replay', 'verdict', '']); expect(said[2].seconds).toBeWithin(2.4, 2.9); expect(said[1].framed).toBe(true); expect(said[0].framed || said[2].framed).toBe(false); }
});
test('without pictures it stays with the question, and with no frame', () => expect(tmoShows(suspect(), false).map(s => [s.part, s.framed])).toEqual([['', false], ['call', false], ['verdict', false], ['', false]]));
test.each([1, 2, 3, 4])('nothing is called out twice, with a picture for every %i steps', steps => { for (const make of [() => suspect(), () => suspect({ high: false }), () => inDoubt({ upheld: true }), () => inDoubt({ upheld: false })]) { const m = make(), calls = callIn(m, 25, steps); expect(calls.filter(c => /^(Try|Held up|Turnover)|High tackle/.test(c)), calls.join(', ')).toEqual([]); } });
test('the thumb feels the decision', () => expect(tapFor({ type: 'verdict', what: 'highTackle', upheld: true, team: 0, player: 9 } as SimEvent, 3)).toBe('kick'));
