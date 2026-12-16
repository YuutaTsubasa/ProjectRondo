import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { CreateLathe } from '@babylonjs/core/Meshes/Builders/latheBuilder';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { SpeedRun } from '../../domain/speed/speedRun';
import type { SpeedKit } from './speedKit';

/** A bell's outline from its crown down to its lip, metres from its axis and from where it hangs. */
const OUTLINE = [[0, 0], [.2, -.03], [.32, -.12], [.38, -.35], [.42, -.65], [.52, -.92], [.62, -1.05], [.64, -1.13], [.56, -1.14]];
/** How far above the point the knight homes on a bell hangs from. */
const HANG = 1.55;

/**
 * Bells hang in the air before a bell gate, each from a short marble yoke of its own. One not yet rung has a blue ring
 * round its lip that breathes; one that is rung lights up gold and swings, the swing dying away.
 */
export function createSpeedBells(kit: SpeedKit): { update(run: SpeedRun): void } {
  const { scene, stage, palace, paint, box } = kit;
  const bronze = paint('bell-bronze', '#c9963c', .12), lit = paint('bell-lit', '#ffd66b', 1.1), glow = paint('bell-ring', '#62b6ff', 1.6);
  const shape = OUTLINE.map(([x, y]) => new Vector3(x, y, 0));
  const bells = stage.targets.flatMap((target, index) => {
    if (target.kind !== 'bell') return [];
    const at = stage.at(target.s), top = stage.position(target.s, target.d, at.y + target.y + HANG);
    const yoke = box(1.5, .24, .34, palace.light);
    yoke.position.set(top.x, top.y + .14, top.z); yoke.rotation.y = at.heading; yoke.isPickable = false; yoke.freezeWorldMatrix();
    const pivot = new TransformNode(`speed-bell-${index}`, scene);
    pivot.position.set(top.x, top.y, top.z); pivot.rotation.y = at.heading;
    const body = CreateLathe('speed-bell', { shape, tessellation: 20, sideOrientation: Mesh.DOUBLESIDE }, scene);
    const clapper = CreateSphere('speed-bell-clapper', { diameter: .26, segments: 8 }, scene);
    clapper.position.y = -1.02;
    const ring = CreateTorus('speed-bell-ring', { diameter: 1.75, thickness: .07, tessellation: 32 }, scene);
    ring.position.y = -1.1;
    for (const mesh of [body, clapper, ring]) { mesh.parent = pivot; mesh.isPickable = false; }
    body.material = clapper.material = bronze; ring.material = glow;
    return [{ index, pivot, body, ring, rungFor: -1 }];
  });
  let clock = 0;
  return {
    update(run) {
      const dt = Math.min(.1, scene.getEngine().getDeltaTime() / 1000);
      clock += dt;
      for (const b of bells) {
        const rung = run.downTargets.has(b.index);
        b.rungFor = rung ? Math.max(0, b.rungFor) + dt : -1;
        b.body.material = rung ? lit : bronze;
        b.ring.setEnabled(!rung);
        if (!rung) b.ring.scaling.setAll(1 + .08 * Math.sin(clock * 4 + b.index));
        // A rung bell swings along the route, hard at first and dying away; one waiting stirs a little.
        b.pivot.rotation.x = rung ? Math.sin(b.rungFor * 8) * .75 * Math.exp(-b.rungFor * 1.1) : Math.sin(clock * 1.4 + b.index) * .05;
      }
    },
  };
}
