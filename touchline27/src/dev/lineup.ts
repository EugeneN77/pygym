import { Animator, newAgent, type AgentState } from '../anim/animator';
import { loadAssets } from '../assets';
import { createRng } from '../core/rng';
import { hooks } from '../debug';
import { createWardrobe, looksFor, looksOf } from '../game/looks';
import type { Nation } from '../config/nations';
import { kitsFor } from '../render/kits';
import { PlayerRenderer, type PlayerLook } from '../render/players';
import { rosterOf } from '../sim/squads';
import { stage } from './stage';

const APART = 1.05;

/** The six builds side by side, or both teams of a match, for checking kits and faces. Used by tests/browser/kits.cjs. */
export async function lineupScene(canvas: HTMLCanvasElement): Promise<void> {
  const { scene, camera, draw } = stage(canvas), { players: pack, clips, moves, textures } = await loadAssets();
  const players = new PlayerRenderer(pack, textures, 14), animator = new Animator(clips, moves, pack, 14, 5);
  scene.add(players.group); players.setKits(kitsFor('RSA', 'NZL'));
  const agents: AgentState[] = Array.from({ length: 14 }, () => newAgent({}));
  const levels = new Uint8Array(14); let last: readonly PlayerLook[] = [];
  const show = (looks: readonly PlayerLook[], heading: number, level: 0 | 1 | 2) => {
    players.setLooks(last = looks);
    agents.forEach((a, i) => { a.heading = heading; a.level = level; a.build = looks[i]?.build ?? 0; a.x = 100 + (i < looks.length ? (i - (looks.length - 1) / 2) * APART : 50); });
    animator.update(1 / 60, agents); // the jump makes everyone take the new heading at once
    for (const a of agents) a.x -= 100;
    levels.fill(level);
    for (let i = 0; i < 40; i++) { animator.update(1 / 60, agents); players.update(animator.pose, levels, 1 / 60); }
  };
  Object.assign(hooks, {
    /** Turns the six builds to `heading`, dressed for `team`. */
    pose(team: 0 | 1, heading: number, wet: number, level: 0 | 1 | 2 = 0) {
      players.setWet(wet);
      show(looksFor(createRng(5), Array.from({ length: 6 }, (_, i) => ({ build: i, team, number: [1, 5, 7, 10, 14, 23][i] }))), heading, level);
    },
    /** Everybody in the match with this seed, with something changed about them if one likes. */
    match(seed: number, heading: number, level: 0 | 1 | 2 = 0, change?: ((look: PlayerLook, i: number) => Partial<PlayerLook>) | null, nation: Nation = 'RSA', against: Nation = 'NZL') {
      players.setWet(0); players.setKits(kitsFor(nation, against));
      const looks = looksOf({ seed, nation, against }); show(change ? looks.map((l, i) => ({ ...l, ...change(l, i) })) : looks, heading, level);
      return looks;
    },
    /** Those of a country's twenty-three whose shirts are given, as they look in every match. */
    squad(nation: Nation, shirts: readonly number[], heading: number) {
      const against = nation === 'WAL' ? 'JPN' : 'WAL', setup = { seed: 1, nation, against, format: 'fifteens' } as const, wardrobe = createWardrobe(setup), roster = rosterOf(nation, 'fifteens');
      players.setWet(0); players.setKits(kitsFor(nation, against));
      show(shirts.map(shirt => { wardrobe.change(0, roster.find(p => p.shirt === shirt)!); return wardrobe.looks[0]; }), heading, 0);
      return shirts.map(shirt => roster.find(p => p.shirt === shirt)!.name);
    },
    /** Changes something about everybody while they hold still. */
    dress(change: Partial<PlayerLook>) { players.setLooks(last.map(l => ({ ...l, ...change }))); players.update(animator.pose, levels, 0); draw(); },
    view(x: number, y: number, z: number, tx: number, ty: number, fov: number) {
      camera.fov = fov; camera.updateProjectionMatrix(); camera.position.set(x, y, z); camera.lookAt(tx, ty, 0); camera.updateMatrixWorld();
      draw();
    },
  });
}
