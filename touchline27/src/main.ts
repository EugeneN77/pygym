import { startApp } from './bench/app';
import { hooks } from './debug';
import { boardScene } from './dev/board';
import { clipScene } from './dev/clip';
import { lineupScene } from './dev/lineup';
import { liveScene } from './dev/live';
import { movesScene } from './dev/moves';
import { playersScene } from './dev/players';
import { shotsScene } from './dev/shots';
import { touchScene } from './dev/touch';
import { worldScene } from './dev/world';

const canvas = document.querySelector<HTMLCanvasElement>('#view')!;
const query = new URLSearchParams(location.search);

try {
  if (!query.has('scene')) await startApp(canvas, query);
  if (query.get('scene') === 'players') await playersScene(canvas, query);
  if (query.get('scene') === 'moves') await movesScene(canvas, query);
  if (query.get('scene') === 'lineup') await lineupScene(canvas);
  if (query.get('scene') === 'world') await worldScene(canvas, query);
  if (query.get('scene') === 'board') await boardScene(canvas, query);
  if (query.get('scene') === 'clip') await clipScene(canvas);
  if (query.get('scene') === 'shots') await shotsScene(canvas);
  if (query.get('scene') === 'live') await liveScene(canvas, query);
  if (query.get('scene') === 'touch') touchScene();
  if (!hooks.failed) hooks.ready = true;
} catch (error) {
  hooks.failed = String((error as Error).stack ?? error);
}
