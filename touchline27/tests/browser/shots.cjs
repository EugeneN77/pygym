// Takes all five camera shots in all three weathers into out/shots/ and checks the budgets of the High preset.
// Usage: node tests/browser/shots.cjs [weather[,weather]] [shot[,shot]]
const { mkdirSync } = require('node:fs');
const { join } = require('node:path');
const { open, check, finish, out } = require('./helpers.cjs');

const WEATHERS = (process.argv[2] || 'clear,floodlit,rain').split(',');
const SHOTS = (process.argv[3] || 'behindCarrier,closeUp,conversion,cornerFlag,establishing').split(',');
const LIMIT = { calls: 120, triangles: 600_000, textureBytes: 200 * 1024 * 1024 };

(async () => {
  const folder = join(out, 'shots');
  mkdirSync(folder, { recursive: true });
  const { page, errors, go, close } = await open({ width: 1920, height: 1080 });
  await go('?scene=shots');
  for (const weather of WEATHERS) {
    await page.evaluate(w => window.__tl27.setUp(w, 'high'), weather);
    for (const shot of SHOTS) {
      const stats = await page.evaluate(s => window.__tl27.shoot(s), shot);
      await page.locator('#view').screenshot({ path: join(folder, `${weather}-${shot}.png`) });
      const over = Object.keys(LIMIT).filter(k => stats[k] > LIMIT[k]);
      check(`${weather} ${shot} is within budget`, over.length === 0,
        `${stats.calls} calls, ${stats.triangles} triangles, ${(stats.textureBytes / 1048576).toFixed(0)} MB${over.length ? `, too much: ${over}` : ''}`);
    }
  }
  if (process.argv.length < 3) {
    // Changing preset must hand all memory back, and a smaller picture must still fill the screen.
    const memory = [], triangles = [];
    for (let i = 0; i < 3; i++) for (const quality of ['performance', 'high']) {
      await page.evaluate(q => window.__tl27.setUp('rain', q), quality);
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
