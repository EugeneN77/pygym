// Shared by the browser checks: serves dist/ and opens it in Chromium.
const { mkdirSync } = require('node:fs');
const { join, resolve } = require('node:path');
const { chromium } = require('playwright');

const root = join(__dirname, '../..');
const out = join(root, 'out');
/** What to serve: the last build, or a folder named on the command line. */
const folder = process.argv[2]?.includes('/') ? resolve(process.argv[2]) : join(root, 'dist');
let failures = 0;

function check(name, pass, detail = '') {
  if (!pass) failures++;
  console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}${detail === '' ? '' : `: ${detail}`}`);
}

/** `phone` gives a touch screen that many real pixels wide and high, with `width` and `height` still in the page's own. */
async function open({ width = 1280, height = 720, phone, before } = {}) {
  mkdirSync(out, { recursive: true });
  const { serve } = await import('../../scripts/serve.mjs');
  const server = await serve(folder, 0);
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width, height }, ...(phone ? { hasTouch: true, isMobile: true, deviceScaleFactor: phone / width } : {}) });
  const errors = [];
  // Taking a screenshot makes the software driver grumble about ReadPixels. That is this script's doing.
  page.on('console', m => { if (/error|warning/.test(m.type()) && !m.text().includes('GPU stall due to ReadPixels')) errors.push(m.text().slice(0, 600)); });
  page.on('pageerror', e => errors.push(String(e.stack ?? e).slice(0, 600)));
  if (before) await before(page);
  const base = `http://127.0.0.1:${server.address().port}/`;
  return {
    page, errors, base,
    /** Loads the page and waits until it says it is ready. */
    async go(query = '') {
      await page.goto(base + query);
      await page.waitForFunction(() => window.__tl27?.ready || window.__tl27?.failed, null, { timeout: 90_000 });
      const failed = await page.evaluate(() => window.__tl27.failed);
      if (failed) throw new Error(`page failed: ${failed}\n${errors.join('\n')}`);
    },
    async close() { await browser.close(); server.close(); },
  };
}

/** Prints the total and sets the exit code. */
function finish() {
  console.log(failures ? `${failures} failed` : 'all passed');
  process.exitCode = failures ? 1 : 0;
}

/** What the display says, next to what the rules say. `look` runs in the page. */
const looking = page => page.addInitScript(() => {
  window.look = () => {
    const { play } = window.__tl27, m = play.session.match, s = m.state, { picture } = play, { camera } = picture.view, $ = q => document.querySelector(`.hud ${q}`), all = q => [...document.querySelectorAll(q)];
    const seen = e => !!e && !e.hidden && e.getClientRects().length > 0 && getComputedStyle(e).display !== 'none', box = e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; };
    const over = (a, b) => Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > 0.5 && Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > 0.5;
    const parts = all('.hud > *:not(.thumb), .tmo .ruling').flatMap(e => (e.classList.contains('plate') ? [...e.children] : [e])).filter(seen), buttons = all('.buttons > *, .pause, .eye').filter(seen);
    const overlaps = []; for (const p of parts) { for (const b of buttons) if (over(box(p), box(b))) overlaps.push(`${p.className || p.parentElement.className} on ${b.className}`); const [l, t, r, d] = box(p); if (!p.closest('.plate') && (l < 0 || t < 0 || r > innerWidth || d > innerHeight)) overlaps.push(`${p.className} off the screen`); }
    for (const p of parts) for (const q of parts) if (p !== q && !p.closest('.plate') && !q.closest('.plate') && over(box(p), box(q))) overlaps.push(`${p.className} on ${q.className}`);
    const { x, z } = picture.director.agents[s.selected], at = camera.position.clone().set(x, 2.05, z).project(camera), plate = $('.plate span'), pb = seen(plate) ? box(plate) : null, { shirt, name } = m.squads[0][s.selected];
    const { players } = picture.view, { animator } = picture, coarse = [...animator.detail].some((d, i) => d > players.shown[i] || (players.fade[i] < 0.25 && d > players.from[i]));
    return {
      phase: s.phase, flags: all('.flag').map(f => f.complete && f.naturalWidth > 0), codes: all('.score b').map(e => e.textContent).join(), score: all('.score strong').map(e => e.textContent).join(), real: s.score.join(), clock: $('time').textContent, status: $('.now').textContent,
      marks: picture.markers.shown.slice(), holder: s.ball.holder, landing: !!s.landing, power: s.power, bar: seen($('.power')), meter: s.meter && { ...s.meter }, aims: !!s.meter && s.shot?.team === 0 && !s.kick, meterShown: seen($('.meter')), green: seen($('.meter')) ? $('.green').getBoundingClientRect().width / $('.track').clientWidth : 0,
      plate: pb && { text: plate.textContent, want: `${shirt} ${name}`, dx: (pb[0] + pb[2]) / 2 - (at.x + 1) / 2 * innerWidth, dy: pb[3] - (1 - at.y) / 2 * innerHeight }, overlaps, coarse,
    };
  };
});

/** Presses the ball. When that brings the team sheet, presses it again, so that the match begins with the team as it is. */
async function startMatch(page) { await page.click('.ball'); if (await page.evaluate(() => window.__tl27.screen) === 'lineup') await page.click('.ball'); }

module.exports = { looking, startMatch, open, check, finish, out };
