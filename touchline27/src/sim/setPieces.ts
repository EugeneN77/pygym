/** Lineouts and scrums, three a side: who stands where, and the way of the ball to the winner's scrum-half. */
import { pieces } from '../config/play';
import { PITCH, rules } from '../config/rules';
import { timing } from '../config/timing';
import { HOLDS, type Slot } from '../core/holds';
import { clamp, smooth, wrapAngle } from '../core/math';
import { gather } from './ball';
import { chance, dir, emit, enter, onward, other } from './flow';
import { runTo, stand } from './movement';
import type { MatchState, Next, PlayerState, SetPiece, Team } from './types';

/** Shirts of one side in the order of the places. */
const LINEOUT = [14, 13, 12], SCRUM = [12, 14, 13];
const shirt = (state: MatchState, team: Team, n: number): PlayerState => state.players[team * rules.perSide + n - 9];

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

function form(state: MatchState, piece: SetPiece, slots: readonly Slot[], shirts: number[]): void {
  // Packs hold on to each other with the left arm here and the right one there, so a scrum is never turned into its mirror image.
  const { team } = piece, seen = piece.kind === 'scrum' ? { ...piece, side: -dir(team) as SetPiece['side'] } : piece;
  slots.forEach((s, n) => {
    const p = shirt(state, n < 3 ? team : other(team), shirts[n % 3]), { x, z, facing } = placeOf(seen, s.x, s.z, s.turn);
    stand(p, x, z, facing); p.mode = 'bound'; piece.who.push(p.id);
  });
  state.setPiece = piece; state.ball.state = 'held';
}
const winnerOf = (state: MatchState, team: Team, share: number): Team => (chance(state, 'setPiece') < share ? team : other(team));

/** Infield from the touchline and back from the mark, for shirts 9, 10, 11 and 15. */
const BEHIND_LINEOUT = [[7.6, 2.8], [17, 10], [40, 13], [29, 11.5]] as const, BACKS = [9, 10, 11, 15];
export function formLineout(state: MatchState, { team, x, z }: Next): void {
  const piece: SetPiece = { kind: 'lineout', team, winner: winnerOf(state, team, pieces.throwWins), x, z, side: x < 0 ? 1 : -1, time: 0, who: [] };
  form(state, piece, HOLDS.lineout, LINEOUT);
  for (const t of [0, 1] as const) BACKS.forEach((n, i) => { const [right, back] = BEHIND_LINEOUT[i], p = shirt(state, t, n); put(piece, p, right, t === team ? back : -back, 0); p.facing = onward(t); });
  state.ball.holder = state.ball.last = piece.who[0]; state.selected = shirt(state, 0, 9).id; lineout(state, piece);
}

/** Towards the wide side, and back from the mark. The feeder stands at the tunnel, the other scrum-half across from them. */
const BEHIND_SCRUM = [[0, 0], [10, 6.5], [31, 10], [20, 8.5]] as const;
/** From the middle of the scrum to the scrum-half beside it, and to the ball once it is out. */
const TUNNEL = 1.75, OUT = 2.05, FED = 0.6;
export function formScrum(state: MatchState, { team, x, z }: Next): void {
  const piece: SetPiece = { kind: 'scrum', team, winner: winnerOf(state, team, pieces.feedWins), x, z, side: x <= 0 ? 1 : -1, time: 0, who: [] };
  form(state, piece, HOLDS.scrum, SCRUM);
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
  const { ball, players } = state, t = piece.time, thrower = players[piece.who[0]], jumper = players[piece.who[piece.winner === piece.team ? 1 : 4]], half = shirt(state, piece.winner, 9);
  if (t < pieces.throws) { ball.x = thrower.x + Math.sin(thrower.facing) * 0.2; ball.z = thrower.z; ball.y = HELD + (THROWN - HELD) * smooth(t / 0.7); return; }
  if (t < pieces.caught) { ball.holder = -1; ball.state = 'pass'; carry(state, part(t, pieces.throws, pieces.caught), thrower.x + Math.sin(thrower.facing) * 0.2, THROWN, thrower.z, jumper.x, CAUGHT, jumper.z, 0.35); return; }
  if (t < pieces.given) { ball.holder = ball.last = jumper.id; ball.state = 'held'; carry(state, smooth(part(t, pieces.caught, pieces.given)), jumper.x, CAUGHT, jumper.z, jumper.x, GIVEN, jumper.z, 0); return; }
  ball.holder = -1; ball.state = 'pass'; carry(state, part(t, pieces.given, pieces.lasts), jumper.x, GIVEN, jumper.z, half.x, HELD, half.z, 0.1);
}
function scrum(state: MatchState, piece: SetPiece): void {
  const { ball } = state, { side, x, z } = piece, t = piece.time, feeder = shirt(state, piece.team, 9), half = shirt(state, piece.winner, 9), back = -dir(piece.winner), from = x - (TUNNEL - 0.45) * side;
  if (t < pieces.feeds) { carry(state, 0, from, FED, z, from, FED, z, 0); return; }
  if (t >= pieces.lasts - timing.pickUp && half.mode === 'free') { half.mode = 'busy'; half.act = 'gather'; half.busy = timing.pickUp + 0.1; emit(state, { type: 'gather', player: half.id, how: 'pickUp', in: timing.pickUp }); }
  if (half.mode === 'free') runTo(half, x - 0.25 * side, z + back * (OUT + 0.35), onward(piece.winner));
  ball.holder = -1; ball.state = 'loose';
  if (t < pieces.hooked) carry(state, part(t, pieces.feeds, pieces.hooked), from, FED, z, x, 0.1, z, 0);
  else carry(state, part(t, pieces.hooked, pieces.out), x, 0.1, z, x, 0.1, z + back * OUT, 0);
  ball.last = feeder.id;
}

/** One step of a lineout or scrum. The ball goes where they have it, and nowhere else. */
export function stepSetPiece(state: MatchState): void {
  const { setPiece: piece } = state;
  if (!piece || state.next) return;
  piece.time = state.phaseTime;
  if (piece.kind === 'lineout') lineout(state, piece); else scrum(state, piece);
  if (piece.time < pieces.lasts) return;
  for (const n of piece.who) state.players[n].mode = 'free';
  const half = shirt(state, piece.winner, 9);
  half.mode = 'free'; half.act = null; half.busy = 0; state.setPiece = null; enter(state, 'open'); gather(state, half);
}
