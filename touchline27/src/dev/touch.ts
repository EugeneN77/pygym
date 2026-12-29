import { hooks } from '../debug';
import type { Buttons, Input } from '../sim/types';
import { createInput } from '../ui/input';
import { applyTheme } from '../ui/theme';

/** The controls on their own, read once a picture as a match would, for tests/browser/touch.cjs. */
export function touchScene(): void {
  applyTheme();
  const controls = createInput(document.body), log: (Input & { at: number })[] = [];
  controls.show({ main: { id: 'kick', enabled: true }, left: { id: 'passL', enabled: true }, right: { id: 'passR', enabled: true }, read: { id: 'intercept', enabled: true }, skipL: { id: 'skipL', enabled: true }, skipR: { id: 'skipR', enabled: true } });
  const tick = (): void => { log.push({ ...controls.read(), at: performance.now() }); if (log.length > 600) log.shift(); requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  Object.assign(hooks, { log, show: (b: Buttons) => controls.show(b), last: () => log[log.length - 1], controls });
}
