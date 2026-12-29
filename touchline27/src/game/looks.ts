/** What everybody looks like: skin, face, hair, headgear and tape. Players look the same in every match. */
import { createRng, type Rng } from '../core/rng';
import { BOOTS, STRAP, type PlayerLook } from '../render/players';
import { opponentOf, rosterOf, squadOf, usualLineup } from '../sim/squads';
import { LAWS, type Format } from '../config/laws';
import { ASIAN, country, STEPPE, TROPIC, type Faces, type Nation } from '../config/nations';
import type { Tone } from '../config/tones';
import type { MatchSetup, SquadPlayer } from '../sim/types';

/** The eight faces, each with the skin tones that go with it. */
const FACES: readonly (readonly Tone[])[] = [[0, 1, 2], [0, 1, 2], [0, 1, 2], [5], [5, 4], [5, 4], [2, 3], [4, 3]];
/** The faces that go with each skin tone. */
const HEADS: readonly (readonly number[])[] = [[0, 1, 2], [0, 1, 2], [6, 0, 1, 2], [6, 5, 4], [4, 5], [3, 4, 5]];
/** The same in the countries of East Asia and around it, except for the darkest and the lightest. */
const EASTERN: readonly number[] = [7, 6, 5];
/** How often each of the ten hairstyles is worn. The first four are short, the fifth and the eighth grow from tight curls, and four are for straight hair. */
const STYLES = [5, 5, 4, 6, 4, 4, 1, 3, 1.5, 1.8], CURLS = [4, 7], STRAIGHT = [1, 2, 8, 9];
const DARK = [0x100d0a, 0x14100c, 0x1a120c], FAIR = [0x1a120c, 0x3b2616, 0x5a3d22, 0x6b4a2a, 0x8a6a3c, 0x6e3a1c];

type Face = Omit<PlayerLook, 'build' | 'team' | 'number'>;
/** What one tells a player by from the stands. */
const plainly = (f: Face) => [f.head, f.skin, f.beard, f.cap ? 'cap' : f.bald ? 'bald' : `${f.hair} ${f.hairColor}`].join();

function face(rng: Rng, head: number, skin: Tone, forward: boolean, fair: boolean): Face {
  const weights = STYLES.map((w, s) => ((skin > 2 && CURLS.includes(s)) || (skin < 2 && STRAIGHT.includes(s)) ? 0 : w)), cap = rng.next() < (forward ? 0.22 : 0.06);
  let at = rng.next() * weights.reduce((a, b) => a + b), hair = 0; while (hair < weights.length - 1 && (at -= weights[hair]) > 0) hair++;
  const beard = rng.next(), strap = (Object.values(STRAP) as number[]).reduce((bits, bit) => bits | (rng.next() < (bit === STRAP.thigh ? (forward ? 0.4 : 0.05) : bit === STRAP.wrist ? 0.35 : 0.14) ? bit : 0), 0), socks = rng.next();
  return {
    head, skin, hair, cap, strap, bald: !cap && rng.next() < 0.1, hairColor: rng.pick(skin === 5 && fair ? FAIR : DARK), beard: beard < 0.34 ? 0 : beard < 0.68 ? 1 : beard < 0.82 ? 2 : 3,
    boots: rng.int(0, BOOTS.length - 1), socks: socks < 0.6 ? 0 : socks < 0.88 ? 1 : 2,
  };
}

const anybody = (rng: Rng, head: number, forward: boolean): Face => face(rng, head, rng.pick(FACES[head]), forward, true);

/** Skin tones of named players by the code of their country and the name on their plate. The build fills this in from `tones.local.json`. Whoever is not in it has one that fits their country. */
export type Tones = Readonly<Record<string, Readonly<Record<string, Tone>> | undefined>>;
declare const __TONES__: Tones | null;
const KNOWN: Tones = (typeof __TONES__ === 'undefined' ? null : __TONES__) ?? {};
/** Where fewer than this many of a hundred are light, fair hair is rare enough to leave out. */
const FAIR_FROM = 30;
/** Any number will do, as long as it stays: everybody would look different with another. */
const PEOPLE = 27;

/** Skin tones for a team, as their country has them. Everybody comes from a stretch of their own, so that a small team is not all of one kind by chance. */
function tonesFor(rng: Rng, faces: Faces, count: number): Tone[] {
  const tones = Array.from({ length: count }, (_, i) => { let at = (i + rng.next()) / count * 100, t = 0; while (t < 5 && (at -= faces[t]) >= 0) t++; return t as Tone; });
  for (let i = count - 1; i > 0; i--) { const j = rng.int(0, i); [tones[i], tones[j]] = [tones[j], tones[i]]; }
  return tones;
}
/** What the people of a country look like, by the numbers on their backs. It depends on nothing else, so that they look the same in every match. `taken` are those whom they must not be mistaken for: whoever would be gets other hair or another beard. */
function peopleOf(nation: Nation, known: Tones): (shirt: number, taken: Set<string>) => Face {
  const { faces } = country(nation), rng = createRng(PEOPLE).fork(nation), roster = rosterOf(nation, 'fifteens').sort((a, b) => a.shirt - b.shirt), drawn = tonesFor(rng.fork('tones'), faces, roster.length), eastern = faces === ASIAN || faces === TROPIC || faces === STEPPE;
  // Of the heads that go with a tone, those that nobody in the team has come first.
  const order = rng.fork('heads'), heads = Array.from({ length: FACES.length }, (_, head) => ({ head, by: order.next() })).sort((a, b) => a.by - b.by).map(h => h.head);
  const people = new Map(roster.map((p, i) => {
    const tone = known[nation]?.[p.name] ?? drawn[i], fit = eastern && tone > 1 && tone < 5 ? EASTERN : HEADS[tone], at = heads.findIndex(h => fit.includes(h)), head = heads[at]; heads.push(...heads.splice(at, 1));
    return [p.shirt, { tone, head, forward: p.build < 3 || p.shirt === 8 }];
  }));
  return (shirt, taken) => {
    const { tone, head, forward } = people.get(shirt)!, own = rng.fork(`shirt ${shirt}`), draw = (): Face => face(own, head, tone, forward, faces[5] >= FAIR_FROM); let f = draw(); while (taken.has(plainly(f))) f = draw();
    taken.add(plainly(f)); return f;
  };
}

type Teams = Pick<MatchSetup, 'seed' | 'nation' | 'against' | 'format' | 'lineup'>;
/** Everybody who may play, by the numbers on their backs, the user's side first. */
function wornBy(setup: Teams, known: Tones): Map<number, Face>[] {
  // The two sides are drawn in the same order every time, so that a player does not depend on which side the user picked.
  const { format } = setup, sides = [setup.nation, opponentOf(setup)], drawn = [...sides].sort().reverse(), taken = new Set<string>(), people = drawn.map(n => peopleOf(n, known)), worn = drawn.map(() => new Map<number, Face>()), places = usualLineup(format).length;
  // Those who usually run on come first, so that nobody looks any different because of who is on the bench.
  for (const [from, to] of [[0, places], [places, Infinity]]) drawn.forEach((n, t) => { for (const { shirt } of rosterOf(n, format).slice(from, to)) worn[t].set(shirt, people[t](shirt, taken)); });
  return sides.map(n => worn[drawn.indexOf(n)]);
}

/** What everybody in a match looks like, the user's side first, and how that changes when somebody comes on. */
export interface Wardrobe { readonly looks: PlayerLook[]; change(player: number, on: SquadPlayer): void }
export function createWardrobe(setup: Teams, known = KNOWN): Wardrobe {
  const worn = wornBy(setup, known), dress = (team: 0 | 1, { build, shirt }: SquadPlayer): PlayerLook => ({ build, team, number: shirt, ...worn[team].get(shirt)! });
  const looks = [squadOf(setup.nation, setup.format, undefined, setup.lineup), squadOf(opponentOf(setup), setup.format)].flatMap((squad, team) => squad.map(p => dress(team as 0 | 1, p)));
  return { looks, change(player, on) { looks[player] = dress(player < looks.length / 2 ? 0 : 1, on); } };
}
export const looksOf = (setup: Teams, known = KNOWN): PlayerLook[] => createWardrobe(setup, known).looks;

/** How many bodies a match has room for: both sides and the referee. */
export const bodiesIn = (format: Format = 'sevens'): number => LAWS[format].perSide * 2 + 1;

/** The referee: nobody in the match looks like them. */
export function refereeLook(setup: Teams): PlayerLook {
  const taken = new Set(wornBy(setup, KNOWN).flatMap(side => [...side.values()].map(plainly))), rng = createRng(setup.seed).fork('referee'), draw = (): Face => ({ ...anybody(rng, rng.int(0, FACES.length - 1), false), cap: false, strap: 0, socks: 0, boots: 1 });
  let f = draw(); while (taken.has(plainly(f))) f = draw();
  return { build: 4, team: 2, number: 0, ...f };
}

/** Any number of players in two teams, for scenes without a match. */
export function looksFor(rng: Rng, players: readonly { build: number; team: 0 | 1; number: number }[]): PlayerLook[] {
  const taken = new Set<string>(), next = [rng.int(0, 7), rng.int(0, 7)];
  return players.map(p => { const head = next[p.team]++ % FACES.length, draw = (): Face => anybody(rng, head, p.build < 3); let f = draw(); while (taken.has(plainly(f))) f = draw(); taken.add(plainly(f)); return { ...p, ...f }; });
}
