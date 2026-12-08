import type { Scene } from '@babylonjs/core/scene';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import '@babylonjs/loaders/glTF';
import { ACTIVITY_HOSTS, type ActivityHost } from '../../content/activityHosts';
import { REGION_INTERACTION_PLACES, regionHeight } from '../../domain/region/regionLayout';
import blue from '../../../public/models/stage-host.json';
import teal from '../../../public/models/stage-host-teal.json';

/** One model per uniform, each one metre tall before `height` scales it. */
export const STAGE_HOST_MODELS: Record<ActivityHost['uniform'], { readonly url: string; readonly height: number }> = {
  blue: { url: `/models/stage-host.glb?v=${blue.outputSha256.slice(0, 12)}`, height: 1.78 },
  teal: { url: `/models/stage-host-teal.glb?v=${teal.outputSha256.slice(0, 12)}`, height: 1.68 },
};
/** Hosts further from the camera than this are hidden and stop animating. */
const RANGE = 85;

/** Stands a host, playing the idle, at every stage. Hosts in the same uniform share geometry and materials. */
export async function createStageHosts(scene: Scene): Promise<{ meshes: AbstractMesh[] }> {
  const load = async (uniform: ActivityHost['uniform']) => {
    const container = await LoadAssetContainerAsync(STAGE_HOST_MODELS[uniform].url, scene);
    for (const material of container.materials) if (material instanceof PBRMaterial) { material.environmentIntensity = .3; material.specularIntensity = .35; }
    return container;
  };
  const [blueHost, tealHost] = await Promise.all([load('blue'), load('teal')]), containers = { blue: blueHost, teal: tealHost };
  const meshes: AbstractMesh[] = [];
  const hosts = ACTIVITY_HOSTS.map(({ stageId, uniform }, i) => {
    const place = REGION_INTERACTION_PLACES.find(p => p.id === stageId);
    const { rootNodes, animationGroups: [idle] } = containers[uniform].instantiateModelsToScene(name => `${name}-${stageId}`);
    if (!place || !idle) throw new Error(`No place or idle for stage host ${stageId}`);
    const root = new TransformNode('region-stage-host-' + stageId, scene);
    for (const node of rootNodes) node.parent = root;
    // The models face +X; hosts face south, towards whoever arrives.
    root.position.set(place.x, regionHeight(place.x, place.z), place.z); root.rotation.y = Math.PI / 2; root.scaling.setAll(STAGE_HOST_MODELS[uniform].height);
    for (const mesh of root.getChildMeshes()) if (mesh.getTotalVertices() > 0) { mesh.isPickable = false; meshes.push(mesh); }
    // Spread over the loop, so that two hosts in sight do not move in step.
    idle.start(true); idle.goToFrame(idle.from + (idle.to - idle.from) * i / ACTIVITY_HOSTS.length);
    return { root, idle };
  });
  scene.onBeforeAnimationsObservable.add(() => {
    const camera = scene.activeCamera;
    for (const { root, idle } of hosts) {
      const near = !!camera && Vector3.DistanceSquared(camera.globalPosition, root.position) < RANGE ** 2;
      if (near === root.isEnabled()) continue;
      root.setEnabled(near);
      if (near) idle.play(true); else idle.pause();
    }
  });
  return { meshes };
}
