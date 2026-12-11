import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Shadows } from './shadows';

/** Metres walked before the choice is made again. */
const STEP = 8;

/** Lets only scenery within `reach` of the player (or all of it, with `everything`) cast shadows: every caster is drawn again for each cascade, wherever it stands. The meshes must not move. */
export function createNearCasters(shadows: Shadows, meshes: readonly AbstractMesh[], reach: number): (around: Vector3, everything?: boolean) => void {
  const all = meshes.map(mesh => { mesh.computeWorldMatrix(true); const { centerWorld, radiusWorld } = mesh.getBoundingInfo().boundingSphere; return { mesh, x: centerWorld.x, z: centerWorld.z, radius: radiusWorld, on: false }; });
  let last: { x: number; z: number; everything: boolean } | null = null;
  return ({ x, z }, everything = false) => {
    if (last && last.everything === everything && Math.hypot(x - last.x, z - last.z) < STEP) return;
    last = { x, z, everything };
    for (const item of all) {
      const near = everything || Math.hypot(item.x - x, item.z - z) - item.radius < reach;
      if (near === item.on) continue;
      item.on = near;
      if (near) shadows.cast(item.mesh); else shadows.generator.removeShadowCaster(item.mesh, false);
    }
  };
}
