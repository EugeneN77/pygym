// Takes all five camera shots in all four weathers into out/shots/ and checks the budgets of the High preset, at the size at which an S24 Ultra draws it.
// Usage: node tests/browser/shots.cjs [weather[,weather]] [shot[,shot]]
const { mkdirSync } = require('node:fs');
const { join } = require('node:path');
const sharp = require('sharp');
const { open, check, finish, out } = require('./helpers.cjs');

const WEATHERS = (process.argv[2] || 'clear,overcast,floodlit,rain').split(',');
const SHOTS = (process.argv[3] || 'behindCarrier,closeUp,conversion,cornerFlag,establishing').split(',');
const LIMIT = { calls: 120, triangles: 600_000, textureBytes: 200 * 1024 * 1024 };

/** How much the brightest and the darkest turf within two metres of a player differ, and how strong its colour is. The player is in the middle of a mown band. */
async function turf(page) {
  await page.evaluate(() => { window.__tl27.hidePlayers(true); window.__tl27.shoot('behindCarrier'); }); const at = await page.evaluate(() => window.__tl27.turfAround(3, 2)), picture = await page.locator('#view').screenshot(); await page.evaluate(() => window.__tl27.hidePlayers(false));
  const { data, info: { width, height, channels } } = await sharp(picture).raw().toBuffer({ resolveWithObject: true }), light = []; let colour = 0;
  for (const [u, v] of at) {
    const x = Math.round(u * width), y = Math.round(v * height), sum = [0, 0, 0]; if (x < 6 || y < 6 || x > width - 7 || y > height - 7) continue;
    // Blades are finer than what this is about.
    for (let j = -5; j <= 5; j++) for (let i = -5; i <= 5; i++) for (let c = 0; c < 3; c++) sum[c] += data[((y + j) * width + x + i) * channels + c] / 121;
    light.push(sum[0] * 0.21 + sum[1] * 0.72 + sum[2] * 0.07); colour += (Math.max(...sum) - Math.min(...sum)) / Math.max(...sum);
  }
  return { spots: light.length, spread: 1 - Math.min(...light) / Math.max(...light), colour: colour / light.length };
}

/** Least share of the picture that its subject covers. */
const SUBJECT = { behindCarrier: 0.01, closeUp: 0.1, conversion: 0.004, cornerFlag: 0.004, establishing: 0.05 };
const SIZE = { width: 2550, height: 1176 };

/** All shots in some of the weathers, on a page of their own. */
async function weathers(list, folder, grass) {
  const { page, errors, go, close } = await open(SIZE);
  await go('?scene=shots');
  for (const weather of list) {
    await page.evaluate(w => window.__tl27.setUp(w, 'high'), weather);
    for (const shot of SHOTS) {
      const stats = await page.evaluate(s => window.__tl27.shoot(s), shot);
      await page.locator('#view').screenshot({ path: join(folder, `${weather}-${shot}.png`) });
      const over = Object.keys(LIMIT).filter(k => stats[k] > LIMIT[k]), covers = await page.evaluate(s => window.__tl27.subject(s), shot);
      check(`${weather} ${shot} is within budget`, over.length === 0,
        `${stats.calls} calls, ${stats.triangles} triangles, ${(stats.textureBytes / 1048576).toFixed(0)} MB${over.length ? `, too much: ${over}` : ''}`);
      check(`${weather} ${shot} shows what it is about`, covers > SUBJECT[shot], `${(covers * 100).toFixed(1)}% of the picture`);
      if (shot === 'behindCarrier') grass[weather] = await turf(page);
    }
  }
  check(`no console errors in ${list.join(' and ')}`, errors.length === 0, errors.slice(0, 3).join('\n'));
  await close();
}

(async () => {
  const folder = join(out, 'shots');
  mkdirSync(folder, { recursive: true });
  const grass = {}, half = Math.ceil(WEATHERS.length / 2);
  await Promise.all([WEATHERS.slice(0, half), WEATHERS.slice(half)].filter(l => l.length).map(l => weathers(l, folder, grass)));
  if (grass.overcast && grass.floodlit) {
    const f = g => `${(g.spread * 100).toFixed(0)}% apart, colour ${g.colour.toFixed(2)}, ${g.spots} spots`;
    check('under cloud no shadow has a hard edge', grass.overcast.spots > 60 && grass.overcast.spread < 0.35 && grass.overcast.spread < grass.floodlit.spread, `${f(grass.overcast)}; at night ${f(grass.floodlit)}`);
    check('and the turf is greener than at night', grass.overcast.colour > grass.floodlit.colour + 0.01);
  }
  // Performance draws a smaller picture as well.
  const SMALL = { width: 1186, height: 547 }, { page, errors, go, close } = await open(SMALL);
  await go('?scene=shots');
  if (process.argv.length < 3) {
    // Changing preset must hand all memory back, and a smaller picture must still fill the screen.
    const memory = [], triangles = [];
    for (let i = 0; i < 3; i++) for (const quality of ['performance', 'high']) {
      await page.setViewportSize(quality === 'high' ? SIZE : SMALL); await page.evaluate(q => window.__tl27.setUp('rain', q), quality);
      const stats = await page.evaluate(() => window.__tl27.shoot('behindCarrier', 5));
      memory.push(stats.textureBytes);
      triangles.push(stats.triangles);
      if (quality === 'performance' && i === 0) await page.locator('#view').screenshot({ path: join(folder, 'performance.png') });
    }
    check('the performance preset is much lighter', triangles[0] < triangles[1] * 0.6 && memory[0] < memory[1] * 0.7, `${triangles[0]} against ${triangles[1]} triangles`);
    check('changing preset frees all memory', memory[0] === memory[4] && memory[1] === memory[5], memory.map(b => (b / 1048576).toFixed(1)).join(', '));
    const corners = await page.evaluate(() => {
      window.__tl27.shoot('behindCarrier', 5, 0.6);
      const c = document.querySelector('#view'), gl = c.getContext('webgl2'), p = new Uint8Array(4);
      return [[5, 5], [c.width - 5, 5], [c.width - 5, c.height - 5]].map(([x, y]) => { gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, p); return p[0] + p[1] + p[2]; });
    });
    await page.locator('#view').screenshot({ path: join(folder, 'scaled.png') });
    check('a picture drawn at 60% fills the screen', corners.every(v => v > 12), corners.join(', '));
  }
  check('no console errors', errors.length === 0, errors.slice(0, 3).join('\n'));
  await close();
  finish();
})().catch(error => { console.error(String(error).slice(0, 2500)); process.exit(1); });
