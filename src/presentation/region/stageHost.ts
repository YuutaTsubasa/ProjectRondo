import type { Scene } from '@babylonjs/core/scene';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import type { AssetContainer } from '@babylonjs/core/assetContainer';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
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
/** Hosts further from the camera than this are hidden and stop animating. A telescope sees further. */
const RANGE = 85;
/** A host turns towards a player this close, at this many radians a second, and back once they leave. */
const NOTICE = 6, TURN = 2.6, SOUTH = Math.PI / 2;

/**
 * Tripo painted their skin and light hair alike, a pale peach, and the town's cool sky light turns both grey: the faces looked ill.
 * A warm glow of the texture's own colours gives the skin back its warmth; the hair comes out a light ash blond. The region's
 * light balance (regionScene.ts) leaves these materials alone.
 */
export function warmUp(material: PBRMaterial): void {
  material.environmentIntensity = .06; material.directIntensity = 1.4; material.specularIntensity = .2;
  material.emissiveTexture = material.albedoTexture; material.emissiveColor = new Color3(.4, .26, .18);
}

/** Stands a host, playing the idle, at every stage. Hosts in the same uniform share geometry and materials. */
export async function createStageHosts(scene: Scene): Promise<{ meshes: AbstractMesh[]; update(player: Vector3, dt: number): void }> {
  const load = async (uniform: ActivityHost['uniform']) => {
    const container = await LoadAssetContainerAsync(STAGE_HOST_MODELS[uniform].url, scene);
    for (const material of container.materials) if (material instanceof PBRMaterial) warmUp(material);
    return container;
  };
  // Only the uniforms some host wears are loaded.
  const uniforms = [...new Set(ACTIVITY_HOSTS.map(host => host.uniform))];
  const containers = Object.fromEntries(await Promise.all(uniforms.map(async uniform => [uniform, await load(uniform)] as const))) as Partial<Record<ActivityHost['uniform'], AssetContainer>>;
  const meshes: AbstractMesh[] = [];
  const hosts = ACTIVITY_HOSTS.map(({ stageId, uniform }, i) => {
    const place = REGION_INTERACTION_PLACES.find(p => p.id === stageId);
    const { rootNodes, animationGroups: [idle] } = containers[uniform]!.instantiateModelsToScene(name => `${name}-${stageId}`);
    if (!place || !idle) throw new Error(`No place or idle for stage host ${stageId}`);
    const root = new TransformNode('region-stage-host-' + stageId, scene);
    for (const node of rootNodes) node.parent = root;
    // The models face +X; hosts face south, towards whoever arrives.
    root.position.set(place.x, regionHeight(place.x, place.z), place.z); root.rotation.y = SOUTH; root.scaling.setAll(STAGE_HOST_MODELS[uniform].height);
    for (const mesh of root.getChildMeshes()) if (mesh.getTotalVertices() > 0) { mesh.isPickable = false; meshes.push(mesh); }
    // Spread over the loop, so that two hosts in sight do not move in step.
    idle.start(true); idle.goToFrame(idle.from + (idle.to - idle.from) * i / ACTIVITY_HOSTS.length);
    return { root, idle };
  });
  scene.onBeforeAnimationsObservable.add(() => {
    const camera = scene.activeCamera, range = camera ? RANGE * .8 / camera.fov : 0;
    for (const { root, idle } of hosts) {
      const near = !!camera && Vector3.DistanceSquared(camera.globalPosition, root.position) < range ** 2;
      if (near === root.isEnabled()) continue;
      root.setEnabled(near);
      if (near) idle.play(true); else idle.pause();
    }
  });
  return { meshes, update(player, dt) {
    for (const { root } of hosts) {
      if (!root.isEnabled()) continue;
      const dx = player.x - root.position.x, dz = player.z - root.position.z, distance = Math.hypot(dx, dz);
      const wanted = distance < NOTICE && distance > .3 && Math.abs(player.y - root.position.y) < 3 ? Math.atan2(-dz, dx) : SOUTH, off = Math.atan2(Math.sin(wanted - root.rotation.y), Math.cos(wanted - root.rotation.y));
      // Slows down into the pose, so a walking player is not tracked stiffly.
      if (Math.abs(off) > .002) root.rotation.y += Math.sign(off) * Math.min(Math.abs(off) * Math.min(1, dt * 5), TURN * dt);
    }
  } };
}
