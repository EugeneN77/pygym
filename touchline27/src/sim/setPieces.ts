/** Lineouts and scrums: who stands where, and the way of the ball to the winner's scrum-half. */
import { fullPieces as full, pieces } from '../config/play';
import { PITCH, rules } from '../config/rules';
import { timing } from '../config/timing';
import { HOLDS, type Slot } from '../core/holds';
import { clamp, smooth, wrapAngle } from '../core/math';
import { gather } from './ball';
import { decide } from './contest';
import { chance, dir, emit, enter, lawsOf, onward, other, shirt } from './flow';
import { runTo, stand } from './movement';
import type { MatchState, Next, PlayerState, SetPiece, Team } from './types';

/** Shirts of one side in the order of the places. */
const SHIRTS: Readonly<Record<SetPiece['places'], readonly number[]>> = { lineout: [14, 13, 12], scrum: [12, 14, 13], pack: [1, 2, 3, 4, 5, 6, 7, 8], lineFront: [2, 1, 4, 3, 6, 5, 7, 8], lineMiddle: [2, 3, 5, 6, 1, 4, 7, 8] };

const spot = { x: 0, z: 0, facing: 0 };
/** World place of somewhere in the set piece, told as `HOLDS` does: for the side with the throw, with the touchline or narrow side on the left. */
function placeOf({ team, side, x, z }: SetPiece, right: number, back: number, turn: number): typeof spot {
  const d = team === 0 ? 1 : -1;
  // Seen by the other team, left and right have changed as well.
  spot.x = x + right * side; spot.z = z + back * d;
  const flip = side === d ? turn : -turn;
  spot.facing = wrapAngle(flip + (team === 0 ? 0 : Math.PI));
  return spot;
}
function put(piece: SetPiece, p: PlayerState, right: number, back: number, turn: number): void { const { x, z, facing } = placeOf(piece, right, back, turn); stand(p, clamp(x, 1 - PITCH.halfWidth, PITCH.halfWidth - 1), z, facing); }

/** The piece as its places are told. Packs hold on to each other with the left arm here and the right one there, so a scrum is never turned into its mirror image. */
const seenAs = (piece: SetPiece): SetPiece => (piece.kind === 'scrum' ? { ...piece, side: -dir(piece.team) as SetPiece['side'] } : piece);
function form(state: MatchState, piece: SetPiece): void {
  const slots: readonly Slot[] = HOLDS[piece.places], shirts = SHIRTS[piece.places], n = shirts.length, seen = seenAs(piece);
  slots.forEach((s, i) => {
    const p = shirt(state, i < n ? piece.team : other(piece.team), shirts[i % n]), { x, z, facing } = placeOf(seen, s.x, s.z, s.turn);
    stand(p, x, z, facing); p.mode = 'bound'; piece.who.push(p.id);
  });
  state.setPiece = piece; state.ball.state = 'held';
}
const winnerOf = (state: MatchState, team: Team, share: number): Team => (chance(state, 'setPiece') < share ? team : other(team));

/** Infield from the touchline and back from the mark, for shirts 9, 10, 11 and 15. */
const BEHIND_LINEOUT = [[7.6, 2.8], [17, 10], [40, 13], [29, 11.5]] as const, BACKS = [9, 10, 11, 15];
export function formLineout(state: MatchState, { team, x, z }: Next): void {
  const side = x < 0 ? 1 : -1;
  if (lawsOf(state).full) { formLine(state, { kind: 'lineout', team, winner: null, places: chance(state, 'setPiece') < 0.5 ? 'lineFront' : 'lineMiddle', contest: { at: -1, well: false, decided: false }, push: 0, x, z, side, time: 0, who: [] }); return; }
  const piece: SetPiece = { kind: 'lineout', team, winner: winnerOf(state, team, pieces.throwWins), places: 'lineout', contest: null, push: 0, x, z, side, time: 0, who: [] };
  form(state, piece);
  for (const t of [0, 1] as const) BACKS.forEach((n, i) => { const [right, back] = BEHIND_LINEOUT[i], p = shirt(state, t, n); put(piece, p, right, t === team ? back : -back, 0); p.facing = onward(t); });
  state.ball.holder = state.ball.last = piece.who[0]; state.selected = shirt(state, 0, 9).id; lineout(state, piece);
}

/** Towards the wide side, and back from the mark. The feeder stands at the tunnel, the other scrum-half across from them. */
const BEHIND_SCRUM = [[0, 0], [10, 6.5], [31, 10], [20, 8.5]] as const;
/** From the middle of the scrum to the scrum-half beside it, and to the ball once it is out. */
const TUNNEL = 1.75, OUT = 2.05, FED = 0.6;
export function formScrum(state: MatchState, { team, x, z }: Next): void {
  const side = x <= 0 ? 1 : -1;
  if (lawsOf(state).full) { formPack(state, { kind: 'scrum', team, winner: null, places: 'pack', contest: { at: -1, well: false, decided: false }, push: 0, x, z, side, time: 0, who: [] }); return; }
  const piece: SetPiece = { kind: 'scrum', team, winner: winnerOf(state, team, pieces.feedWins), places: 'scrum', contest: null, push: 0, x, z, side, time: 0, who: [] };
  form(state, piece);
  for (const t of [0, 1] as const) BACKS.forEach((n, i) => {
    const [right, back] = BEHIND_SCRUM[i], p = shirt(state, t, n);
    if (n === 9) { put(piece, p, t === team ? -TUNNEL : TUNNEL, 0, t === team ? Math.PI / 2 : -Math.PI / 2); return; }
    put(piece, p, right, (t === team ? back : -back - rules.fiveMetres), 0); p.facing = onward(t);
  });
  state.ball.holder = state.ball.last = shirt(state, team, 9).id; state.selected = shirt(state, 0, 9).id; scrum(state, piece);
}

/** From one time to another, as a share. */
const part = (t: number, from: number, to: number): number => clamp((t - from) / (to - from), 0, 1);
/** The ball goes from one place to another, `arc` metres above the straight line. */
function carry(state: MatchState, u: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number, arc: number): void {
  const { ball } = state;
  ball.x = ax + (bx - ax) * u; ball.y = ay + (by - ay) * u + arc * 4 * u * (1 - u); ball.z = az + (bz - az) * u; ball.vx = ball.vy = ball.vz = 0;
}
/** Hands of the thrower, of the jumper at the top and of the jumper back on the ground, metres up. */
const THROWN = 2.1, CAUGHT = 2.9, GIVEN = 1.3, HELD = 1.05;

function lineout(state: MatchState, piece: SetPiece): void {
  const { ball, players } = state, t = piece.time, thrower = players[piece.who[0]], jumper = players[piece.who[piece.winner === piece.team ? 1 : 4]], half = shirt(state, piece.winner!, 9);
  if (t < pieces.throws) { ball.x = thrower.x + Math.sin(thrower.facing) * 0.2; ball.z = thrower.z; ball.y = HELD + (THROWN - HELD) * smooth(t / 0.7); return; }
  if (t < pieces.caught) { ball.holder = -1; ball.state = 'pass'; carry(state, part(t, pieces.throws, pieces.caught), thrower.x + Math.sin(thrower.facing) * 0.2, THROWN, thrower.z, jumper.x, CAUGHT, jumper.z, 0.35); return; }
  if (t < pieces.given) { ball.holder = ball.last = jumper.id; ball.state = 'held'; carry(state, smooth(part(t, pieces.caught, pieces.given)), jumper.x, CAUGHT, jumper.z, jumper.x, GIVEN, jumper.z, 0); return; }
  ball.holder = -1; ball.state = 'pass'; carry(state, part(t, pieces.given, pieces.lasts), jumper.x, GIVEN, jumper.z, half.x, HELD, half.z, 0.1);
}
function scrum(state: MatchState, piece: SetPiece): void {
  const { ball } = state, { side, x, z } = piece, t = piece.time, feeder = shirt(state, piece.team, 9), half = shirt(state, piece.winner!, 9), back = -dir(piece.winner!), from = x - (TUNNEL - 0.45) * side;
  if (t < pieces.feeds) { carry(state, 0, from, FED, z, from, FED, z, 0); return; }
  if (t >= pieces.lasts - timing.pickUp && half.mode === 'free') { half.mode = 'busy'; half.act = 'gather'; half.busy = timing.pickUp + 0.1; emit(state, { type: 'gather', player: half.id, how: 'pickUp', in: timing.pickUp }); }
  if (half.mode === 'free') runTo(half, x - 0.25 * side, z + back * (OUT + 0.35), onward(piece.winner!));
  ball.holder = -1; ball.state = 'loose';
  if (t < pieces.hooked) carry(state, part(t, pieces.feeds, pieces.hooked), from, FED, z, x, 0.1, z, 0);
  else carry(state, part(t, pieces.hooked, pieces.out), x, 0.1, z, x, 0.1, z + back * OUT, 0);
  ball.last = feeder.id;
}

/** Where the backs of a full side stand: towards the wide side from the mark, and back from it, for shirts 10, 12, 13, the wing on that side, the other wing and 15. */
type Backs = readonly (readonly [right: number, back: number])[];
const LINE_BACKS: Record<'ours' | 'theirs', Backs> = { ours: [[18, 10.5], [27, 12.5], [35, 14.5], [50, 16], [11, 15], [41, 19]], theirs: [[18, 10.5], [26, 10.5], [34, 10.5], [48, 12], [9, 19], [32, 24]] };
/** From the last feet of the pack, five metres behind which they have to be. */
const PACK_BACKS: Record<'ours' | 'theirs', Backs> = { ours: [[9, 8], [17, 10], [25, 12.5], [37, 14.5], [-14, 10.5], [12, 17]], theirs: [[8, 8], [16, 8], [25, 8], [36, 10], [-14, 10.5], [3, 22]] };
const WIDE = PITCH.halfWidth - 1, DEEP = PITCH.halfLength + PITCH.inGoal - 1.5;
function formBacks(state: MatchState, piece: SetPiece, places: typeof LINE_BACKS): void {
  const { side, team, x } = piece;
  for (const t of [0, 1] as const) {
    // The left wing of one side is opposite the right wing of the other.
    const right = side * dir(t) > 0, shirts = [10, 12, 13, right ? 14 : 11, right ? 11 : 14, 15], room = WIDE + x * side, wide = WIDE - x * side;
    places[t === team ? 'ours' : 'theirs'].forEach(([r, back], i) => {
      const p = shirt(state, t, shirts[i]); put(piece, p, r > 0 ? Math.min(r, wide - (5 - i) * 1.5) : -Math.min(-r, Math.max(0, room - 1)), t === team ? back : -back, 0); p.facing = onward(t);
      // Near their own line they stand on it.
      const line = -dir(t) * (i < 5 ? PITCH.halfLength - 0.3 : DEEP - 2); if ((p.z - line) * -dir(t) > 0) p.z = line;
    });
  }
}
function formLine(state: MatchState, piece: SetPiece): void {
  form(state, piece); formBacks(state, piece, LINE_BACKS); const jumps = HOLDS[piece.places][2].x;
  for (const t of [0, 1] as const) { const p = shirt(state, t, 9); put(piece, p, jumps + 0.6, t === piece.team ? 2.8 : -2.8, 0); p.facing = onward(t); }
  state.ball.holder = state.ball.last = piece.who[0]; state.selected = shirt(state, 0, 9).id; fullLine(state, piece);
}
function formPack(state: MatchState, piece: SetPiece): void {
  form(state, piece); formBacks(state, piece, PACK_BACKS);
  for (const t of [0, 1] as const) put(piece, shirt(state, t, 9), t === piece.team ? -TUNNEL : TUNNEL, 0, t === piece.team ? Math.PI / 2 : -Math.PI / 2);
  state.ball.holder = state.ball.last = shirt(state, piece.team, 9).id; state.selected = shirt(state, 0, 9).id; fullPack(state, piece);
}

/** The ball flies between the two lines until it is clear whose it is. */
function fullLine(state: MatchState, piece: SetPiece): void {
  const { ball, players } = state, t = piece.time, thrower = players[piece.who[0]], handX = thrower.x + Math.sin(thrower.facing) * 0.2;
  if (t >= full.decided) decide(state, piece);
  if (t < full.throws) { ball.x = handX; ball.z = thrower.z; ball.y = HELD + (THROWN - HELD) * smooth(t / 0.7); return; }
  const jumper = players[piece.who[piece.winner === null || piece.winner === piece.team ? 2 : 10]], half = shirt(state, piece.winner ?? piece.team, 9);
  if (t < full.caught) { ball.holder = -1; ball.state = 'pass'; carry(state, part(t, full.throws, full.caught), handX, THROWN, thrower.z, jumper.x, CAUGHT, thrower.z, 0.35); ball.z += (jumper.z - thrower.z) * smooth(part(t, full.decided, full.caught)); return; }
  if (t < full.given) { ball.holder = ball.last = jumper.id; ball.state = 'held'; carry(state, smooth(part(t, full.caught, full.given)), jumper.x, CAUGHT, jumper.z, jumper.x, GIVEN, jumper.z, 0); return; }
  ball.holder = -1; ball.state = 'pass'; carry(state, part(t, full.given, full.lineoutLasts), jumper.x, GIVEN, jumper.z, half.x, HELD, half.z, 0.1);
}
/** Behind the middle of the pack, where the number eight has the ball at their feet. */
const FEET = 2.9;
function fullPack(state: MatchState, piece: SetPiece): void {
  const { ball, players } = state, { side, x, z } = piece, t = piece.time, feeder = shirt(state, piece.team, 9), from = x - (TUNNEL - 0.45) * side;
  if (t < full.feeds) { carry(state, 0, from, FED, z, from, FED, z, 0); return; }
  ball.holder = -1; ball.state = 'loose'; ball.last = feeder.id;
  if (t >= full.decided) {
    const winner = decide(state, piece), c = piece.contest!, half = shirt(state, winner, 9), d = dir(winner), back = -d, seen = seenAs(piece);
    piece.push = (winner === 0 && c.well ? full.drives : full.push) * smooth(part(t, full.decided, full.scrumLasts - 0.3));
    HOLDS.pack.forEach((s, i) => { const p = players[piece.who[i]], at = placeOf(seen, s.x, s.z, s.turn); p.x = at.x; p.z = at.z + d * piece.push; });
    if (t >= full.scrumLasts - timing.pickUp && half.mode === 'free') { half.mode = 'busy'; half.act = 'gather'; half.busy = timing.pickUp + 0.1; emit(state, { type: 'gather', player: half.id, how: 'pickUp', in: timing.pickUp }); }
    if (half.mode === 'free') runTo(half, x - 0.25 * side, z + d * piece.push + back * (FEET + 0.35), onward(winner));
    if (t >= full.hooked) { carry(state, smooth(part(t, full.hooked, full.out)), x, 0.1, z, x, 0.1, z + back * FEET, 0); ball.z += d * piece.push; return; }
  }
  carry(state, part(t, full.feeds, full.hooked), from, FED, z, x, 0.1, z, 0);
}

/** Seconds from when everybody is in place until the ball is out. */
export const lastsFor = ({ kind, contest }: SetPiece): number => (!contest ? pieces.lasts : kind === 'scrum' ? full.scrumLasts : full.lineoutLasts);
/** One step of a lineout or scrum. The ball goes where they have it, and nowhere else. */
export function stepSetPiece(state: MatchState): void {
  const { setPiece: piece } = state;
  if (!piece || state.next) return;
  piece.time = state.phaseTime;
  const lineouts = piece.kind === 'lineout';
  if (piece.contest) (lineouts ? fullLine : fullPack)(state, piece); else (lineouts ? lineout : scrum)(state, piece);
  if (piece.time < lastsFor(piece)) return;
  for (const n of piece.who) state.players[n].mode = 'free';
  const half = shirt(state, piece.winner!, 9);
  half.mode = 'free'; half.act = null; half.busy = 0; state.setPiece = null; enter(state, 'open'); gather(state, half);
}
