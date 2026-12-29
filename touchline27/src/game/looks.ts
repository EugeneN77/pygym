/** What everybody looks like: faces, hair, headgear and tape, made up anew for every match. */
import { createRng, type Rng } from '../core/rng';
import { BOOTS, STRAP, type PlayerLook } from '../render/players';
import { opponentOf, rosterOf, squadOf, usualLineup } from '../sim/squads';
import { LAWS, type Format } from '../config/laws';
import { country, MIXED, type Faces } from '../config/nations';
import type { MatchSetup, SquadPlayer } from '../sim/types';

/** The eight faces, each with the skins that go with it. */
const FACES: readonly (readonly PlayerLook['skin'][])[] = [[0, 1], [0, 1], [0, 1], [2], [2], [2, 3], [3, 1], [3]];
/** How often each of the ten hairstyles is worn. The first four are short, the fifth and the eighth grow from tight curls. */
const STYLES = [5, 5, 4, 6, 4, 4, 1, 3, 1.5, 1.8], CURLS = [4, 7];
const DARK = [0x100d0a, 0x14100c, 0x1a120c], FAIR = [0x1a120c, 0x3b2616, 0x5a3d22, 0x6b4a2a, 0x8a6a3c, 0x6e3a1c];

type Face = Omit<PlayerLook, 'build' | 'team' | 'number'>;
/** What one tells a player by from the stands. */
const plainly = (f: Face) => [f.head, f.skin, f.beard, f.cap ? 'cap' : f.bald ? 'bald' : `${f.hair} ${f.hairColor}`].join();

function face(rng: Rng, head: number, forward: boolean, own: { skin: PlayerLook['skin']; dark: boolean } | null): Face {
  const skin = own ? own.skin : rng.pick(FACES[head]), weights = STYLES.map((w, s) => (CURLS.includes(s) && skin > 1 ? 0 : w)), cap = rng.next() < (forward ? 0.22 : 0.06);
  let at = rng.next() * weights.reduce((a, b) => a + b), hair = 0; while (hair < weights.length - 1 && (at -= weights[hair]) > 0) hair++;
  const beard = rng.next(), strap = (Object.values(STRAP) as number[]).reduce((bits, bit) => bits | (rng.next() < (bit === STRAP.thigh ? (forward ? 0.4 : 0.05) : bit === STRAP.wrist ? 0.35 : 0.14) ? bit : 0), 0), socks = rng.next();
  return {
    head, skin, hair, cap, strap, bald: !cap && rng.next() < 0.1, hairColor: rng.pick(skin === 2 && !own?.dark ? FAIR : DARK), beard: beard < 0.34 ? 0 : beard < 0.68 ? 1 : beard < 0.82 ? 2 : 3,
    boots: rng.int(0, BOOTS.length - 1), socks: socks < 0.6 ? 0 : socks < 0.88 ? 1 : 2,
  };
}

/** Where fewer than this many of a hundred are light, fair hair is rare enough to leave out. */
const FAIR_FROM = 30;
/** Skins for a team, as their country has them. Everybody comes from a stretch of their own, so that a small team is not all of one kind by chance. */
function skinsFor(rng: Rng, faces: Faces, count: number): PlayerLook['skin'][] {
  const skins = Array.from({ length: count }, (_, i) => { let at = (i + rng.next()) / count * 100, s = 0; while (s < 3 && (at -= faces[s]) >= 0) s++; return s as PlayerLook['skin']; });
  for (let i = count - 1; i > 0; i--) { const j = rng.int(0, i); [skins[i], skins[j]] = [skins[j], skins[i]]; }
  return skins;
}

/** Two teams, one after the other, in which no two players look alike. `forward` tells who goes into scrums, and `faces` which skins a country has. Nobody looks like those in `taken` either. */
export function facesFor(rng: Rng, teams: readonly (readonly boolean[])[], faces: readonly Faces[] = [], taken = new Set<string>()): Face[][] {
  return teams.map((team, t) => {
    const own = faces[t] && faces[t] !== MIXED ? faces[t] : null, skins = own && skinsFor(rng, own, team.length), dark = own !== null && own[2] < FAIR_FROM;
    // Everybody in a small team has a face of their own.
    const heads = [...FACES.keys()]; for (let i = heads.length - 1; i > 0; i--) { const j = rng.int(0, i); [heads[i], heads[j]] = [heads[j], heads[i]]; }
    return team.map((forward, i) => {
      // Of the heads that go with a skin, those that nobody in the team has come first.
      const skin = skins?.[i], at = skin === undefined ? i % heads.length : heads.findIndex(h => FACES[h].includes(skin)), head = heads[at]; if (skin !== undefined) heads.push(...heads.splice(at, 1));
      const draw = (): Face => face(rng, head, forward, skin === undefined ? null : { skin, dark }); let f = draw(); while (taken.has(plainly(f))) f = draw();
      taken.add(plainly(f));
      return f;
    });
  });
}

type Teams = Pick<MatchSetup, 'seed' | 'nation' | 'against' | 'format' | 'lineup'>;
/** Everybody who may play, by the numbers on their backs, the user's side first. */
function wornBy(setup: Teams): Map<number, Face>[] {
  // The two sides are drawn in the same order every time, so that a player does not depend on which side the user picked.
  const { format } = setup, sides = [setup.nation, opponentOf(setup)], drawn = [...sides].sort().reverse(), rng = createRng(setup.seed), taken = new Set<string>(), faces = drawn.map(n => country(n).faces), worn = drawn.map(() => new Map<number, Face>()), places = usualLineup(format).length;
  // Those who usually run on come first, so that nobody looks any different because of who is on the bench.
  for (const [name, from, to] of [['looks', 0, places], ['bench', places, Infinity]] as const) {
    const teams = drawn.map(n => rosterOf(n, format).slice(from, to)); facesFor(rng.fork(name), teams.map(t => t.map(p => p.build < 3 || p.shirt === 8)), faces, taken).forEach((all, t) => all.forEach((f, i) => worn[t].set(teams[t][i].shirt, f)));
  }
  return sides.map(n => worn[drawn.indexOf(n)]);
}

/** What everybody in a match looks like, the user's side first, and how that changes when somebody comes on. */
export interface Wardrobe { readonly looks: PlayerLook[]; change(player: number, on: SquadPlayer): void }
export function createWardrobe(setup: Teams): Wardrobe {
  const worn = wornBy(setup), dress = (team: 0 | 1, { build, shirt }: SquadPlayer): PlayerLook => ({ build, team, number: shirt, ...worn[team].get(shirt)! });
  const looks = [squadOf(setup.nation, setup.format, undefined, setup.lineup), squadOf(opponentOf(setup), setup.format)].flatMap((squad, team) => squad.map(p => dress(team as 0 | 1, p)));
  return { looks, change(player, on) { looks[player] = dress(player < looks.length / 2 ? 0 : 1, on); } };
}
export const looksOf = (setup: Teams): PlayerLook[] => createWardrobe(setup).looks;

/** How many bodies a match has room for: both sides and the referee. */
export const bodiesIn = (format: Format = 'sevens'): number => LAWS[format].perSide * 2 + 1;

/** The referee: nobody in the match looks like them. */
export function refereeLook(setup: Teams): PlayerLook {
  const taken = new Set(wornBy(setup).flatMap(side => [...side.values()].map(plainly))), rng = createRng(setup.seed).fork('referee'), draw = (): Face => ({ ...face(rng, rng.int(0, FACES.length - 1), false, null), cap: false, strap: 0, socks: 0, boots: 1 });
  let f = draw(); while (taken.has(plainly(f))) f = draw();
  return { build: 4, team: 2, number: 0, ...f };
}

/** Any number of players in two teams, for scenes without a match. */
export function looksFor(rng: Rng, players: readonly { build: number; team: 0 | 1; number: number }[]): PlayerLook[] {
  const teams = [0, 1].map(t => players.filter(p => p.team === t)), faces = facesFor(rng, teams.map(team => team.map(p => p.build < 3))), next = [0, 0];
  return players.map(p => ({ ...p, ...faces[p.team][next[p.team]++] }));
}
