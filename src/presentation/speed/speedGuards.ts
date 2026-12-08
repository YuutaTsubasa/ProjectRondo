import type { Scene } from '@babylonjs/core/scene';
import type { AnimationGroup } from '@babylonjs/core/Animations/animationGroup';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import '@babylonjs/loaders/glTF';
import type { SpeedRun } from '../../domain/speed/speedRun';
import type { SpeedStage } from '../../domain/speed/speedStage';

const HEIGHT = 2.1, SHOWN = 200, FLIGHT = .6, BREATH = 2;

/** Palace guards standing on the road. One that is broken through is thrown up and away. Scene disposal releases the clones. */
export async function loadSpeedGuards(scene: Scene, stage: SpeedStage) {
  const container = await LoadAssetContainerAsync('/palace/guard.glb', scene);
  scene.onDisposeObservable.addOnce(() => container.dispose());
  const guards = stage.targets.flatMap((target, index) => {
    if (target.kind !== 'guard') return [];
    const instance = container.instantiateModelsToScene(name => `speedGuard${index}_${name}`, false, { doNotInstantiate: true }), holder = new TransformNode(`speedGuard${index}`, scene);
    for (const root of instance.rootNodes) root.parent = holder;
    const { min, max } = holder.getHierarchyBoundingVectors(true), scale = HEIGHT / (max.y - min.y);
    if (!Number.isFinite(scale) || scale <= 0) throw new Error('Invalid guard model bounds');
    for (const root of instance.rootNodes) if (root instanceof TransformNode) { root.scaling.scaleInPlace(scale); root.position.y -= min.y * scale; }
    for (const group of instance.animationGroups) group.stop();
    // Posed by hand in update, so that they hold still when the run does.
    const clip = (name: string) => { const group = instance.animationGroups.find(a => a.name.endsWith(name)); if (!group) throw new Error(`Guard model has no ${name}`); return group; };
    const idle = clip('_Idle'), thrown = clip('_Jump');
    for (const mesh of holder.getChildMeshes()) mesh.isPickable = false;
    const at = stage.at(target.s), feet = stage.position(target.s, target.d, at.y);
    return [{ index, s: target.s, side: Math.sign(target.d) || 1, holder, feet, at, idle, thrown, downFor: 0 }];
  });
  const pose = (group: AnimationGroup, other: AnimationGroup, part: number) => {
    if (!group.isStarted) { other.stop(); group.start(true); group.pause(); }
    group.goToFrame(group.from + (group.to - group.from) * part);
  };
  let clock = 0;
  return {
    meshes: guards.map(g => ({ s: g.s, meshes: g.holder.getChildMeshes() })),
    update(run: SpeedRun, dt: number) {
      clock += dt;
      for (const g of guards) {
        g.downFor = run.downTargets.has(g.index) ? g.downFor + dt : 0;
        const ahead = g.s - run.s, shown = ahead > -20 && ahead < SHOWN && g.downFor < FLIGHT;
        g.holder.setEnabled(shown);
        if (!shown) continue;
        // Each breathes in its own time; one that is hit flails.
        if (g.downFor) pose(g.thrown, g.idle, Math.min(1, g.downFor / FLIGHT)); else pose(g.idle, g.thrown, (clock / BREATH + g.index * .37) % 1);
        // Thrown on ahead of the knight and off to one side.
        const t = g.downFor, on = t * 34, off = t * 16 * g.side, { heading } = g.at;
        g.holder.position.set(g.feet.x + Math.sin(heading) * on - Math.cos(heading) * off, g.feet.y + t * 22 - t * t * 20, g.feet.z + Math.cos(heading) * on + Math.sin(heading) * off);
        g.holder.rotation.set(-t * 9, heading + Math.PI, t * 5 * g.side);
      }
    },
  };
}
