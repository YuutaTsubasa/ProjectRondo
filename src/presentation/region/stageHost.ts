import type { Scene } from '@babylonjs/core/scene';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import '@babylonjs/loaders/glTF';
import receipt from '../../../public/models/stage-host.json';

export const STAGE_HOST_MODEL = {
  url: `/models/stage-host.glb?v=${receipt.outputSha256.slice(0, 12)}`,
  /** The model is one metre tall. */
  height: 1.78,
  /** Same distance at which the block hosts disappear. */
  range: 85,
} as const;

/** Puts the modelled host, playing his idle, where the block figure of `stageId` stands. */
export async function createStageHost(scene: Scene, stageId: string): Promise<{ meshes: AbstractMesh[] }> {
  const container = await LoadAssetContainerAsync(STAGE_HOST_MODEL.url, scene);
  const standIn = scene.getMeshByName('region-activity-host-' + stageId), [idle] = container.animationGroups;
  if (!standIn || !idle) throw new Error(`No place or idle for stage host ${stageId}`);
  container.addAllToScene();
  const root = new TransformNode('region-stage-host-' + stageId, scene);
  for (const node of container.rootNodes) node.parent = root;
  // The model faces +X; hosts face south, towards whoever arrives.
  root.position.copyFrom(standIn.position); root.rotation.y = Math.PI / 2; root.scaling.setAll(STAGE_HOST_MODEL.height);
  standIn.setEnabled(false);
  for (const material of container.materials) if (material instanceof PBRMaterial) { material.environmentIntensity = .3; material.specularIntensity = .35; }
  const meshes = root.getChildMeshes().filter(mesh => mesh.getTotalVertices() > 0);
  for (const mesh of meshes) mesh.isPickable = false;
  idle.start(true);
  scene.onBeforeAnimationsObservable.add(() => {
    const camera = scene.activeCamera;
    const near = !!camera && Vector3.DistanceSquared(camera.globalPosition, root.position) < STAGE_HOST_MODEL.range ** 2;
    if (near === root.isEnabled()) return;
    root.setEnabled(near);
    if (near) idle.play(true); else idle.pause();
  });
  return { meshes };
}
