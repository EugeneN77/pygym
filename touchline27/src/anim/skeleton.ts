/**
 * The player skeleton: 71 bones, parents always before children.
 *
 * Every bone's bind orientation is the model's own axes, so a local rotation of
 * identity on all bones gives the bind pose. Twist bones are leaves whose rotation
 * is worked out from the main bones at runtime, which lets limbs be solved as plain chains.
 */
export interface Bone { readonly name: string; readonly parent: number }

const FINGERS = ['thumb', 'index', 'middle', 'ring', 'little'];
const SIDES = ['L', 'R'];

function build(): Bone[] {
  const bones: Bone[] = [];
  const add = (name: string, parent: string | null) =>
    bones.push({ name, parent: parent === null ? -1 : bones.findIndex(b => b.name === parent) });
  add('root', null);
  add('pelvis', 'root');
  add('spine1', 'pelvis'); add('spine2', 'spine1'); add('spine3', 'spine2'); add('spine4', 'spine3');
  add('neck1', 'spine4'); add('neck2', 'neck1'); add('head', 'neck2'); add('jaw', 'head');
  for (const s of SIDES) {
    add(`clavicle${s}`, 'spine4');
    add(`upperArm${s}`, `clavicle${s}`); add(`upperArmTwist${s}`, `upperArm${s}`);
    add(`foreArm${s}`, `upperArm${s}`); add(`foreArmTwist${s}`, `foreArm${s}`);
    add(`hand${s}`, `foreArm${s}`);
    for (const f of FINGERS) for (let i = 1; i <= 3; i++)
      add(`${f}${i}${s}`, i === 1 ? `hand${s}` : `${f}${i - 1}${s}`);
  }
  for (const s of SIDES) {
    add(`thigh${s}`, 'pelvis'); add(`thighTwist${s}`, `thigh${s}`);
    add(`calf${s}`, `thigh${s}`); add(`foot${s}`, `calf${s}`); add(`toe${s}`, `foot${s}`);
  }
  add('ballSocket', 'handR');
  for (const n of ['hemFront', 'hemBack', 'hemL', 'hemR']) add(n, 'pelvis');
  for (const s of SIDES) { add(`shortsFront${s}`, `thigh${s}`); add(`shortsBack${s}`, `thigh${s}`); }
  return bones;
}

export const BONES: readonly Bone[] = build();
export const BONE: Readonly<Record<string, number>> = Object.fromEntries(BONES.map((b, i) => [b.name, i]));

/** Bones that carry body skin. The rest are the ball socket and the eight kit bones. */
export const BODY_BONES = 62;

const isFinger = (n: string) => FINGERS.some(f => n.startsWith(f));
const isKit = (n: string) => n.startsWith('hem') || n.startsWith('shorts');
const middle = BONES.map((_, i) => i).filter(i => {
  const n = BONES[i].name;
  return !isFinger(n) && !isKit(n) && n !== 'jaw';
});
const far = middle.filter(i => {
  const n = BONES[i].name;
  return !n.includes('Twist') && !n.startsWith('toe') && n !== 'neck2' && n !== 'ballSocket';
});

/** Bones used at near, middle and far detail. */
export const LEVEL_BONES: readonly [number[], number[], number[]] = [BONES.map((_, i) => i), middle, far];

/** What a vertex belongs to. */
export const PART = { skin: 0, shirt: 1, shorts: 2, sock: 3, boot: 4, hair: 5, eye: 6 } as const;
