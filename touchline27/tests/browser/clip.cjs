// Records out/match.mp4 (match camera, 8 s) and out/stride.mp4 (jog to run from the side, at a quarter of the speed).
// Several browsers share the work. Each steps through the whole scene but draws only its own part.
// Usage: node tests/browser/clip.cjs [match|stride] [seconds]
const { mkdirSync, rmSync, writeFileSync } = require('node:fs');
const { execFileSync } = require('node:child_process');
const { join } = require('node:path');
const { open, check, finish, out } = require('./helpers.cjs');

const CLIPS = {
  match: { fps: 60, dt: 1 / 60, before: 40, set: () => window.__tl27.match('floodlit', 'behindCarrier') },
  stride: { fps: 60, dt: 1 / 240, before: 30, set: s => window.__tl27.side('clear', s / 4) },
};
const names = process.argv[2] ? [process.argv[2]] : Object.keys(CLIPS), seconds = Number(process.argv[3] || 8), WORKERS = 4;

async function record(name) {
  const clip = CLIPS[name], folder = join(out, `frames-${name}`), total = Math.round(seconds * clip.fps), part = Math.ceil(total / WORKERS);
  rmSync(folder, { recursive: true, force: true }); mkdirSync(folder, { recursive: true });
  const problems = await Promise.all(Array.from({ length: WORKERS }, async (_, w) => {
    const { page, errors, go, close } = await open({ width: 1280, height: 720 });
    await go('?scene=clip');
    await page.evaluate(clip.set, seconds);
    await page.evaluate(([n, dt]) => window.__tl27.advance(n, dt), [clip.before + w * part, clip.dt]);
    for (let i = w * part; i < Math.min(total, (w + 1) * part); i++) {
      const url = await page.evaluate(dt => { window.__tl27.advance(1, dt); return window.__tl27.picture(); }, clip.dt);
      writeFileSync(join(folder, `${String(i).padStart(4, '0')}.jpg`), Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'));
    }
    await close();
    return errors;
  }));
  const file = join(out, `${name}.mp4`);
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-framerate', String(clip.fps), '-i', join(folder, '%04d.jpg'), '-c:v', 'libx264', '-crf', '19', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', file]);
  check(`${name}.mp4 recorded without errors`, problems.flat().length === 0, problems.flat().slice(0, 2).join('\n'));
}

(async () => { for (const name of names) await record(name); finish(); })()
  .catch(error => { console.error(String(error).slice(0, 2500)); process.exit(1); });
