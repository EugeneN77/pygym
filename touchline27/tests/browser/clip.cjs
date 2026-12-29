// Records out/match.mp4 (match camera, 8 s) and out/stride.mp4 (jog to run from the side, at a quarter of the speed).
// node tests/browser/clip.cjs game [seconds] [seed] [from second] [pictures a second] [weather] [format] [us them] films the app itself, with its display, while the computer plays both sides.
// With --set movement: the four films of src/dev/films.ts, for judging how players move.
// Several browsers share the work. Each steps through the whole scene but draws only its own part.
// Usage: node tests/browser/clip.cjs [match|stride] [seconds], node tests/browser/clip.cjs play [seconds] [seed] [from second] for a real match, or node tests/browser/clip.cjs --set movement [film]
const { mkdirSync, rmSync, writeFileSync } = require('node:fs');
const { execFileSync } = require('node:child_process');
const { join } = require('node:path');
const { open, check, finish, out, startMatch } = require('./helpers.cjs');

/** `rate` is how fast time passes. These know for themselves how long they are. */
const film = (name, fps, rate) => ({ fps, dt: rate / fps, before: 0, own: true, set: `window.__tl27.movement('${name}', ${rate / fps})` });
const CLIPS = {
  match: { fps: 60, dt: 1 / 60, before: 40, set: () => window.__tl27.match('floodlit', 'behindCarrier') },
  play: { fps: 60, dt: 1 / 60, before: 0, set: () => window.__tl27.play(1, 0) },
  sprint: film('sprint', 60, 1), passKick: film('passKick', 60, 1), tackles: film('tackles', 60, 1), getUps: film('getUps', 30, 0.25),
  stride: { fps: 60, dt: 1 / 240, before: 30, set: s => window.__tl27.side('clear', s / 4) },
};
const [first, second, third] = process.argv.slice(2), movement = first === '--set';
if (movement && second !== 'movement') throw new Error(`No set called ${second}.`);
if (first === 'play') CLIPS.play.set = `window.__tl27.play(${Number(third) || 1}, ${Number(process.argv[5]) || 0})`;
const names = movement ? [third].filter(Boolean).concat(third ? [] : Object.keys(CLIPS).filter(n => CLIPS[n].own)) : first ? [first] : ['match', 'stride'], seconds = Number((!movement && second) || 8), WORKERS = 4;

/** The app as it is on a phone, and one match in it, a minute of Sevens or five of Fifteens. Its steps are fixed, so every browser sees the same match. */
const GAME = { width: 891, height: 411, phone: 1782 };
async function game([seconds = 8, seed = 3, from = 0, fps = 60, weather = 'floodlit', format = 'sevens', us, them]) {
  const folder = join(out, 'frames-game'), total = Math.round(seconds * fps), each = 60 / fps, part = Math.ceil(total / WORKERS);
  rmSync(folder, { recursive: true, force: true }); mkdirSync(folder, { recursive: true });
  const problems = await Promise.all(Array.from({ length: WORKERS }, async (_, w) => {
    const { page, errors, go, close } = await open(GAME);
    await page.addInitScript(keep => { localStorage.tl27 = keep; }, JSON.stringify({ format, minutes: 1, minutesXV: 5, weather, quality: 'high', ...(us ? { nation: us, against: them } : {}) }));
    await go(`?still=1&auto=1&seed=${seed}`); await page.waitForFunction(() => window.__tl27.settled(), null, { timeout: 60_000 }); await startMatch(page);
    await page.evaluate(n => window.__tl27.advance(n), Math.round(from * 60) + w * part * each);
    for (let i = w * part; i < Math.min(total, (w + 1) * part); i++) {
      await page.evaluate(n => { window.__tl27.advance(n); window.__tl27.draw(); }, each);
      await page.screenshot({ path: join(folder, `${String(i).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 92 });
    }
    await close();
    return errors;
  }));
  encode(folder, fps, 'game', problems);
}

function encode(folder, fps, name, problems) {
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-framerate', String(fps), '-i', join(folder, '%04d.jpg'), '-c:v', 'libx264', '-crf', '19', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', join(out, `${name}.mp4`)]);
  check(`${name}.mp4 recorded without errors`, problems.flat().length === 0, problems.flat().slice(0, 2).join('\n'));
}

async function record(name) {
  const clip = CLIPS[name], folder = join(out, `frames-${name}`);
  rmSync(folder, { recursive: true, force: true }); mkdirSync(folder, { recursive: true });
  const problems = await Promise.all(Array.from({ length: WORKERS }, async (_, w) => {
    const { page, errors, go, close } = await open({ width: 1280, height: 720 });
    await go('?scene=clip');
    const own = await page.evaluate(clip.set, seconds), total = clip.own ? own : Math.round(seconds * clip.fps), part = Math.ceil(total / WORKERS);
    await page.evaluate(([n, dt]) => window.__tl27.advance(n, dt), [clip.before + w * part, clip.dt]);
    for (let i = w * part; i < Math.min(total, (w + 1) * part); i++) {
      const url = await page.evaluate(dt => { window.__tl27.advance(1, dt); return window.__tl27.picture(); }, clip.dt);
      writeFileSync(join(folder, `${String(i).padStart(4, '0')}.jpg`), Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'));
    }
    await close();
    return errors;
  }));
  encode(folder, clip.fps, name, problems);
}

(async () => { if (first === 'game') await game(process.argv.slice(3).map(v => (Number.isNaN(Number(v)) ? v : Number(v)))); else for (const name of names) await record(name); finish(); })()
  .catch(error => { console.error(String(error).slice(0, 2500)); process.exit(1); });
