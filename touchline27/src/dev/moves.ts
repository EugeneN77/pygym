import { Animator, newAgent, type AgentState, type Carry } from '../anim/animator';
import type { MoveId } from '../anim/moves';
import { loadAssets } from '../assets';
import { hooks } from '../debug';
import { createBall } from '../render/ball';
import { PlayerRenderer } from '../render/players';
import { sampleLooks } from './shots';
import { stage } from './stage';

export interface Actor { state?: Partial<AgentState>; carry?: Carry; plays?: [id: MoveId, at: number][]; carries?: [how: Carry, at: number][] }

/** Players doing chosen moves on plain grass, stepped by hand or watched live. */
export async function movesScene(canvas: HTMLCanvasElement): Promise<void> {
  await document.fonts.load('700 100px Barlow');
  const { renderer, scene, camera, draw } = stage(canvas), { players: pack, clips, moves, textures } = await loadAssets(), ball = createBall();
  scene.add(ball.mesh);
  let players: PlayerRenderer | null = null, animator: Animator, agents: AgentState[] = [], actors: Actor[] = [], levels = new Uint8Array(0), time = 0;
  const held = new Float64Array(7);
  const advance = (dt: number) => {
    actors.forEach(({ plays = [], carries = [] }, i) => {
      for (const [id, at] of plays) if (at >= time && at < time + dt) animator.play(i, id);
      for (const [how, at] of carries) if (at >= time && at < time + dt) animator.carry(i, how);
    });
    for (const a of agents) { a.x += Math.sin(a.heading + a.drift) * a.speed * dt; a.z -= Math.cos(a.heading + a.drift) * a.speed * dt; }
    animator.update(dt, agents); time += dt;
    ball.mesh.visible = agents.some((_, i) => animator.ball(i, held));
    if (ball.mesh.visible) ball.place(held, held.subarray(3));
  };
  Object.assign(hooks, {
    /** `settle` seconds pass before the first move starts. */
    cast(list: Actor[], settle = 1) {
      if (players) { scene.remove(players.group); players.dispose(); }
      actors = list; time = -settle; levels = new Uint8Array(list.length);
      players = new PlayerRenderer(pack, textures, list.length); animator = new Animator(clips, moves, pack, list.length, 27);
      scene.add(players.group);
      const looks = sampleLooks(list.length, 31).map((l, i) => ({ ...l, build: list[i].state?.build ?? 3, team: (i % 2) as 0 | 1, number: 9 + i, bald: false }));
      players.setLooks(looks);
      agents = list.map((a, i) => newAgent({ level: 0, ...a.state, build: looks[i].build }));
      list.forEach((a, i) => animator.carry(i, a.carry ?? 'none'));
      for (let k = 0; k < Math.round(settle * 60); k++) advance(1 / 60);
    },
    advance(seconds: number) { for (let k = 0; k < Math.round(seconds * 60); k++) advance(1 / 60); return time; },
    /** Looks at the first player from a place beside them: metres right, up and behind. */
    look([x, y, z]: number[], [tx, ty, tz]: number[], fov: number) {
      const a = agents[0];
      camera.fov = fov; camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight, false);
      camera.position.set(a.x + x, y, a.z + z); camera.lookAt(a.x + tx, ty, a.z + tz); camera.updateMatrixWorld();
      players!.update(animator.pose, levels, 1 / 60, camera); draw();
    },
  });
}
