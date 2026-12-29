// Thirty players: draw calls, triangles, and proof that every one is on screen.
const { open, check, finish, out } = require('./helpers.cjs');
const sharp = require('sharp');

const raw = png => sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });

(async () => {
  const { page, errors, go, close } = await open();
  await go('?scene=players&count=30');
  const run = (fn, arg) => page.evaluate(fn, arg);

  await run(() => window.__tl27.step(60));
  const png = await page.locator('#view').screenshot({ path: `${out}/players.png` });
  const steady = await run(() => window.__tl27.stats());
  const boxes = await run(() => window.__tl27.boxes());
  await run(() => { window.__tl27.show(false); window.__tl27.step(0); });
  const { data: empty, info } = await raw(await page.locator('#view').screenshot());
  const hidden = await run(() => window.__tl27.stats());
  const { data } = await raw(png);
  await run(() => window.__tl27.show(true));

  const all = steady.calls - hidden.calls;
  check('draw calls for 30 bodies with shadows', all - steady.hair <= 8, all - steady.hair);
  check('one draw call for each hairstyle at each of two distances, at most', steady.hair > 0 && steady.hair <= 22, steady.hair);
  const near = await run(() => window.__tl27.triangles());
  check('player triangles before shadows', near <= 180_000, near);
  check('thirty boxes', boxes.length === 30, boxes.length);
  const missing = boxes.filter(b => {
    let changed = 0, all = 0;
    for (let y = Math.max(0, b.top | 0); y < Math.min(info.height, b.bottom); y++) {
      for (let x = Math.max(0, b.left | 0); x < Math.min(info.width, b.right); x++) {
        const o = (y * info.width + x) * 3;
        all++;
        if (Math.abs(data[o] - empty[o]) + Math.abs(data[o + 1] - empty[o + 1]) + Math.abs(data[o + 2] - empty[o + 2]) > 24) changed++;
      }
    }
    return !(changed / all > 0.12);
  });
  check('every player is drawn where the simulation says', missing.length === 0, missing.length ? JSON.stringify(missing) : '');

  // Walk the camera through the group so that many players change detail, and look for the busiest frame.
  const peak = await run(() => window.__tl27.sweep());
  check('draw calls for bodies while detail cross-fades', peak.bodies - hidden.calls <= 12, peak.bodies - hidden.calls);
  check('draw calls for everything while detail cross-fades', peak.calls - hidden.calls <= 34, peak.calls - hidden.calls);
  check('some players did change detail', peak.fades > 5, peak.fades);
  check('players are shaded smoothly', await run(() => window.__tl27.smooth()));
  check('no console errors', errors.length === 0, errors.join('\n'));
  await close();
  finish();
})().catch(e => { console.error(e); process.exit(1); });
