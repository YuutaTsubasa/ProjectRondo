import type { Scene } from '@babylonjs/core/scene';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import '@babylonjs/core/Meshes/instancedMesh';
import type { InstancedMesh } from '@babylonjs/core/Meshes/instancedMesh';
import { loadModelContainer } from '../babylon/assetsAhead';
import { Matrix } from '@babylonjs/core/Maths/math.vector';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import '@babylonjs/loaders/glTF';

export type TownModelKind = 'house' | 'shop' | 'tower' | 'gate' | 'harbour-house' | 'townhouse' | 'villa' | 'palace-wing';
/** Metres from the camera at which a building's light copy takes over, where it has one. */
const FAR = 75;
/** A white-city building scaled to one metre tall, standing on the origin with its front towards +Z. */
export interface TownModel {
  readonly mesh: Mesh;
  /** Every mesh that may be drawn for it: the building and its light copy. */
  readonly drawn: readonly Mesh[];
  /** Width and depth of one that is a metre tall. */
  readonly width: number;
  readonly depth: number;
  /** `yaw` turns the front; `width` and `depth` stretch it. */
  place(x: number, y: number, z: number, height: number, yaw: number, width?: number, depth?: number): InstancedMesh;
}

/** Loads one of the user's Tripo buildings. Every placement is an instance of one hidden mesh. */
export function loadTownModel(scene: Scene, kind: TownModelKind): Promise<TownModel> {
  return loadUnitModel(scene, `/town/${kind}.glb`, kind);
}
const loaded = new WeakMap<Scene, Map<string, Promise<TownModel>>>();
/** Loads a one-mesh GLB (with an optional `-far` copy) packed by the Tripo importers, as a model a metre tall. A scene loads each file once. */
export function loadUnitModel(scene: Scene, url: string, kind: string): Promise<TownModel> {
  let models = loaded.get(scene);
  if (!models) loaded.set(scene, models = new Map());
  let model = models.get(url);
  if (!model) models.set(url, model = buildUnitModel(scene, url, kind));
  return model;
}
async function buildUnitModel(scene: Scene, url: string, kind: string): Promise<TownModel> {
  const container = await loadModelContainer(url, scene);
  container.addAllToScene();
  for (const material of container.materials) if (material instanceof PBRMaterial) { material.environmentIntensity = .3; material.directIntensity = .9; material.specularIntensity = .35; material.backFaceCulling = false; }
  const parts = container.meshes.filter((mesh): mesh is Mesh => mesh instanceof Mesh && mesh.getTotalVertices() > 0);
  const far = parts.find(part => part.name.endsWith('-far')), [mesh, ...others] = parts.filter(part => part !== far);
  if (!mesh || others.length) throw new Error(`Town model ${kind} should be one mesh`);
  const drawn = far ? [mesh, far] : [mesh];
  for (const part of drawn) {
    part.setParent(null); part.bakeCurrentTransformIntoVertices();
    // Left from the glTF node; an instance would copy it and ignore its own rotation.
    part.rotationQuaternion = null; part.refreshBoundingInfo();
  }
  const { minimum: low, maximum: high } = mesh.getBoundingInfo(), height = high.y - low.y;
  if (!(height > 0)) throw new Error(`Invalid town model bounds: ${kind}`);
  const unit = Matrix.Translation(-(low.x + high.x) / 2, -low.y, -(low.z + high.z) / 2).multiply(Matrix.Scaling(1 / height, 1 / height, 1 / height));
  for (const part of drawn) { part.bakeTransformIntoVertices(unit); part.name = `town-model-${kind}${part === far ? '-far' : ''}`; part.isVisible = false; part.isPickable = false; }
  if (far) mesh.addLODLevel(FAR, far);
  let count = 0;
  return {
    mesh, drawn, width: (high.x - low.x) / height, depth: (high.z - low.z) / height,
    place(x, y, z, tall, yaw, width = 1, depth = 1) {
      const copy = mesh.createInstance(`${kind}-${count++}`);
      copy.position.set(x, y, z); copy.rotation.y = yaw; copy.scaling.set(tall * width, tall, tall * depth); copy.isPickable = false; copy.freezeWorldMatrix();
      return copy;
    },
  };
}
