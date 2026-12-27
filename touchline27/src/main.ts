import { hooks } from './debug';
import { playersScene } from './dev/players';

const canvas = document.querySelector<HTMLCanvasElement>('#view')!;
const query = new URLSearchParams(location.search);

try {
  if (query.get('scene') === 'players') await playersScene(canvas, query);
  hooks.ready = true;
} catch (error) {
  hooks.failed = String((error as Error).stack ?? error);
}
