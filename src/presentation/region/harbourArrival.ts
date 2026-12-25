import type { Scene } from '@babylonjs/core/scene';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import '@babylonjs/loaders/glTF';
import { SEA_Y } from '../../domain/city/cityPlan';
import { GUIDE_SPOT, VOYAGE_SECONDS, voyageAt } from '../../domain/story/opening';
import { CAPSULE_HALF } from '../babylon/capsule';
import type { CameraView } from '../babylon/followCamera';
import type { KnightMotionSample } from '../babylon/knight';
import { loadUnitModel } from '../city/townModels';
import { STAGE_HOST_MODELS, warmUp } from './stageHost';

/** The harbour's sailing boat, in the detail its deck is seen in, at this length, with this much of its height under water. */
export const BOAT_MODEL = '/continent/sailboat-close.glb';
export const BOAT_LENGTH = 15, DRAFT = .045;
/**
 * Where the knight stands: on the open deck between the mast and the forward hatch, in metres from the boat's middle at
 * the waterline. `up` is the deck there, as `tools/continent/import-close-boat.py` measures it.
 */
export const STAND = { right: -.9, forward: 1.1, up: 1.24 };
const STILL: KnightMotionSample = { planarSpeed: 0, verticalSpeed: 0, airborne: false, homing: false, homingEntrySeconds: null, bounced: false };
type Local = readonly [right: number, up: number, forward: number];
/** Each shot from its second on, in the boat's own frame: the eye drifts from one place to the other, looking at `at`. */
const SHOTS: readonly { readonly from: number; readonly eye: Local; readonly to: Local; readonly at: Local; readonly fov: number }[] = [
  { from: 0, eye: [-9, 7, -19], to: [-6, 6, -16], at: [0, 4, 14], fov: .85 },
  { from: 8, eye: [-4.2, 3.1, 5.2], to: [-3, 3.3, 6], at: [-.7, 2.2, 1], fov: .7 },
  { from: 14.5, eye: [-6.2, 3.6, -8], to: [-3.8, 3.3, -3.6], at: [-1.1, 3.3, 22], fov: .9 },
];

export interface HarbourArrival {
  readonly casters: readonly AbstractMesh[];
  readonly view: CameraView;
  readonly sailing: boolean;
  /** Sails in, reporting the seconds under way, until `land`. */
  sail(onSeconds: (seconds: number) => void): void;
  /** Leaves the boat at the pier and lets the camera go. */
  land(): void;
  update(player: Vector3, dt: number): void;
}

/** The boat with the hero on deck, if it is still to sail in, and the guide waiting on the quay. */
export async function createHarbourArrival(scene: Scene, voyage: boolean, knight: (name: string, motion: () => KnightMotionSample) => Promise<TransformNode>): Promise<HarbourArrival> {
  const casters: AbstractMesh[] = [], boat = new TransformNode('arrival-boat', scene);
  let hero: TransformNode | null = null;
  const loadBoat = async () => {
    const model = await loadUnitModel(scene, BOAT_MODEL, 'arrival-sailboat'), tall = BOAT_LENGTH / model.depth;
    // The model's bow is towards -Z; the boat sails towards its own +Z.
    const hull = model.place(0, -DRAFT * tall, 0, tall, Math.PI);
    hull.unfreezeWorldMatrix(); hull.parent = boat;
    hero = await knight('arrival-hero', () => STILL);
    hero.parent = boat; hero.position.set(-STAND.right, STAND.up + CAPSULE_HALF, STAND.forward); hero.rotation.y = Math.PI;
  };
  const loadGuide = async () => {
    const { url, height } = STAGE_HOST_MODELS.teal, container = await LoadAssetContainerAsync(url, scene);
    for (const material of container.materials) if (material instanceof PBRMaterial) warmUp(material);
    container.addAllToScene();
    const root = new TransformNode('harbour-guide', scene);
    for (const node of container.rootNodes) node.parent = root;
    root.position.set(GUIDE_SPOT.x, GUIDE_SPOT.y, GUIDE_SPOT.z); root.scaling.setAll(height);
    for (const mesh of root.getChildMeshes()) if (mesh.getTotalVertices() > 0) { mesh.isPickable = false; casters.push(mesh); }
    container.animationGroups[0]?.start(true);
    return root;
  };
  const [guide] = await Promise.all([loadGuide(), voyage ? loadBoat() : null]);
  boat.setEnabled(voyage);

  let seconds = 0, report: ((seconds: number) => void) | null = null;
  const moor = () => {
    const { x, z, yaw } = voyageAt(seconds);
    boat.position.set(x, SEA_Y + Math.sin(seconds * .9) * .12, z); boat.rotation.set(Math.sin(seconds * .7) * .02, yaw, Math.sin(seconds * .8) * .03);
  };
  moor();
  const place = ([right, up, forward]: Local) => {
    const { x, z, yaw } = voyageAt(seconds), s = Math.sin(yaw), c = Math.cos(yaw);
    // Level with the sea whatever the boat does, so the horizon does not roll.
    return new Vector3(x + s * forward - c * right, SEA_Y + up, z + c * forward + s * right);
  };
  return {
    casters,
    view: {
      turn() {}, zoom() {},
      place(camera) {
        const i = Math.max(0, SHOTS.findLastIndex(shot => seconds >= shot.from)), shot = SHOTS[i], until = SHOTS[i + 1]?.from ?? VOYAGE_SECONDS;
        const t = Math.min(1, (seconds - shot.from) / (until - shot.from)), eye = shot.eye.map((v, k) => v + (shot.to[k] - v) * t) as unknown as Local;
        // The shots are framed for a wide screen; an upright one sees at least a square of each.
        camera.fov = 2 * Math.atan(Math.tan(shot.fov / 2) * Math.max(1, 1 / scene.getEngine().getAspectRatio(camera))); camera.minZ = .3;
        camera.position.copyFrom(place(eye)); camera.setTarget(place(shot.at));
      },
    },
    get sailing() { return report !== null; },
    sail(onSeconds) { if (!voyage) return; seconds = 0; moor(); hero?.setEnabled(true); report = onSeconds; },
    land() { report = null; seconds = Math.max(seconds, VOYAGE_SECONDS); moor(); hero?.setEnabled(false); },
    update(player, dt) {
      if (boat.isEnabled()) { seconds += dt; moor(); }
      report?.(seconds);
      // The model faces +X.
      const dx = player.x - GUIDE_SPOT.x, dz = player.z - GUIDE_SPOT.z, off = Math.atan2(-dz, dx) - guide.rotation.y;
      if (Math.hypot(dx, dz) > .3) guide.rotation.y += Math.atan2(Math.sin(off), Math.cos(off)) * Math.min(1, dt * 4);
    },
  };
}
