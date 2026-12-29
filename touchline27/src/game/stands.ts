/** Tells the crowd what there is to get excited about. */
import { PITCH } from '../config/rules';
import { clamp } from '../core/math';
import { ends } from '../sim/flow';
import type { MatchState, SimEvent } from '../sim/types';
import type { Crowd } from '../world/crowd';

export interface Stands { update(state: MatchState, events: readonly SimEvent[], dt: number): void }

/** Share of the crowd on their feet: while nothing goes on, more of them the closer an attack gets, and in the last minute of a close match. Hardly anybody while somebody kicks at goal. */
const MOOD = { calm: 0.1, close: 0.3, late: 0.4, hush: 0.04 };
/** Metres from the line at which an attack starts to be one. */
const DANGER = 30;
/** Slowest hit that the stands take notice of, metres a second, and seconds until the next one or the next break may. */
const HIT = { speed: 6.5, rest: 5 }, BREAK_REST = 9;
/** Seconds that count as the end, and points between the teams that one score can make up. */
const LATE = { seconds: 45, points: 7 };

/** How close the team with the ball is to scoring, 0 to 1. */
export function threat({ phase, ball, attacking }: MatchState): number {
  return phase === 'open' || phase === 'tackle' || phase === 'ruck' ? clamp(1 - (PITCH.halfLength + ball.z * (attacking === 0 ? 1 : -1)) / DANGER, 0, 1) : 0;
}

export function createStands(crowd: Pick<Crowd, 'react' | 'setMood'>): Stands {
  let mood = MOOD.calm, near = 0, now = 0, hitAt = -99, brokeAt = -99;
  const answer = (e: SimEvent, { players, score, ball }: MatchState): void => {
    switch (e.type) {
      case 'try': crowd.react('try', e.x, e.z, players[e.player].team, e.in); return;
      case 'conversion': case 'shot': case 'dropGoal': { const { team } = players[e.player]; crowd.react('kick', 0, team === 0 ? -PITCH.halfLength : PITCH.halfLength, e.good ? team : team === 0 ? 1 : 0, 0.1); return; }
      case 'fiftyTwentyTwo': crowd.react('break', ball.x, ball.z, e.team, 0.1); return;
      case 'heldUp': crowd.react('kick', ball.x, ball.z, players[e.player].team === 0 ? 1 : 0, 0.1); return;
      case 'hit': if (e.speed >= HIT.speed && now - hitAt > HIT.rest) { hitAt = now; const { x, z } = players[e.carrier]; crowd.react('hit', x, z, players[e.tackler].team); } return;
      case 'whistle': if (e.why === 'fullTime' && score[0] !== score[1]) crowd.react('late', ball.x, ball.z, score[0] > score[1] ? 0 : 1, 0.6); return;
    }
  };
  return {
    update(state, events, dt) {
      now += dt; for (let i = 0; i < events.length; i++) answer(events[i], state);
      const was = near; near = threat(state); if (near > 0.5 && was <= 0.5 && now - brokeAt > BREAK_REST) { brokeAt = now; crowd.react('break', state.ball.x, state.ball.z, state.attacking); }
      const { clock, score, phase } = state, late = ends(state) && phase !== 'fullTime' && clock < LATE.seconds && Math.abs(score[0] - score[1]) <= LATE.points;
      const to = phase === 'conversion' || phase === 'shot' ? MOOD.hush : MOOD.calm + MOOD.close * near + (late ? MOOD.late : 0); mood += (to - mood) * (1 - Math.exp(-dt / 1.2)); crowd.setMood(mood);
    },
  };
}
