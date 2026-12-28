import type { DeviceInfo } from './report';

export const MESSAGES = {
  old: "This phone's web component is too old. Update Android System WebView in the Play Store, then try again.",
  lost: 'The graphics were reset. Tap to restart.',
  lostMatch: 'The graphics were reset. Tap to continue.',
  copied: 'Copied',
  copy: 'Press and hold to copy.',
};

/** What there is to know about this phone before anything has been drawn. */
export function describePhone(): DeviceInfo {
  const long = Math.max(screen.width, screen.height), short = Math.min(screen.width, screen.height);
  return {
    gpu: 'unknown graphics chip', browser: /Chrome\/([\d.]+)/.exec(navigator.userAgent)?.[0].replace('/', ' ').replace(/(\.0)+$/, '') ?? 'unknown browser',
    screen: `${Math.round(long * devicePixelRatio)} × ${Math.round(short * devicePixelRatio)}`, refreshHz: 0, loadMs: 0, faults: [], notes: [],
  };
}
/** Why Android closed the page before this one, if it did. */
export const CLOSED: Record<string, string> = { crash: 'Android closed the page because it crashed.', memory: 'Android closed the page to free memory.' };
export function gpuName(gl: WebGLRenderingContext | WebGL2RenderingContext): string { const chip = gl.getExtension('WEBGL_debug_renderer_info'); return String(gl.getParameter(chip ? chip.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); }

/** A message for the player if this phone cannot run the game, or null. */
export function checkSupport(): string | null {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2');
  // Light is added up in colours brighter than white, which needs one of these.
  const fine = gl && (gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
  gl?.getExtension('WEBGL_lose_context')?.loseContext(); // phones allow only a few at a time
  return fine ? null : MESSAGES.old;
}

/** What the phone's graphics driver has against a shader, with the line it points at. */
export function describeShaderError(gl: WebGLRenderingContext | WebGL2RenderingContext, program: WebGLProgram, vertex: WebGLShader, fragment: WebGLShader): string {
  for (const [kind, shader] of [['Vertex', vertex], ['Fragment', fragment]] as const) {
    if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) continue;
    const said = (gl.getShaderInfoLog(shader) ?? '').trim().slice(0, 400), at = /\d+:(\d+)/.exec(said);
    const line = at ? (gl.getShaderSource(shader) ?? '').split('\n')[Number(at[1]) - 1]?.trim().slice(0, 200) : undefined;
    return `${kind} shader: ${said}${line ? ` | ${line}` : ''}`;
  }
  return `Two shaders do not fit together: ${(gl.getProgramInfoLog(program) ?? '').trim().slice(0, 400)}`;
}

/** Copies text, trying the old way when the new one is refused. Returns whether it worked. */
export async function copyText(text: string, box: HTMLTextAreaElement): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* WebView often refuses this */ }
  box.focus(); box.select(); box.setSelectionRange(0, text.length);
  try { return document.execCommand('copy'); } catch { return false; }
}

/** Refreshes per second, measured over half a second of empty frames. */
export async function measureRefresh(): Promise<number> {
  const times: number[] = [];
  await new Promise<void>(resolve => {
    const tick = (t: number) => { times.push(t); if (times.length < 60 && t - times[0] < 500) requestAnimationFrame(tick); else resolve(); };
    requestAnimationFrame(tick);
  });
  const gaps = times.slice(1).map((t, i) => t - times[i]).sort((a, b) => a - b), middle = gaps[gaps.length >> 1] || 1000 / 60;
  const rate = 1000 / middle;
  return [60, 90, 120, 144].find(r => Math.abs(r - rate) < r * 0.08) ?? Math.round(rate);
}

/** Times the graphics chip, where the phone allows it. Results arrive a few frames late. */
export class GpuTimer {
  private readonly timer: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null;
  private readonly waiting: WebGLQuery[] = [];
  private readonly free: WebGLQuery[] = [];
  private open = false;
  private latest: number | null = null;

  constructor(private readonly gl: WebGL2RenderingContext) { this.timer = gl.getExtension('EXT_disjoint_timer_query_webgl2'); }

  begin(): void {
    if (!this.timer || this.waiting.length > 8) return;
    const query = this.free.pop() ?? this.gl.createQuery();
    if (!query) return;
    this.gl.beginQuery(this.timer.TIME_ELAPSED_EXT, query); this.waiting.push(query); this.open = true;
  }

  end(): void { if (this.timer && this.open) { this.gl.endQuery(this.timer.TIME_ELAPSED_EXT); this.open = false; } }

  /** Milliseconds for the last frame that is known, or null. */
  read(): number | null {
    const { gl, timer, waiting } = this;
    if (!timer) return null;
    const unsure = gl.getParameter(timer.GPU_DISJOINT_EXT);
    while (waiting.length && gl.getQueryParameter(waiting[0], gl.QUERY_RESULT_AVAILABLE)) {
      const query = waiting.shift()!;
      if (!unsure) this.latest = gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6;
      this.free.push(query);
    }
    return this.latest;
  }
}
