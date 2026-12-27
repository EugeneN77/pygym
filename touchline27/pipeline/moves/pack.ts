/** Writes every move that plays once into one file. */
import { FULL_CURL, MOVE_BONES, MOVE_FPS, type Move, type MoveId, type Track } from '../../src/anim/moves';
import { BONE, BONES } from '../../src/anim/skeleton';
import { writePack, type TypedArray } from '../../src/core/pack';
import { qaxis, qmul, qrotate } from '../bvh';
import { fingerBends } from '../retarget';
import type { RigBody } from './body';
import { capturedMoves } from './captured';
import type { Take } from './take';

export interface BuiltMove {
  id: MoveId;
  track?: Exclude<Track, 'self'>;
  part: Move['part'];
  blend: Move['blend'];
  marks: Record<string, number>;
  take: Take;
}

export const packMoves = async (body: RigBody): Promise<Uint8Array> => encodeMoves(await capturedMoves(body), body);

export function encodeMoves(moves: BuiltMove[], body: RigBody): Uint8Array {
  const arrays: Record<string, TypedArray> = { fingers: Float32Array.from(fingerBends(body.rig).flatMap(b => [...b.axis, b.angle])) };
  const meta = moves.map(({ id, track, part, blend, marks, take }) => {
    const key = track ? `${id}.${track}` : id, frames = take.rot.length;
    const rot = new Int16Array(frames * MOVE_BONES.length * 4), root = new Float32Array(frames * 3);
    take.rot.forEach((frame, f) => {
      const [x, z, turn] = take.travel[f], back = qaxis([0, 1, 0], turn); // undoes the turn to the right
      MOVE_BONES.forEach((b, k) => {
        const q = b === BONE.pelvis ? qmul(back, frame[b]) : frame[b];
        q.forEach((v, c) => { rot[(f * MOVE_BONES.length + k) * 4 + c] = Math.round(v * 32767); });
      });
      root.set(qrotate(back, [take.root[f][0] - x, take.root[f][1], take.root[f][2] - z]), f * 3);
    });
    arrays[`${key}.rot`] = rot; arrays[`${key}.root`] = root;
    arrays[`${key}.travel`] = Float32Array.from(take.travel.flat());
    arrays[`${key}.curl`] = Uint8Array.from(take.curl.flat(), c => Math.round(Math.min(1, Math.max(0, c / FULL_CURL)) * 255));
    arrays[`${key}.contact`] = Uint8Array.from(take.contact.flat(), Number);
    return { key, id, seconds: (frames - 1) / MOVE_FPS, frames, part, blend, marks };
  });
  if (BONES.length > 255) throw new Error('bone numbers no longer fit a byte');
  return writePack({ moves: meta }, arrays);
}
