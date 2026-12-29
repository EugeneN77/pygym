/** What a match does to those who play it, and to the turf under them: mud and grass where the body lay on the ground, sweat, and torn grass. */
import { BONE, BONES } from '../anim/skeleton';
import { clamp } from '../core/math';
import type { Match, MatchState, SimEvent } from '../sim/types';
import type { TurfWear } from '../world/turfWear';

/** Where each amount stands among the four of a player. */
export const WEAR = { front: 0, back: 1, knees: 2, sweat: 3 } as const;
/** Share of what is still clean that one touch of the ground dirties, on a dry pitch. Rain doubles it. */
const FALL = 0.12, KNEEL = 0.1;
/** Heights in metres: a chest or a knee this low is on the ground, and this high has left it again. */
const CHEST = [0.42, 0.75], KNEE = [0.17, 0.32];
/** Whoever lies on their side gets some of it on both. From this far over on, 1 being flat, only the front or only the back is on the ground. */
const FLAT = 0.55;
/** Share of the turf that goes: where somebody joins a ruck, for each second that it lasts, lands, dives over the line, turns sharply, under a scrum of three, and under each of the sixteen in a full one. */
const TORN = { join: 0.22, ruck: 0.05, land: 0.16, dive: 0.35, turn: 0.12, scrum: 0.3, pack: 0.16 };
/** Sweat after a whole match at a walk, and how much running hard adds. The last bit always takes longest. */
const WARM = 0.7, HARD = 2;

/** What of a match the players' bodies show: how each bone of theirs lies in the world, 3×4 numbers a bone. */
export interface Bodies { readonly pose: Float32Array; jointWorld(agent: number, bone: number, out: Float32Array): void }
export interface Wear {
  /** Front, back, knees and sweat of every player, 0 to 1. */
  readonly amounts: Float32Array;
  /** Goes up with every change that anybody could see. */
  readonly version: number;
  update(match: Match, bodies: Bodies, events: readonly SimEvent[], dt: number): void;
}

export function createWear(count: number, { wet, turf }: { /** 0 dry, 1 soaked. */ wet: number; turf: TurfWear }): Wear {
  const amounts = new Float32Array(count * 4), shown = new Float32Array(count * 4), down = new Float32Array(count * 3), at = new Float32Array(3), more = 1 + wet; let version = 0, ruckFor = 0;
  const add = (k: number, share: number): void => { amounts[k] += (1 - amounts[k]) * share; if (amounts[k] - shown[k] > 0.01) { shown[k] = amounts[k]; version++; } };
  /** `much` tells how much of that part is on the ground, 0 to 1. Only what was not there before since they went down gets dirty. */
  const touch = (player: number, part: 0 | 1 | 2, much: number, share: number): void => { const k = player * 3 + part, fresh = much - down[k]; if (fresh < 0.05) return; down[k] = much; add(player * 4 + part, share * more * fresh); };
  const tear = (x: number, z: number, share: number, radius?: number): void => turf.scuff(x, z, share * more, radius);
  const mark = (e: SimEvent, { players, setPiece }: MatchState): void => {
    switch (e.type) {
      // Whoever comes on is clean.
      case 'substitute': amounts.fill(0, e.player * 4, e.player * 4 + 4); shown.fill(0, e.player * 4, e.player * 4 + 4); down.fill(0, e.player * 3, e.player * 3 + 3); version++; return;
      case 'join': tear(players[e.player].x, players[e.player].z, TORN.join); return;
      case 'grounded': tear(e.x, e.z, TORN.land); return;
      case 'try': if (e.how !== 'given') tear(e.x, e.z, e.how === 'dive' ? TORN.dive : TORN.land, e.how === 'dive' ? 0.9 : 0.6); return;
      case 'evade': if (e.how !== 'fend') tear(players[e.player].x, players[e.player].z, TORN.turn, 0.4); return;
      case 'setPiece': if (setPiece?.places === 'pack') { for (const i of setPiece.who) tear(players[i].x, players[i].z, TORN.pack, 0.7); return; }
        if (e.kind === 'scrum') for (let side = -1; side <= 1; side++) for (const way of [-1, 1]) tear(e.x + side * 0.6, e.z + way * 0.8, TORN.scrum); return;
    }
  };
  return {
    amounts, get version() { return version; },
    update({ state }, bodies, events, dt) {
      const { pose } = bodies, { players, ruck, setup: { minutes } } = state; for (let k = 0; k < events.length; k++) mark(events[k], state);
      // The data has 256 steps, so what goes bit by bit goes four times a second.
      ruckFor += ruck ? dt : 0; if (ruck && ruckFor > 0.25) { ruckFor = 0; tear(ruck.x, ruck.z, TORN.ruck, 0.9); }
      for (let i = 0; i < count; i++) {
        const { vx, vz } = players[i]; bodies.jointWorld(i, BONE.spine4, at);
        // Bodies face −z where the bones are at rest, so this is how far the chest looks down.
        const lean = pose[(i * BONES.length + BONE.spine4) * 12 + 6];
        if (at[1] > CHEST[1]) down[i * 3] = down[i * 3 + 1] = 0; else if (at[1] < CHEST[0]) { const front = clamp(0.5 + lean / FLAT / 2, 0, 1); touch(i, 0, front, FALL); touch(i, 1, 1 - front, FALL); }
        bodies.jointWorld(i, BONE.calfL, at); let knee = at[1]; bodies.jointWorld(i, BONE.calfR, at); knee = Math.min(knee, at[1]);
        if (knee > KNEE[1]) down[i * 3 + 2] = 0; else if (knee < KNEE[0]) touch(i, 2, 1, KNEEL);
        add(i * 4 + WEAR.sweat, dt * (WARM + HARD * (vx * vx + vz * vz) / 64) / (minutes * 60));
      }
    },
  };
}
