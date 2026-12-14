import type { Scene } from '@babylonjs/core/scene';
import type { InstancedMesh } from '@babylonjs/core/Meshes/instancedMesh';
import '@babylonjs/core/Meshes/instancedMesh';
import { CreateLathe } from '@babylonjs/core/Meshes/Builders/latheBuilder';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';

/**
 * Cast-iron mooring bollards along the quay, turned in one profile:
 * - a flanged foot;
 * - a body that swells, then narrows to a waist where the ropes lie;
 * - a broad domed head with a lip to keep the ropes on.
 * One hidden mesh, with an instance at each place, standing on `ground(x, z)`.
 */
export function createBollards(scene: Scene, places: readonly (readonly [number, number])[], ground: (x: number, z: number) => number): InstancedMesh[] {
  const profile = [
    [0, 0], [.21, 0], [.21, .04], [.17, .07], [.165, .12], [.15, .3], [.125, .4], [.12, .44], [.15, .47], [.205, .5], [.215, .53], [.2, .56], [.16, .6], [.09, .63], [0, .64],
  ].map(([r, h]) => new Vector3(r, h, 0));
  const mesh = CreateLathe('city-bollard', { shape: profile, tessellation: 18 }, scene);
  const iron = new PBRMaterial('city-bollard-iron', scene);
  iron.albedoColor = Color3.FromHexString('#23282d').toLinearSpace(); iron.roughness = .5; iron.metallic = .55;
  mesh.material = iron; mesh.isVisible = mesh.isPickable = false;
  return places.map(([x, z], i) => {
    const copy = mesh.createInstance(`city-bollard-${i}`);
    copy.position.set(x, ground(x, z), z); copy.rotation.y = i * .9; copy.isPickable = false; copy.freezeWorldMatrix();
    return copy;
  });
}
