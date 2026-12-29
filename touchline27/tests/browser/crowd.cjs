// The stands: what a try does to them, where first, and that they settle again. Saves pictures for a person to look at.
const sharp = require('sharp');
const { open, check, finish, out } = require('./helpers.cjs');

(async () => {
  const { page, errors, go, close } = await open({ width: 960, height: 480 });
  await go('?scene=world');
  const view = async (place, at, name) => {
    const stats = await page.evaluate(([v, t]) => window.__tl27.view(...v, 40, 0, 0.12, t), [place, at]), png = await page.locator('#view').screenshot(name ? { path: `${out}/crowd-${name}.png` } : {});
    return { stats, data: await sharp(png).removeAlpha().raw().toBuffer() };
  };
  const moved = (a, b) => { let n = 0; for (let i = 0; i < a.data.length; i += 3) if (Math.abs(a.data[i] - b.data[i]) + Math.abs(a.data[i + 1] - b.data[i + 1]) + Math.abs(a.data[i + 2] - b.data[i + 2]) > 60) n++; return n / (a.data.length / 3); };
  // The stand beside the try, and the one at the other end of the pitch from close by.
  const beside = [20, 3, -40, 60, 6, -48], away = [0, 4, 40, 0, 8, 90];
  const calmHere = await view(beside, 0.8, 'calm'), calmThere = await view(away, 0.8);
  check('the crowd and its flags are cheap', calmHere.stats.calls <= 9, `${calmHere.stats.calls} calls, ${calmHere.stats.triangles} triangles`);
  await page.evaluate(() => window.__tl27.react('try', 30, -50, 0));
  const here = moved(calmHere, await view(beside, 0.8)), there = moved(calmThere, await view(away, 0.8));
  check('people beside the try are up first', here > 0.08 && there < here / 4, `${here.toFixed(3)} against ${there.toFixed(3)} after 0.8 s`);
  const besideLate = await view(beside, 3.2, 'try'), awayLate = await view(away, 3.6, 'try-away'), quietThere = await view(away, 12.4);
  check('it goes all the way round', moved(quietThere, awayLate) > 0.08, moved(quietThere, awayLate).toFixed(3));
  const settled = await view(beside, 14, 'settled'); await go('?scene=world'); const never = await view(beside, 14);
  check('afterwards the stands are as they would have been', moved(settled, never) < 0.002, moved(settled, never).toFixed(4));
  check('a cheering stand looks nothing like a calm one', moved(besideLate, never) > 0.1, moved(besideLate, never).toFixed(3));
  check('no console errors', errors.length === 0, errors.join('\n').slice(0, 800));
  await close();
  finish();
})();
