/**
 * Binary container for generated assets: a JSON header, then raw typed arrays.
 * Layout: u32 magic, u32 header length, header bytes, padding, arrays (each 4-byte aligned).
 */
export type TypedArray = Float32Array | Uint32Array | Uint16Array | Int16Array | Uint8Array | Int8Array;

const MAGIC = 0x4b503732; // "27PK"
const TYPES = { f32: Float32Array, u32: Uint32Array, u16: Uint16Array, i16: Int16Array, u8: Uint8Array, i8: Int8Array };
type TypeName = keyof typeof TYPES;
interface Entry { type: TypeName; offset: number; length: number }

const align4 = (n: number) => (n + 3) & ~3;

function typeOf(array: TypedArray): TypeName {
  for (const [name, ctor] of Object.entries(TYPES)) if (array instanceof ctor) return name as TypeName;
  throw new Error('unsupported array type');
}

export function writePack(meta: object, arrays: Record<string, TypedArray>): Uint8Array {
  const index: Record<string, Entry> = {};
  let offset = 0;
  for (const [name, a] of Object.entries(arrays)) {
    index[name] = { type: typeOf(a), offset, length: a.length };
    offset = align4(offset + a.byteLength);
  }
  const header = new TextEncoder().encode(JSON.stringify({ meta, index }));
  const base = align4(8 + header.length);
  const out = new Uint8Array(base + offset);
  new DataView(out.buffer).setUint32(0, MAGIC, true);
  new DataView(out.buffer).setUint32(4, header.length, true);
  out.set(header, 8);
  for (const [name, a] of Object.entries(arrays))
    out.set(new Uint8Array(a.buffer, a.byteOffset, a.byteLength), base + index[name].offset);
  return out;
}

export function readPack(buffer: ArrayBuffer): { meta: any; arrays: Record<string, TypedArray> } {
  const view = new DataView(buffer);
  if (view.getUint32(0, true) !== MAGIC) throw new Error('not a touchline27 asset pack');
  const length = view.getUint32(4, true);
  const { meta, index } = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 8, length)));
  const base = align4(8 + length);
  const arrays: Record<string, TypedArray> = {};
  for (const [name, e] of Object.entries(index as Record<string, Entry>))
    arrays[name] = new TYPES[e.type](buffer, base + e.offset, e.length);
  return { meta, arrays };
}
