/** What everybody looks like: faces, hair, headgear and tape, made up anew for every match. */
import { createRng, type Rng } from '../core/rng';
import { BOOTS, STRAP, type PlayerLook } from '../render/players';
import { squadOf } from '../sim/squads';
import type { Format } from '../config/laws';
import type { Nation } from '../sim/types';

/** The eight faces, each with the skins that go with it. */
const FACES: readonly (readonly PlayerLook['skin'][])[] = [[0, 1], [0, 1], [0, 1], [2], [2], [2, 3], [3, 1], [3]];
/** How often each of the ten hairstyles is worn. The first four are short, the fifth and the eighth grow from tight curls. */
const STYLES = [5, 5, 4, 6, 4, 4, 1, 3, 1.5, 1.8], CURLS = [4, 7];
const DARK = [0x100d0a, 0x14100c, 0x1a120c], FAIR = [0x1a120c, 0x3b2616, 0x5a3d22, 0x6b4a2a, 0x8a6a3c, 0x6e3a1c];

type Face = Omit<PlayerLook, 'build' | 'team' | 'number'>;
/** What one tells a player by from the stands. */
const plainly = (f: Face) => [f.head, f.skin, f.beard, f.cap ? 'cap' : f.bald ? 'bald' : `${f.hair} ${f.hairColor}`].join();

function face(rng: Rng, head: number, forward: boolean): Face {
  const skin = rng.pick(FACES[head]), weights = STYLES.map((w, s) => (CURLS.includes(s) && skin > 1 ? 0 : w)), cap = rng.next() < (forward ? 0.22 : 0.06);
  let at = rng.next() * weights.reduce((a, b) => a + b), hair = 0; while (hair < weights.length - 1 && (at -= weights[hair]) > 0) hair++;
  const beard = rng.next(), strap = (Object.values(STRAP) as number[]).reduce((bits, bit) => bits | (rng.next() < (bit === STRAP.thigh ? (forward ? 0.4 : 0.05) : bit === STRAP.wrist ? 0.35 : 0.14) ? bit : 0), 0), socks = rng.next();
  return {
    head, skin, hair, cap, strap, bald: !cap && rng.next() < 0.1, hairColor: rng.pick(skin === 2 ? FAIR : DARK), beard: beard < 0.34 ? 0 : beard < 0.68 ? 1 : beard < 0.82 ? 2 : 3,
    boots: rng.int(0, BOOTS.length - 1), socks: socks < 0.6 ? 0 : socks < 0.88 ? 1 : 2,
  };
}

/** Two teams, one after the other, in which no two players look alike. `forward` tells who goes into scrums. */
export function facesFor(rng: Rng, teams: readonly (readonly boolean[])[]): Face[][] {
  const taken = new Set<string>();
  return teams.map(team => {
    // Everybody in a small team has a face of their own.
    const heads = [...FACES.keys()]; for (let i = heads.length - 1; i > 0; i--) { const j = rng.int(0, i); [heads[i], heads[j]] = [heads[j], heads[i]]; }
    return team.map((forward, i) => {
      let f = face(rng, heads[i % heads.length], forward); while (taken.has(plainly(f))) f = face(rng, heads[i % heads.length], forward);
      taken.add(plainly(f));
      return f;
    });
  });
}

/** What the players of a squad look like. The first kit is South Africa's, the second New Zealand's. */
export function looksOf(seed: number, nation: Nation, format?: Format): PlayerLook[] {
  // Both teams are drawn every time, so that a player does not depend on which side the user picked.
  const nations: readonly Nation[] = ['RSA', 'NZL'], team = nations.indexOf(nation) as 0 | 1, faces = facesFor(createRng(seed).fork('looks'), nations.map(n => squadOf(n, format).map(p => p.build < 3 || p.shirt === 8)));
  return squadOf(nation, format).map(({ build, shirt }, i) => ({ build, team, number: shirt, ...faces[team][i] }));
}

/** Any number of players in two teams, for scenes without a match. */
export function looksFor(rng: Rng, players: readonly { build: number; team: 0 | 1; number: number }[]): PlayerLook[] {
  const teams = [0, 1].map(t => players.filter(p => p.team === t)), faces = facesFor(rng, teams.map(team => team.map(p => p.build < 3))), next = [0, 0];
  return players.map(p => ({ ...p, ...faces[p.team][next[p.team]++] }));
}
