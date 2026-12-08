import type { Scene } from '@babylonjs/core/scene';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import '@babylonjs/core/Meshes/instancedMesh';
import type { InstancedMesh } from '@babylonjs/core/Meshes/instancedMesh';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import { Matrix } from '@babylonjs/core/Maths/math.vector';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import '@babylonjs/loaders/glTF';

export type TownModelKind = 'house' | 'shop' | 'tower' | 'gate';
/** A white-city building scaled to one metre tall, standing on the origin with its front towards +Z. */
export interface TownModel {
  readonly mesh: Mesh;
  /** Width and depth of one that is a metre tall. */
  readonly width: number;
  readonly depth: number;
  /** `yaw` turns the front; `width` stretches it sideways. */
  place(x: number, y: number, z: number, height: number, yaw: number, width?: number): InstancedMesh;
}

/** Loads one of the user's Tripo buildings. Every placement is an instance of one hidden mesh. */
export async function loadTownModel(scene: Scene, kind: TownModelKind): Promise<TownModel> {
  const container = await LoadAssetContainerAsync(`/town/${kind}.glb`, scene);
  container.addAllToScene();
  for (const material of container.materials) if (material instanceof PBRMaterial) { material.environmentIntensity = .3; material.directIntensity = .9; material.specularIntensity = .35; material.backFaceCulling = false; }
  const parts = container.meshes.filter((mesh): mesh is Mesh => mesh instanceof Mesh && mesh.getTotalVertices() > 0);
  if (parts.length !== 1) throw new Error(`Town model ${kind} should be one mesh`);
  const [mesh] = parts;
  mesh.setParent(null); mesh.bakeCurrentTransformIntoVertices();
  // Left from the glTF node; an instance would copy it and ignore its own rotation.
  mesh.rotationQuaternion = null; mesh.refreshBoundingInfo();
  const { minimum: low, maximum: high } = mesh.getBoundingInfo(), height = high.y - low.y;
  if (!(height > 0)) throw new Error(`Invalid town model bounds: ${kind}`);
  mesh.bakeTransformIntoVertices(Matrix.Translation(-(low.x + high.x) / 2, -low.y, -(low.z + high.z) / 2).multiply(Matrix.Scaling(1 / height, 1 / height, 1 / height)));
  mesh.name = `town-model-${kind}`; mesh.isVisible = false; mesh.isPickable = false;
  let count = 0;
  return {
    mesh, width: (high.x - low.x) / height, depth: (high.z - low.z) / height,
    place(x, y, z, tall, yaw, width = 1) {
      const copy = mesh.createInstance(`${kind}-${count++}`);
      copy.position.set(x, y, z); copy.rotation.y = yaw; copy.scaling.set(tall * width, tall, tall); copy.isPickable = false; copy.freezeWorldMatrix();
      return copy;
    },
  };
}
