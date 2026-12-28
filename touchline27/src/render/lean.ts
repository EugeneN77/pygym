import type { WebGLRenderer, WebGLRenderTarget } from 'three';

type Kept = Record<string, any>;
/** What three.js holds for a target, and the target bound while `change` is at it. */
function within(renderer: WebGLRenderer, target: WebGLRenderTarget, change: (gl: WebGL2RenderingContext, held: Kept, texture: Kept) => void): void {
  renderer.initRenderTarget(target);
  const gl = renderer.getContext() as WebGL2RenderingContext, held = renderer.properties.get(target) as Kept, texture = renderer.properties.get(target.texture) as Kept;
  renderer.state.bindFramebuffer(gl.FRAMEBUFFER, held.__webglFramebuffer); change(gl, held, texture); renderer.state.bindFramebuffer(gl.FRAMEBUFFER, null as unknown as WebGLFramebuffer);
}

/** A target with smoothed edges gets two depth buffers, and only the smoothed one is ever used. At the size of a phone the other takes 11 MB. Call it after every change of size. */
export function dropSpareDepth(renderer: WebGLRenderer, target: WebGLRenderTarget): void {
  if (!target.samples) return;
  within(renderer, target, (gl, held) => {
    if (!held.__webglDepthbuffer) return;
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, null); gl.deleteRenderbuffer(held.__webglDepthbuffer); held.__webglDepthbuffer = undefined;
  });
}

/** A shadow is nothing but depth, but every target has a colour as well: 4 MB each. */
export function dropColour(renderer: WebGLRenderer, target: WebGLRenderTarget): void {
  within(renderer, target, (gl, _, texture) => {
    if (!texture.__webglTexture) return;
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, null, 0); gl.deleteTexture(texture.__webglTexture); texture.__webglTexture = undefined;
  });
}
