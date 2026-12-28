// A whole match of 14 minutes on High in the rain, every step of it worked out and a picture drawn every five seconds: what it draws, what it keeps, and what goes wrong.
// Usage: node tests/browser/match.cjs [folder to serve]
const { open, check, finish } = require('./helpers.cjs');

const MB = 1048576, LIMIT = { calls: 120, triangles: 600_000, grows: 20 * MB };

(async () => {
  const { page, errors, go, close } = await open({ width: 891, height: 411, phone: 3120 }), cdp = await page.context().newCDPSession(page);
  await page.addInitScript(() => { localStorage.tl27 = JSON.stringify({ minutes: 14, weather: 'rain', quality: 'high', difficulty: 'medium' }); });
  /** Script memory that is still in use once the rubbish is out. */
  const memory = async () => { await cdp.send('HeapProfiler.collectGarbage'); return (await cdp.send('Runtime.getHeapUsage')).usedSize; };
  // How much is drawn does not depend on the size of the picture. What textures take does, and shots.cjs looks at that.
  await go('?still=1&auto=1&seed=11&stats=1&pixels=40000'); await page.click('.ball');
  await page.evaluate(() => {
    const { play, advance, draw, stats } = window.__tl27, { state } = play.session.match, { view } = play.picture, most = window.most = { calls: 0, triangles: 0, textures: [], pictures: 0, tackles: 0, coarse: [], falls: 0 };
    let clock = 0, tackle = -1;
    /** One second. False once the match is over. */
    window.play = () => {
      for (let i = 0; i < 60; i++) {
        advance(1); const { hold } = state;
        // Half a second into a tackle that is close enough to look at.
        if (hold) { if (++tackle === 30) { const { position } = view.camera, a = state.players[hold.carrier], far = Math.hypot(a.x - position.x, position.y - 1, a.z - position.z); if (far < 25) { most.tackles++; const near = [hold.carrier, hold.tackler].filter(k => view.players.shown[k] === 0).length; if (near < 2) most.coarse.push(`${near} at ${state.time.toFixed(1)} s from ${far.toFixed(0)} m`); } } } else tackle = -1;
      }
      if (++clock % 5 === 0) { stats.begin(); draw(); const s = stats.read(); most.calls = Math.max(most.calls, s.calls); most.triangles = Math.max(most.triangles, s.triangles); most.textures.push(s.textureBytes); most.pictures++; }
      return state.phase !== 'fullTime';
    };
  });
  const run = seconds => page.evaluate(n => { for (let i = 0; i < n; i++) if (!window.play()) return false; return true; }, seconds);
  await run(60); const early = await memory(); let on = true; while (on) on = await run(60);
  const late = await memory(), most = await page.evaluate(() => window.most), { time, score } = await page.evaluate(() => { const { state } = window.__tl27.play.session.match; return { time: state.time / 60, score: state.score.join('-') }; });
  check('the match is played to the end', time > 14, `${time.toFixed(1)} minutes, ${score}, ${most.pictures} pictures`);
  check('draw calls', most.calls <= LIMIT.calls, `${most.calls} of ${LIMIT.calls}`);
  check('triangles', most.triangles <= LIMIT.triangles, `${most.triangles} of ${LIMIT.triangles}`);
  // A hairstyle's own go up when it is first seen.
  const half = most.textures.length >> 1, top = list => Math.max(...list); check('no texture is left behind', top(most.textures) === top(most.textures.slice(0, half)), `${(top(most.textures.slice(0, half)) / MB).toFixed(1)} MB in the first half, ${(top(most.textures) / MB).toFixed(1)} at most`);
  check('script memory stays as it is', late - early < LIMIT.grows, `${(early / MB).toFixed(1)} MB after a minute, ${(late / MB).toFixed(1)} at the end`);
  check('both players of a tackle near the camera are drawn in full detail', most.tackles > 20 && most.coarse.length === 0, `${most.tackles} tackles${most.coarse.length ? `, ${most.coarse.length} coarse: ${most.coarse.slice(0, 4).join('; ')}` : ''}`);
  check('nothing went wrong on the way', errors.length === 0 && (await page.evaluate(() => window.__tl27.failed)) === undefined, errors.slice(0, 3).join('\n'));
  await close(); finish();
})().catch(error => { console.error(String(error).slice(0, 2500)); process.exit(1); });
