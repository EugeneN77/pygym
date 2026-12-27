// Saves close-ups of all six builds in both kits, dry and wet, for a person to look at.
const { open, check, finish, out } = require('./helpers.cjs');

(async () => {
  const { page, errors, go, close } = await open({ width: 1500, height: 560 });
  await go('?scene=lineup');
  const shoot = name => page.locator('#view').screenshot({ path: `${out}/${name}.png` });
  for (const [team, name] of [[0, 'rsa'], [1, 'nzl']]) {
    for (const [view, heading] of [['front', Math.PI], ['back', 0], ['side', Math.PI / 2]]) {
      for (const wet of view === 'back' ? [0, 1] : [0]) {
        await page.evaluate(v => { window.__tl27.pose(...v); window.__tl27.view(0, 1.25, 9.5, 0, 1.02, 13.2); }, [team, heading, wet]);
        await shoot(`kit-${name}-${view}${wet ? '-wet' : ''}`);
      }
    }
  }
  await page.evaluate(() => { window.__tl27.pose(0, Math.PI - 0.25, 0); window.__tl27.view(0, 1.75, 9.5, 0, 1.72, 13.2 * 0.34); });
  await page.setViewportSize({ width: 1500, height: 560 });
  for (const i of [0, 1, 2, 3, 4, 5]) {
    const x = (i - 2.5) * 1.05;
    await page.evaluate(x => window.__tl27.view(x + 0.15, 1.72, 4, x, 1.68, 8.5), x);
    await shoot(`face-${i}`);
  }
  check('no console errors', errors.length === 0, errors.join('\n'));
  await close();
  finish();
})().catch(e => { console.error(e); process.exit(1); });
