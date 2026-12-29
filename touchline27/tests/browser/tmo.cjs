// The TMO on the display: what it shows, and what one can do in the middle of it. Usage: node tests/browser/tmo.cjs
const { join } = require('node:path');
const { open, check, finish, looking, out } = require('./helpers.cjs');

const LIMIT = { calls: 120, triangles: 600_000 };
/** Plays a match until the first review of this kind begins, and draws only the last few seconds. Returns when it is, or -1. With `keys` somebody only taps Space now and then, and so the controls are free for the check. */
async function near(page, go, { seed, kind = '', upheld = null, keys = false }, query = '') {
  // First to know when, then again to be there: what the replay shows has to be filmed.
  let from = 1e9;
  for (const last of [false, true]) {
    await go(`?still=1${keys ? '' : '&auto=1'}&stats=1&seed=${seed}${query}`); await page.click('.ball');
    const when = await page.evaluate(({ from, kind, upheld, keys }) => {
      const { advance, play } = window.__tl27, { picture, session } = play, { frame } = picture, s = session.match.state, space = type => { if (keys) dispatchEvent(new KeyboardEvent(type, { code: 'Space' })); }; picture.frame = () => {};
      try { for (let i = 0; i < 60 * 900 && s.phase !== 'fullTime'; i++) { if (s.time >= from) picture.frame = frame; const was = s.review; if (i % 40 === 0) space('keydown'); if (i % 40 === 5) space('keyup'); advance(1); if (s.review && s.review !== was && (!kind || s.review.what === kind) && (upheld === null || s.review.upheld === upheld)) return s.time; } return -1; } finally { space('keyup'); picture.frame = frame; }
    }, { from, kind, upheld, keys });
    if (last || when < 0) return when; from = when - 5;
  }
}
/** What the strip shows now, next to what the match says. */
const strip = page => page.evaluate(() => {
  window.__tl27.draw(); const tmo = document.querySelector('.tmo'), s = window.__tl27.play.session.match.state, shown = !tmo.hidden && getComputedStyle(tmo).visibility === 'visible', at = q => tmo.querySelector(q);
  return { shown, part: shown ? tmo.dataset.part : '', framed: shown && tmo.hasAttribute('data-framed'), title: at('.asks b').textContent, more: at('.asks span').textContent, side: at('.asks em').textContent, angle: at('.reel span').textContent, speed: at('.reel span + span').textContent, head: parseFloat(at('.scrub i').style.left), phase: s.phase, told: !!s.review?.told, asks: !!s.review, time: s.review?.time ?? -1, replaying: window.__tl27.play.picture.replaying };
});
/** Goes on until this is true of the review, and at most half a minute. */
const until = (page, what, value) => page.evaluate(({ what, value }) => { const { advance, play } = window.__tl27, s = play.session.match.state; for (let i = 0; i < 1800; i++) { const r = s.review; if (what === 'time' ? r && r.time >= value : what === 'over' ? !r && document.querySelector('.tmo').hidden : false) return true; advance(1); } return false; }, { what, value });
const kept = { minutes: 2, minutesXV: 5, quality: 'performance', nation: 'RSA', against: 'NZL' };

/** One whole review at this size: every question, both answers. */
async function watch(name, size, format, found) {
  const { page, errors, go, close } = await open(size); await looking(page); await page.addInitScript(s => { localStorage.tl27 = JSON.stringify(s); }, { ...kept, format, quality: 'high' });
  let when = -1; for (let seed = found.seed; seed < found.seed + 6 && when < 0; seed++) when = await near(page, go, { ...found, seed }, '&pixels=40000'); check(`${name}: there is a review`, when > 0); if (when < 0) return close();
  const looks = await page.evaluate(() => {
    const { play, advance, draw, stats } = window.__tl27, s = play.session.match.state, list = [], tmo = document.querySelector('.tmo'); let after = 0, n = 0;
    while (after < 8 && list.length < 400) {
      advance(6); const l = window.look(), box = e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }, cut = [...tmo.querySelectorAll('.asks > *, .reel > span')].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent), strip = tmo.hidden ? null : box(tmo.querySelector('.ruling'));
      let cost = null; if (n++ % 5 === 0) { stats.begin(); draw(); const { calls, triangles } = stats.read(); cost = { calls, triangles }; }
      const plate = document.querySelector('.hud .plate'); list.push({ part: tmo.hidden ? '' : tmo.dataset.part, speed: tmo.querySelector('.reel span + span').textContent, angle: tmo.querySelector('.reel span').textContent, overlaps: l.overlaps, cut, strip, inside: !strip || strip[0] >= 0 && strip[2] <= innerWidth && strip[3] <= innerHeight, plate: !!s.review && !!plate && !plate.hidden && getComputedStyle(plate).display !== 'none', cost });
      if (!s.review && tmo.hidden) after++;
    }
    return list;
  });
  const bad = (what, wrong) => { const all = looks.filter(wrong); check(`${name}: ${what}`, all.length === 0, all.length ? `${all.length} wrong, first ${JSON.stringify(all[0])}` : ''); };
  bad('nothing lies on anything else', l => l.overlaps.length > 0); bad('no word is cut off', l => l.part && l.cut.length > 0); bad('everything is on the screen', l => !l.inside); bad('nobody has a name plate meanwhile', l => l.plate);
  const parts = looks.map(l => l.part).filter((p, i, all) => p !== all[i - 1]); check(`${name}: question, pictures, decision, and on with the match`, parts.join() === 'call,replay,verdict,', parts.join());
  const captions = new Set(looks.filter(l => l.part === 'replay').map(l => `${l.angle}, ${l.speed}`)); check(`${name}: both angles, and how fast`, ['Wide angle, Half speed', 'Close-up, One-fifth speed', 'Close-up, Stopped'].every(c => captions.has(c)), [...captions].join('; '));
  const costs = looks.filter(l => l.cost).map(l => l.cost), most = key => Math.max(...costs.map(c => c[key])); if (costs.length) { check(`${name}: draw calls`, most('calls') <= LIMIT.calls, `${most('calls')} of ${LIMIT.calls}`); check(`${name}: triangles`, most('triangles') <= LIMIT.triangles, `${most('triangles')} of ${LIMIT.triangles}`); } else check(`${name}: costs are known`, false);
  check(`${name}: no errors in the page`, errors.length === 0, errors.join('\n')); await close();
}

/** What a thumb, a key, a pause and lost graphics do in the middle of it. */
async function meddle() {
  const size = { width: 915, height: 412, phone: 915 }, { page, errors, go, close } = await open(size), cdp = await page.context().newCDPSession(page); await page.addInitScript(s => { localStorage.tl27 ??= JSON.stringify(s); }, { ...kept, format: 'sevens' });
  const again = async at => { let when = -1; for (const seed of [1, 2, 3, 4, 5, 6]) if ((when = await near(page, go, { seed, keys: true }, '&pixels=20000')) > 0) break; check('there is a review', when > 0); await until(page, 'time', at); };
  const thumb = async (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints }); const pressed = async () => page.evaluate(() => window.__tl27.advance(3));
  await again(6); const before = await strip(page); check('in the middle of the replay', before.part === 'replay' && before.framed && before.replaying && !before.told, JSON.stringify(before)); await page.screenshot({ path: join(out, 'tmo.png') });
  const box = await page.locator('.buttons .main').boundingBox(); check('Skip is big enough for a thumb', box.width >= 44 && box.height >= 44, JSON.stringify(box));
  // The longest names there are, on the smallest screens.
  for (const [width, height] of [[740, 360], [640, 296]]) {
    await page.setViewportSize({ width, height }); await pressed(); const fits = await page.evaluate(() => { const q = s => document.querySelector(`.tmo ${s}`), name = q('.asks span'), was = name.textContent; name.textContent = '12 VAN DER LANGSTRAAT on 13 MATAVULA-VOLAVOLA'; const a = q('.ruling').getBoundingClientRect(), b = document.querySelector('.buttons .main').getBoundingClientRect(), cut = name.scrollWidth - name.clientWidth; name.textContent = was; return { right: a.right, button: b.left, cut }; });
    check(`the longest names stay clear of Skip at ${width}`, fits.right <= fits.button + 0.5 && (width < 700 || fits.cut <= 0), JSON.stringify(fits));
  }
  await page.setViewportSize({ width: 915, height: 412 }); await pressed();
  // Paused and on again.
  await page.click('.pause'); const held = await strip(page); check('a pause hides it', !held.shown && await page.evaluate(() => window.__tl27.screen) === 'paused'); await page.waitForTimeout(300); await page.click('.ball'); const on = await strip(page);
  check('and it goes on where it was', on.part === 'replay' && on.replaying && Math.abs(on.time - held.time) < 0.1 && Math.abs(on.head - held.head) < 5, `${held.time} ${held.head}, then ${on.time} ${on.head}`);
  // The other view, in the middle of the pictures: they stay as they are.
  await page.keyboard.press('KeyV'); await pressed(); const flown = await strip(page); check('changing the view does not end it', flown.part === 'replay' && flown.replaying, JSON.stringify(flown));
  // The graphics are lost and built again.
  await page.evaluate(() => { document.querySelector('canvas').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext(); }); await page.waitForFunction(() => window.__tl27.screen === 'message'); await page.click('.ui button'); await page.waitForFunction(() => window.__tl27.screen !== 'message', null, { timeout: 60_000 });
  if (await page.evaluate(() => window.__tl27.screen) === 'paused') await page.click('.ball'); await pressed(); const back = await strip(page); check('after lost graphics the pictures are still there', back.part === 'replay' && back.replaying && Math.abs(back.time - flown.time) < 0.5, JSON.stringify(back));
  // By thumb, while the other one rests on the glass.
  const where = await page.locator('.buttons .main').boundingBox(), at = { id: 2, x: where.x + where.width / 2, y: where.y + where.height / 2 }; await thumb('touchStart', [{ id: 1, x: 150, y: 250 }]); await thumb('touchStart', [{ id: 1, x: 150, y: 250 }, at]); await pressed();
  const skipped = await strip(page); check('Skip by thumb goes straight to the decision', skipped.part === 'verdict' && !skipped.framed && !skipped.replaying, JSON.stringify(skipped)); await thumb('touchEnd', []);
  check('and then the match goes on', await until(page, 'over')); const after = await strip(page); check('without a trace', !after.shown && !after.asks, JSON.stringify(after));
  // By key, at once.
  await again(0.8); await page.keyboard.down('Space'); await pressed(); await page.keyboard.up('Space'); const early = await strip(page); check('Skip by key, before the pictures', early.part === 'verdict' && !early.framed, JSON.stringify(early)); check('and on it goes', await until(page, 'over'));
  // Restarted in the middle of it.
  await again(5); await page.click('.pause'); await page.click('text=Restart'); await page.click('button[data-asks]'); await pressed(); const anew = await strip(page); check('a new match starts without it', !anew.shown && !anew.asks && !await page.evaluate(() => !!document.querySelector('[data-tmo]')), JSON.stringify(anew));
  const lines = errors.filter(e => !/context lost|CONTEXT_LOST/i.test(e)); check('no errors in the page', lines.length === 0, lines.join('\n')); await close();
}

/** Goes to so many seconds after the first try that is shown again, and films the last few before it. Without `auto` somebody only taps Space now and then until then. */
async function toTry(page, go, seed, after, { keys = false, query = '' } = {}) {
  let at = 1e9;
  for (const last of [false, true]) {
    await go(`?still=1${keys ? '' : '&auto=1'}&stats=1&seed=${seed}${query}`); await page.click('.ball');
    at = await page.evaluate(({ at, keys }) => {
      const { play, advance } = window.__tl27, { picture, session } = play, { frame } = picture, s = session.match.state, space = type => { if (keys) dispatchEvent(new KeyboardEvent(type, { code: 'Space' })); }; picture.frame = () => {};
      try { for (let i = 0; i < 60 * 900 && s.phase !== 'fullTime'; i++) { if (s.time >= at - 6) picture.frame = frame; if (i % 40 === 0) space('keydown'); if (i % 40 === 5) space('keyup'); advance(1); if (s.phase === 'try' && s.scored && !s.scored.given) return s.time; } } finally { space('keyup'); picture.frame = frame; } return -1;
    }, { at, keys }); if (at < 0) return false;
  }
  await page.evaluate(t => { const { play, advance } = window.__tl27, s = play.session.match.state; while (s.phase === 'try' && s.phaseTime < t) advance(1); }, after); return true;
}
/** One whole replay of a try at this size. */
async function tryAgain(name, size, format, seed, view) {
  const { page, errors, go, close } = await open(size); await looking(page); await page.addInitScript(s => { localStorage.tl27 = JSON.stringify(s); }, { ...kept, format, view, quality: 'high' });
  const there = await toTry(page, go, seed, 2, { query: '&pixels=40000' }); check(`${name}: there is a try`, there); if (!there) return close();
  const looks = await page.evaluate(() => {
    const { play, advance, draw, stats } = window.__tl27, s = play.session.match.state, list = [], tmo = document.querySelector('.tmo'), clock = s.clock; let after = 0, n = 0;
    while (after < 5 && list.length < 200) {
      advance(6); const l = window.look(), at = q => tmo.querySelector(q), cut = [...tmo.querySelectorAll('.asks > *, .reel > span')].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent), box = tmo.hidden ? null : at('.ruling').getBoundingClientRect(), i = at('.scrub i').getBoundingClientRect(), line = at('.scrub').getBoundingClientRect();
      let cost = null; if (n++ % 5 === 0) { stats.begin(); draw(); const { calls, triangles } = stats.read(); cost = { calls, triangles }; }
      const plate = document.querySelector('.hud .plate'); list.push({ part: tmo.hidden ? '' : tmo.dataset.part, words: `${at('.asks b').textContent}, ${at('.asks em').textContent}`, caption: `${at('.reel span').textContent}, ${at('.reel span + span').textContent}`, head: tmo.hidden ? 0.5 : (i.left + i.width / 2 - line.left) / line.width, overlaps: l.overlaps, cut, inside: !box || box.left >= 0 && box.right <= innerWidth && box.bottom <= innerHeight, plate: !tmo.hidden && plate && !plate.hidden && getComputedStyle(plate).visibility === 'visible', stick: !tmo.hidden && getComputedStyle(document.querySelector('.stick')).visibility === 'visible', cost, phase: s.phase, stands: s.clock === clock });
      if (s.phase !== 'try') after++;
    }
    return list;
  });
  const bad = (what, wrong) => { const all = looks.filter(wrong); check(`${name}: ${what}`, all.length === 0, all.length ? `${all.length} wrong, first ${JSON.stringify(all[0])}` : ''); };
  bad('nothing lies on anything else', l => l.overlaps.length > 0); bad('no word is cut off', l => l.part && l.cut.length > 0); bad('everything is on the screen', l => !l.inside); bad('no name plate and no stick meanwhile', l => l.plate || l.stick); bad('the clock stands', l => !l.stands); bad('the marker stays on the line', l => l.head < -0.01 || l.head > 1.01);
  const parts = looks.map(l => l.part).filter((p, i, all) => p !== all[i - 1]); check(`${name}: the pictures once, and then the conversion`, parts.join() === ',replay,' && looks.at(-1).phase === 'conversion', `${parts.join()} ${looks.at(-1).phase}`); check(`${name}: it says Try, and for whom`, looks.filter(l => l.part).every(l => /^Try, (RSA|NZL)$/.test(l.words)), looks.find(l => l.part)?.words);
  const captions = new Set(looks.filter(l => l.part).map(l => l.caption)); check(`${name}: both cameras, and how fast`, ['Alongside, Three-quarter speed', 'Close-up, One-third speed', 'Close-up, Stopped'].every(c => captions.has(c)), [...captions].join('; '));
  const costs = looks.filter(l => l.cost).map(l => l.cost), most = key => Math.max(...costs.map(c => c[key])); if (costs.length) { check(`${name}: draw calls`, most('calls') <= LIMIT.calls, `${most('calls')} of ${LIMIT.calls}`); check(`${name}: triangles`, most('triangles') <= LIMIT.triangles, `${most('triangles')} of ${LIMIT.triangles}`); }
  check(`${name}: no errors in the page`, errors.length === 0, errors.join('\n')); await close();
}
/** What a pause, the other view, lost graphics and a thumb do in the middle of a try's replay. */
async function meddleWithTry() {
  const size = { width: 915, height: 412, phone: 915 }, { page, errors, go, close } = await open(size), cdp = await page.context().newCDPSession(page); await page.addInitScript(s => { localStorage.tl27 ??= JSON.stringify(s); }, { ...kept, format: 'sevens' });
  const now = () => page.evaluate(() => { const { play, screen } = window.__tl27, s = play.session.match.state, tmo = document.querySelector('.tmo'); return { screen, phase: s.phase, shown: s.scored?.shown ?? -1, replaying: play.picture.replaying, strip: !tmo.hidden && getComputedStyle(tmo).visibility === 'visible', score: s.score.join() }; }), ahead = n => page.evaluate(n => window.__tl27.advance(n), n);
  let there = false; for (const seed of [2, 3, 4, 5, 6, 7, 8, 9]) if (there = await toTry(page, go, seed, 5, { keys: true, query: '&pixels=20000' })) break; const was = await now(); check('in the middle of a try\'s replay', there && was.replaying && was.strip && was.shown > 1, JSON.stringify(was));
  await page.click('.pause'); const held = await now(); check('a pause hides it', held.screen === 'paused' && !held.strip, JSON.stringify(held)); await page.waitForTimeout(300); await page.click('.ball'); await ahead(2); const on = await now(); check('and it goes on where it was', on.replaying && on.strip && Math.abs(on.shown - was.shown) < 0.2, JSON.stringify(on));
  await page.keyboard.press('KeyV'); await ahead(2); const flown = await now(); check('the other view does not end it', flown.replaying && flown.strip, JSON.stringify(flown));
  await page.evaluate(() => { document.querySelector('canvas').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext(); }); await page.waitForFunction(() => window.__tl27.screen === 'message'); await page.click('.ui button'); await page.waitForFunction(() => window.__tl27.screen !== 'message', null, { timeout: 60000 });
  if ((await now()).screen === 'paused') await page.click('.ball'); await ahead(2); const back = await now(); check('after lost graphics the pictures are still there', back.replaying && back.strip && Math.abs(back.shown - flown.shown) < 0.5, JSON.stringify(back));
  const box = await page.locator('.buttons .main').boundingBox(), at = { id: 2, x: box.x + box.width / 2, y: box.y + box.height / 2 }; await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at] }); await ahead(3); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  const skipped = await now(); check('Skip by thumb goes to the conversion', skipped.phase === 'conversion' && !skipped.strip && !skipped.replaying && skipped.score === was.score, JSON.stringify(skipped)); await ahead(60); const then = await now(); check('and takes no kick', then.phase === 'conversion', JSON.stringify(then));
  const lines = errors.filter(e => !/context lost|CONTEXT_LOST/i.test(e)); check('no errors in the page', lines.length === 0, lines.join('\n')); await close();
}

(async () => {
  const wide = { width: 915, height: 412, phone: 915 }, small = { width: 740, height: 360, phone: 740 };
  await Promise.all([meddle(), watch('high tackle, Fifteens', small, 'fifteens', { seed: 3, kind: 'highTackle' }), watch('grounding, Sevens', small, 'sevens', { seed: 5, kind: 'grounding' })]);
  await Promise.all([watch('holding on, Fifteens', wide, 'fifteens', { seed: 4, kind: 'holdingOn' }), watch('no offence, Fifteens', wide, 'fifteens', { seed: 5, kind: 'highTackle', upheld: false })]);
  await Promise.all([meddleWithTry(), tryAgain('a try, Sevens', small, 'sevens', 7, 'tv'), tryAgain('a try, Fifteens from the drone', wide, 'fifteens', 3, 'drone')]);
  finish();
})().catch(e => { console.error(e); process.exit(1); });
