// Saves close-ups of all six builds in both kits, dry and wet, and of everybody in one match, for a person to look at.
const sharp = require('sharp');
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
  for (const [view, heading] of [['front', Math.PI], ['side', Math.PI / 2], ['back', 0]]) {
    await page.evaluate(h => { window.__tl27.match(3, h); window.__tl27.view(0, 1.1, 30, 0, 1.0, 5.6); }, heading);
    await shoot(`match-${view}`);
  }
  // Whatever a look says must be there to see, and only where it belongs: how much of the picture changes, in the upper and the lower half.
  await page.evaluate(() => { window.__tl27.match(3, Math.PI); window.__tl27.dress({ head: 0, skin: 5, hair: 0, beard: 0, cap: false, bald: false, strap: 0, boots: 0, socks: 0 }); });
  const look = async (top, bottom, change) => {
    await page.evaluate(([t, b]) => window.__tl27.view(0, (t + b) / 2, 30, 0, (t + b) / 2, 2 * Math.atan((t - b) / 60) * 180 / Math.PI), [top, bottom]);
    const pixels = async c => { await page.evaluate(c => window.__tl27.dress(c), c); return sharp(await page.locator('#view').screenshot()).removeAlpha().raw().toBuffer(); };
    const same = { head: 0, hair: 0, beard: 0, cap: false, bald: false, strap: 0, boots: 0, socks: 0 }, a = await pixels(same), b = await pixels({ ...same, ...change });
    let n = 0; for (let i = 0; i < a.length; i += 3) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 24) n++;
    return n / (a.length / 3) * 1000;
  };
  for (const [name, change, high] of [...Array.from({ length: 7 }, (_, i) => [`head ${i + 1}`, { head: i + 1 }, true]), ...Array.from({ length: 9 }, (_, i) => [`hairstyle ${i + 1}`, { hair: i + 1 }, true]), ['beard', { beard: 3 }, true], ['scrum cap', { cap: true }, true],
    ['shaved head', { bald: true }, true], ['tape on knees and thighs', { strap: 6 }, false], ['boots', { boots: 2 }, false], ['socks', { socks: 1 }, false]]) {
    const above = await look(2.05, 1.45, change), below = await look(0.85, 0, change), [here, there] = high ? [above, below] : [below, above];
    check(`${name} is there to see`, here > 1 && there < 0.05, `${here.toFixed(1)} and ${there.toFixed(1)} in a thousand`);
  }
  // The six skin tones, each lighter than the one before. Only the skin differs between the pictures.
  const bright = []; for (const skin of [0, 1, 2, 3, 4, 5]) { await page.evaluate(skin => window.__tl27.dress({ skin }), skin); const { channels } = await sharp(await page.locator('#view').screenshot()).removeAlpha().stats(); bright.push(channels.reduce((sum, c) => sum + c.mean, 0) / 3); }
  check('six skin tones, each lighter than the one before', bright.every((b, i) => i === 0 || b > bright[i - 1] + 0.15), bright.map(b => b.toFixed(2)).join(' '));
  // Ten matches between other countries: plain, hooped and striped shirts, and sides that had to change.
  const pairs = [['FRA', 'ENG'], ['ARG', 'URU'], ['JPN', 'GEO'], ['WAL', 'TGA'], ['FIJ', 'SAM'], ['IRE', 'ZIM'], ['UGA', 'KEN'], ['PAR', 'BRA'], ['CRO', 'POL'], ['GRE', 'VAN']];
  for (const [us, them] of pairs) for (const [view, heading] of [['front', Math.PI], ['back', 0]]) {
    await page.evaluate(([h, us, them]) => { window.__tl27.match(3, h, 0, null, us, them); window.__tl27.view(0, 1.1, 30, 0, 1.0, 5.6); }, [heading, us, them]); await shoot(`nations-${us}-${them}-${view}`);
  }
  check('no console errors', errors.length === 0, errors.join('\n'));
  await close();
  finish();
})().catch(e => { console.error(e); process.exit(1); });
