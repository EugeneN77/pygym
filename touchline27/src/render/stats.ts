import type { WebGLRenderer } from 'three';

export interface FrameStats { calls: number; triangles: number; textureBytes: number }

/** Bytes per texel of every format the game asks for. */
const SIZE: Record<string, number> = {
  R8: 1, RG8: 2, RGB8: 3, RGBA8: 4, SRGB8: 3, SRGB8_ALPHA8: 4, R16F: 2, RG16F: 4, RGBA16F: 8, R32F: 4, RGBA32F: 16,
  R11F_G11F_B10F: 4, RGB9_E5: 4, RGB10_A2: 4,
  DEPTH_COMPONENT16: 2, DEPTH_COMPONENT24: 4, DEPTH_COMPONENT32F: 4, DEPTH24_STENCIL8: 4, DEPTH32F_STENCIL8: 8,
};

/**
 * Counts draw calls, triangles and texture memory over a whole frame, shadows and effects included.
 *
 * WebGL cannot report memory, so every allocation is added up as it is made.
 */
export function createStats(renderer: WebGLRenderer): { begin(): void; read(): FrameStats; /** How much lies in the phone's graphics memory. */ kept(): { textures: number; geometries: number } } {
  const gl = renderer.getContext() as WebGL2RenderingContext & Record<string, any>;
  const size = new Map(Object.entries(SIZE).map(([name, bytes]) => [gl[name] as number, bytes]));
  const owned = new Map<object, number>();
  const set = (binding: number, bytes: number) => {
    const object = gl.getParameter(binding);
    if (object) owned.set(object, bytes);
  };
  const mips = (levels: number, bytes: number) => { let sum = 0; for (let l = 0; l < levels; l++) sum += bytes / 4 ** l; return sum; };
  const wrap = (name: string, after: (...a: any[]) => void) => {
    const original = gl[name].bind(gl);
    gl[name] = (...a: any[]) => { const r = original(...a); after(...a); return r; };
  };
  wrap('texStorage2D', (target, levels, format, w, h) => {
    const cube = target === gl.TEXTURE_CUBE_MAP;
    set(cube ? gl.TEXTURE_BINDING_CUBE_MAP : gl.TEXTURE_BINDING_2D, mips(levels, w * h * (size.get(format) ?? 4)) * (cube ? 6 : 1));
  });
  wrap('texStorage3D', (target, levels, format, w, h, d) =>
    set(target === gl.TEXTURE_3D ? gl.TEXTURE_BINDING_3D : gl.TEXTURE_BINDING_2D_ARRAY, mips(levels, w * h * (size.get(format) ?? 4)) * d));
  wrap('texImage2D', (target, level, format, w, h) => {
    if (target === gl.TEXTURE_2D && level === 0 && typeof h === 'number') set(gl.TEXTURE_BINDING_2D, w * h * (size.get(format) ?? 4));
  });
  wrap('renderbufferStorage', (_t, format, w, h) => set(gl.RENDERBUFFER_BINDING, w * h * (size.get(format) ?? 4)));
  wrap('renderbufferStorageMultisample', (_t, samples, format, w, h) =>
    set(gl.RENDERBUFFER_BINDING, w * h * (size.get(format) ?? 4) * Math.max(1, samples)));
  wrap('deleteTexture', t => owned.delete(t));
  wrap('deleteRenderbuffer', t => owned.delete(t));

  renderer.info.autoReset = false;
  return {
    begin: () => renderer.info.reset(),
    kept: () => ({ textures: renderer.info.memory.textures, geometries: renderer.info.memory.geometries }),
    read: () => ({
      calls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      textureBytes: Math.round([...owned.values()].reduce((a, b) => a + b, 0)),
    }),
  };
}
