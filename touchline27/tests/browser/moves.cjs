// Plays every move in the viewer and saves a five-picture strip of each into out/moves/ for a person to look at.
// Usage: node tests/browser/moves.cjs [move[,move]] [side|front|match]
const { mkdirSync } = require('node:fs');
const { join } = require('node:path');
const sharp = require('sharp');
const { open, check, finish, out } = require('./helpers.cjs');

const only = process.argv[2] && !process.argv[2].includes('/') ? process.argv[2].split(',') : null, view = process.argv[3]; // else the one that suits each move
const SIZE = { width: 420, height: 360 }, PICTURES = 5, WORKERS = 4;

/** Quarter speed, by its address, and on to the next with a key. */
async function byAddress() {
  const { page, errors, go, close } = await open(SIZE), run = (fn, arg) => page.evaluate(fn, arg);
  await go('?scene=moves&move=punt&view=front&speed=0.25');
  const told = () => run(() => document.querySelector('.label')?.textContent ?? '');
  check('a move opens by its address', /punt/.test(await told()) && /0\.25/.test(await told()), await told());
  const was = await run(() => [window.__tl27.time(), performance.now()]); await page.waitForTimeout(1500);
  const is = await run(() => [window.__tl27.time(), performance.now()]), rate = (is[0] - was[0]) / (is[1] - was[1]) * 1000;
  check('it plays by itself, no faster than asked', rate > 0.02 && rate < 0.3, rate.toFixed(3));
  await page.keyboard.press('ArrowRight'); check('the right arrow shows the next move', /dropKick/.test(await told()), await told());
  await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowLeft'); check('the left arrow goes back', /chip/.test(await told()), await told());
  await go('?scene=moves&move=nonsense'); check('an unknown name shows the first move and says so', /nonsense/.test(await told()), await told());
  check('no errors in the viewer', errors.length === 0, errors.slice(0, 2).join('\n'));
  await close();
}

async function strips(ids, folder) {
  const { page, errors, go, close } = await open(SIZE), run = (fn, arg) => page.evaluate(fn, arg);
  await go('?scene=moves');
  for (const id of ids) {
    const before = errors.length, pictures = [];
    let story;
    try { story = await run(([id, view]) => window.__tl27.show(id, view), [id, view]); } catch (error) { check(id, false, String(error).slice(0, 300)); continue; }
    for (let k = 0, now = 0; k < PICTURES; k++) {
      const at = story.from + (story.seconds - story.from) * (k + 0.5) / PICTURES;
      await run(d => { window.__tl27.advance(d); window.__tl27.draw(); }, at - now); now = at;
      pictures.push(await page.locator('#view').screenshot());
    }
    await sharp({ create: { width: SIZE.width * PICTURES, height: SIZE.height, channels: 3, background: '#fff' } })
      .composite(pictures.map((input, i) => ({ input, left: i * SIZE.width, top: 0 }))).jpeg({ quality: 88 }).toFile(join(folder, `${id}.jpg`));
    const seen = await run(() => window.__tl27.onScreen());
    check(id, errors.length === before && seen, seen ? errors.slice(before, before + 2).join('\n') : 'somebody is out of the picture');
  }
  await close();
}

(async () => {
  const folder = join(out, 'moves'); mkdirSync(folder, { recursive: true });
  const { page, go, close } = await open(SIZE); await go('?scene=moves');
  const all = await page.evaluate(() => window.__tl27.ids?.() ?? []); await close();
  check('the viewer knows all 71 moves', all.length === 71, String(all.length));
  const ids = only ?? all;
  await Promise.all(Array.from({ length: WORKERS }, (_, w) => strips(ids.filter((_, i) => i % WORKERS === w), folder)));
  if (!only) await byAddress();
  finish();
})().catch(error => { console.error(String(error).slice(0, 2500)); process.exit(1); });
