/** The match from above, drawn as plain dots, to play and judge the rules without players or stadium. */
import { isNation } from '../config/nations';
import { opponentOf } from '../sim/squads';
import { LAWS, type Format } from '../config/laws';
import type { Difficulty } from '../config/skill';
import { PITCH, POSTS } from '../config/rules';
import { hypot } from '../core/math';
import { hooks } from '../debug';
import { createMatch, IDLE, STEP } from '../sim/match';
import type { Input, Match, MatchSetup, Press } from '../sim/types';
import { bot } from './bot';

const KEYS: Record<string, Press> = { ' ': 'main', q: 'left', j: 'left', e: 'right', l: 'right', f: 'read', k: 'read', z: 'skipL', c: 'skipR' };
const SAYS: Record<Press, string> = { left: 'Q', main: 'Space', right: 'E', read: 'F', skipL: 'Z', skipR: 'C' };
const LEVELS: readonly Difficulty[] = ['easy', 'medium', 'hard', 'expert'];
const OURS = '#3fa66b', THEIRS = '#e9ecef';

/**
 * `?scene=board`, with `&level=easy|medium|hard|expert`, `&format=fifteens`, `&minutes=`, `&seed=`, `&nation=` and `&against=` (any country, such as FRA), `&speed=` and `&auto=1` (the computer plays both sides) or `&auto=bot`.
 * Arrow keys or WASD run, Space, Q, E, F, Z and C are the buttons, P holds still, Enter starts another match.
 */
export async function boardScene(canvas: HTMLCanvasElement, query: URLSearchParams): Promise<void> {
  await document.fonts.load('700 20px Barlow');
  const level = query.get('level') as Difficulty, format: Format = query.get('format') === 'fifteens' ? 'fifteens' : 'sevens', minutes = Number(query.get('minutes')), speed = Number(query.get('speed')) || 1, auto = query.get('auto'), us = query.get('nation'), them = query.get('against');
  const setup = (seed: number): MatchSetup => ({ format, seed, minutes: LAWS[format].minutes.includes(minutes) ? minutes : 2, difficulty: LEVELS.includes(level) ? level : 'medium', nation: isNation(us) ? us : 'RSA', ...(isNation(them) && them !== us ? { against: them } : {}), userKicks: seed % 2 === 0, autoplay: auto === '1' });
  const g = canvas.getContext('2d')!, down = new Set<string>(), news: { text: string; at: number }[] = [];
  let match = createMatch(setup(Number(query.get('seed')) || 1)), paused = false, last = 0, owed = 0;

  addEventListener('keydown', e => {
    if (e.key.startsWith('Arrow') || e.key === ' ') e.preventDefault();
    if (e.repeat) return;
    down.add(e.key.toLowerCase());
    if (e.key === 'p') paused = !paused;
    if (e.key === 'Enter' && match.state.phase === 'fullTime') { match = createMatch(setup(match.setup.seed + 1)); news.length = 0; }
  });
  addEventListener('keyup', e => down.delete(e.key.toLowerCase()));
  addEventListener('blur', () => down.clear());

  const input = (): Input => {
    const either = (a: string, b: string): number => (down.has(a) || down.has(b) ? 1 : 0), now = { ...IDLE, x: either('arrowright', 'd') - either('arrowleft', 'a'), y: either('arrowup', 'w') - either('arrowdown', 's') };
    for (const [key, press] of Object.entries(KEYS)) if (down.has(key)) now[press] = true;
    return auto === 'bot' ? { ...IDLE, ...bot(match) } : now;
  };
  const step = (): void => {
    match.step(input());
    for (const e of match.events) {
      const who = 'player' in e ? `${match.state.players[e.player].shirt} ` : '', what = 'why' in e ? ` ${e.why}` : 'kind' in e ? ` ${e.kind}` : 'how' in e ? ` ${e.how}` : 'hit' in e ? ` ${e.hit}` : '';
      if (e.type !== 'evade' && e.type !== 'join') news.push({ text: `${who}${e.type}${what}`, at: match.state.time });
    }
    if (news.length > 9) news.splice(0, news.length - 9);
  };

  hooks.board = () => {
    const { state } = match, { ball, players } = state, me = players[state.selected]; let gap: { near: number; side: number } | null = null;
    for (const p of players) if (p.team === 1 && p.mode === 'free' && p.z < me.z + 1) { const near = hypot(p.x - me.x, p.z - me.z); if (!gap || near < gap.near) gap = { near, side: p.x - me.x }; }
    return { phase: state.phase, time: state.time, clock: state.clock, half: state.half, score: [...state.score], ours: state.attacking === 0, holder: ball.holder, buttons: match.buttons(), me: { x: me.x, z: me.z }, ball: { x: ball.x, z: ball.z }, away: hypot(ball.x - me.x, ball.z - me.z), gap, error: Math.abs(state.meter?.error ?? 99) };
  };

  const frame = (now: number): void => {
    // After a pause of the browser the match goes on from where it was.
    owed += Math.min(0.1, (now - last) / 1000) * speed; last = now;
    for (; owed >= STEP; owed -= STEP) if (!paused) step();
    draw(canvas, g, match, news, paused); requestAnimationFrame(frame);
  };
  requestAnimationFrame(t => { last = t; frame(t); });
}

/** Everything in metres from the middle of the pitch. */
function draw(canvas: HTMLCanvasElement, g: CanvasRenderingContext2D, match: Match, news: readonly { text: string; at: number }[], paused: boolean): void {
  const ratio = devicePixelRatio, width = Math.round(innerWidth * ratio), height = Math.round(innerHeight * ratio), { state } = match, { ball, players } = state;
  if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
  const long = PITCH.halfLength + PITCH.inGoal, scale = Math.min(height / ratio / (2 * long + 4), innerWidth / (2 * PITCH.halfWidth + 34)) * ratio;
  g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#17301f'; g.fillRect(0, 0, width, height);
  g.setTransform(scale, 0, 0, scale, (PITCH.halfWidth + 2) * scale, height / 2);
  g.fillStyle = '#29563a'; g.fillRect(-PITCH.halfWidth, -long, 2 * PITCH.halfWidth, 2 * long);
  const line = (z: number, dash: number[], x = PITCH.halfWidth): void => { g.setLineDash(dash); g.beginPath(); g.moveTo(-x, z); g.lineTo(x, z); g.stroke(); g.setLineDash([]); };
  g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 0.15; g.strokeRect(-PITCH.halfWidth, -long, 2 * PITCH.halfWidth, 2 * long);
  line(0, []); for (const s of [-1, 1]) { line(s * PITCH.halfLength, []); line(s * PITCH.twentyTwo, []); line(s * 10, [2, 2]); line(s * (PITCH.halfLength - 5), [1, 3]); }
  g.fillStyle = '#ffffff'; for (const s of [-1, 1]) for (const x of [-1, 1]) dot(g, x * POSTS.gap / 2, s * PITCH.halfLength, 0.3);

  if (state.ruck) { g.strokeStyle = '#ffcf48'; g.beginPath(); g.arc(state.ruck.x, state.ruck.z, 1.6, 0, 7); g.stroke(); }
  if (state.landing) { g.strokeStyle = '#ffcf48'; g.lineWidth = 0.25; g.beginPath(); g.arc(state.landing.x, state.landing.z, 1.2, 0, 7); g.stroke(); }
  if (state.pass) { g.strokeStyle = 'rgba(255,207,72,.7)'; g.lineWidth = 0.15; g.beginPath(); g.moveTo(ball.x, ball.z); g.lineTo(state.pass.toX, state.pass.toZ); g.stroke(); }
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const p of players) {
    const onGround = p.mode === 'down', r = onGround ? 0.65 : 0.8;
    g.globalAlpha = onGround ? 0.55 : 1; g.fillStyle = p.team ? THEIRS : OURS; dot(g, p.x, p.z, r);
    g.strokeStyle = '#101010'; g.lineWidth = 0.14; g.beginPath(); g.moveTo(p.x, p.z); g.lineTo(p.x + Math.sin(p.facing) * 1.3, p.z - Math.cos(p.facing) * 1.3); g.stroke();
    if (p.id === state.selected) { g.strokeStyle = '#c4ff4d'; g.lineWidth = 0.25; g.beginPath(); g.arc(p.x, p.z, 1.2, 0, 7); g.stroke(); }
    if (p.mode === 'held' || p.mode === 'bound') { g.strokeStyle = '#ff7a59'; g.lineWidth = 0.2; g.beginPath(); g.arc(p.x, p.z, 0.95, 0, 7); g.stroke(); }
    g.fillStyle = '#101010'; g.font = '700 1px Barlow'; g.fillText(String(p.shirt), p.x, p.z + 0.05); g.globalAlpha = 1;
  }
  // The ball is bigger the higher it is, and its shadow stays below it.
  g.fillStyle = 'rgba(0,0,0,.4)'; dot(g, ball.x, ball.z, 0.35); g.fillStyle = '#ffcf48'; dot(g, ball.x, ball.z - ball.y * 0.35, 0.38 + Math.min(1, ball.y * 0.05));

  const text = (words: string, x: number, y: number, size: number, colour = '#f3f6f1'): void => { g.font = `700 ${size}px Barlow`; g.fillStyle = colour; g.fillText(words, x, y); };
  g.setTransform(ratio, 0, 0, ratio, (2 * PITCH.halfWidth + 5) * scale, 0); g.textAlign = 'left';
  const clock = `${Math.floor(state.clock / 60)}:${String(Math.floor(state.clock % 60)).padStart(2, '0')}`, us = match.setup.nation, them = opponentOf(match.setup);
  text(`${us} ${state.score[0]}`, 0, 36, 28, OURS); text(`${them} ${state.score[1]}`, 0, 68, 28, THEIRS);
  text(`${clock}  half ${state.half}${state.lastPlay ? ', last play' : ''}`, 0, 104, 18); text(`${state.phase}, phase ${state.phaseCount}`, 0, 128, 18); text(match.setup.difficulty, 0, 152, 18, '#b9c6bd');
  const buttons = match.buttons(); let y = 200;
  for (const press of ['left', 'main', 'right', 'read'] as const) { const slot = buttons[press]; if (slot) text(`${SAYS[press]}  ${slot.id}`, 0, y, 18, slot.enabled ? '#ffcf48' : '#6f8174'); y += 26; }
  const bar = (share: number, mark: number | null): void => { g.fillStyle = 'rgba(255,255,255,.2)'; g.fillRect(0, y, 180, 12); if (mark === null) { g.fillStyle = '#ffcf48'; g.fillRect(0, y, 180 * share, 12); } else { g.fillStyle = OURS; g.fillRect(90 - 90 * share, y, 180 * share, 12); g.fillStyle = '#ffcf48'; g.fillRect(88 + mark * 88, y - 4, 4, 20); } y += 34; };
  if (state.power > 0) bar(state.power, null);
  if (state.meter) bar(Math.min(1, POSTS.gap / 2 / state.meter.spread), state.meter.x);
  y = 360; for (const { text: words, at } of news) { text(`${at.toFixed(1)}  ${words}`, 0, y, 15, '#b9c6bd'); y += 21; }
  if (paused || state.phase === 'fullTime') text(paused ? 'Paused, P goes on' : 'Enter plays another', 0, 330, 18, '#ffcf48');
}
function dot(g: CanvasRenderingContext2D, x: number, z: number, r: number): void { g.beginPath(); g.arc(x, z, r, 0, 7); g.fill(); }
