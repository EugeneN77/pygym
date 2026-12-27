import { Animator, type AgentState } from '../anim/animator';
import { loadAssets } from '../assets';
import { hooks } from '../debug';
import { PlayerRenderer } from '../render/players';
import { stage } from './stage';

const HAIR = [0x120d0a, 0x1a120c, 0x5a3d22, 0x0f0c0b, 0x8a6a3c, 0x3b2616];

/** The six builds side by side, for checking kits and faces. Used by tests/browser/kits.cjs. */
export async function lineupScene(canvas: HTMLCanvasElement): Promise<void> {
  const { scene, camera, draw } = stage(canvas), { players: pack, clips, textures } = await loadAssets();
  const players = new PlayerRenderer(pack, textures, 6), animator = new Animator(clips, pack, 6, 5);
  scene.add(players.group);
  const agents: AgentState[] = Array.from({ length: 6 }, (_, i) => ({
    x: (i - 2.5) * 1.05, z: 0, heading: 0, speed: 0, turnRate: 0, accel: 0, level: 0, build: i,
  }));
  Object.assign(hooks, {
    /** Turns everyone to `heading`, dressed for `team`, and points the camera at a height. */
    pose(team: 0 | 1, heading: number, wet: number, level: 0 | 1 | 2 = 0) {
      players.setLooks(agents.map((a, i) => ({
        build: a.build, team, number: [1, 5, 7, 10, 14, 23][i], skin: [0, 1, 2, 3, 2, 1][i] as 0 | 1 | 2 | 3, hairColor: HAIR[i], bald: i === 1,
      })));
      players.setWet(wet);
      for (const a of agents) { a.heading = heading; a.level = level; a.x += 100; }
      animator.update(1 / 60, agents); // the jump makes everyone take the new heading at once
      for (const a of agents) a.x -= 100;
      const levels = new Uint8Array(6).fill(level);
      for (let i = 0; i < 40; i++) { animator.update(1 / 60, agents); players.update(animator.pose, levels, 1 / 60); }
    },
    view(x: number, y: number, z: number, tx: number, ty: number, fov: number) {
      camera.fov = fov; camera.updateProjectionMatrix(); camera.position.set(x, y, z); camera.lookAt(tx, ty, 0); camera.updateMatrixWorld();
      draw();
    },
  });
}
