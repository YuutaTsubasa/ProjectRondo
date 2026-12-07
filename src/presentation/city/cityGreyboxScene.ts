import type { Engine } from '@babylonjs/core/Engines/engine';
import { Scene } from '@babylonjs/core/scene';
import { Camera } from '@babylonjs/core/Cameras/camera';
import { TargetCamera } from '@babylonjs/core/Cameras/targetCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { HavokPlugin } from '@babylonjs/core/Physics/v2/Plugins/havokPlugin';
import { PhysicsRaycastResult } from '@babylonjs/core/Physics/physicsRaycastResult';
import type { PhysicsEngine } from '@babylonjs/core/Physics/v2/physicsEngine';
import '@babylonjs/core/Physics/joinedPhysicsEngineComponent';
import { createCharacterRig } from '../babylon/characterRig';
import { CAPSULE_HALF, spawnCentreY } from '../babylon/capsule';
import { createClouds } from '../babylon/clouds';
import { createCrystals } from '../babylon/crystals';
import { createEnvironment } from '../babylon/environment';
import { loadHavok } from '../babylon/havokModule';
import { disposeLevel, type LevelParts } from '../babylon/levelTeardown';
import type { Player } from '../babylon/playerController';
import { createAtmosphere } from '../babylon/postProcessing';
import { createShadows } from '../babylon/shadows';
import { deviceInput } from '../input/deviceInput';
import { createTownSea } from '../town/townSea';
import { CITY_ROUTES, CITY_SPAWN, SEA_Y, citySurfaceHeight, followRoute, outsideCity, type CityRouteId, type PlanPoint } from '../../domain/city/cityPlan';
import { createCityWorld } from './cityWorld';

/** Where to stand and the point to look toward; a negative `pitch` looks down. */
export interface CityView { readonly label: string; readonly at: PlanPoint; readonly toward: PlanPoint; readonly pitch?: number }
export const CITY_VIEWS: readonly CityView[] = [
  { label: '南門進城', at: [0, -47], toward: [0, 0] },
  { label: '白塔廣場', at: [-9, 37], toward: [14, 78] },
  { label: '前庭往下看', at: [72, 93], toward: [-20, 30] },
  { label: '引水橋上', at: [72, 300], toward: [8, 318] },
  { label: '北眺望台', at: [-50, 307], toward: [-88, 130], pitch: -.3 },
];
export interface CityGreybox {
  readonly scene: Scene;
  readonly player: Player;
  /** Seconds since the current autopilot run began; frozen once it arrives. */
  readonly run: { readonly id: CityRouteId | null; readonly seconds: number; readonly active: boolean };
  view(view: CityView): void;
  reset(): void;
  overhead(on: boolean): void;
  start(route: CityRouteId): void;
  stop(): void;
  dispose(): void;
}

const LEVEL_PITCH = .02;
const CAMERA_PADDING = .3, MIN_CAMERA_DISTANCE = .4;
/** Pulls the camera in front of anything solid between it and the player. */
function keepCameraClear(scene: Scene, camera: TargetCamera): void {
  const engine = scene.getPhysicsEngine() as PhysicsEngine, hit = new PhysicsRaycastResult();
  scene.onBeforeRenderObservable.add(() => {
    const aim = camera.getTarget().clone(), offset = camera.position.subtract(aim), distance = offset.length();
    if (distance <= MIN_CAMERA_DISTANCE) return;
    engine.raycastToRef(aim, aim.add(offset.scale((distance + CAMERA_PADDING) / distance)), hit);
    if (!hit.hasHit) return;
    const clear = Math.max(MIN_CAMERA_DISTANCE, Vector3.Distance(aim, hit.hitPointWorld) - CAMERA_PADDING);
    if (clear < distance) { camera.position.copyFrom(aim.add(offset.scale(clear / distance))); camera.setTarget(aim); }
  });
}

const OVERHEAD_HALF = 265;
/** North-up orthographic camera over the whole plan. */
function createOverheadCamera(scene: Scene): TargetCamera {
  const camera = new TargetCamera('city-overhead', new Vector3(10, 400, 140), scene);
  camera.upVector = new Vector3(0, 0, 1); camera.setTarget(new Vector3(10, 0, 140));
  camera.mode = Camera.ORTHOGRAPHIC_CAMERA; camera.maxZ = 600;
  return camera;
}

/** Walkable preview of the replanned city. Silent, and never touches saves or the playable town. */
export async function createCityGreybox(engine: Engine, canvas: HTMLCanvasElement): Promise<CityGreybox> {
  const scene = new Scene(engine), parts: LevelParts = {};
  try {
    scene.useRightHandedSystem = true;
    const { sun } = createEnvironment(scene, -1);
    // Untextured masses need a brighter shaded side than the finished town to read as shapes.
    sun.intensity = 1.9; scene.getLightByName('ambient')!.intensity = 1;
    scene.enablePhysics(Vector3.Zero(), new HavokPlugin(true, await loadHavok()));
    const world = createCityWorld(scene);
    createTownSea(scene).position.set(-830, SEA_Y, 0);
    const standing = ([x, z]: PlanPoint) => new Vector3(x, spawnCentreY(citySurfaceHeight(x, z, 60) ?? 0), z);
    const spawn = standing([CITY_SPAWN.x, CITY_SPAWN.z]);
    let playerY = spawn.y;
    const rig = await createCharacterRig(scene, {
      canvas, spawn, makeShadows: camera => createShadows(sun, camera, { maxZ: 110, cascades: 3 }),
      groundHeight: (x, z) => citySurfaceHeight(x, z, playerY + 1), crystals: createCrystals(scene, []),
      initialYaw: Math.PI, cameraFraming: { distance: 6.5, height: 1.25, initialPitch: LEVEL_PITCH }, descentFollow: false,
    });
    parts.rig = rig;
    const { player, follow } = rig;
    rig.shadows.cast(...world.casters); rig.shadows.receive(...world.receivers);
    createClouds(scene); createAtmosphere(scene, follow.camera); scene.fogDensity = .0016;
    const fogMode = scene.fogMode, above = createOverheadCamera(scene), backdrop = scene.meshes.filter(mesh => mesh.infiniteDistance);

    const run = { id: null as CityRouteId | null, seconds: 0, active: false };
    let waypoint = 0, safe = [spawn, spawn], sinceSafe = 0;
    const place = (to: Vector3, [towardX, towardZ]: PlanPoint, pitch = LEVEL_PITCH) => {
      const dx = towardX - to.x, dz = towardZ - to.z, length = Math.hypot(dx, dz), yaw = Math.atan2(-dx, -dz);
      player.teleport(to); playerY = to.y; safe = [to, to];
      player.motion = { ...player.motion, facing: { x: dx / length, y: dz / length } };
      player.root.rotation.y = yaw; follow.snap(yaw, pitch);
    };
    const stop = () => { if (run.active) { run.active = false; deviceInput.releaseTouch(); } };
    const overhead = (on: boolean) => { scene.activeCamera = on ? above : follow.camera; scene.fogMode = on ? Scene.FOGMODE_NONE : fogMode; for (const mesh of backdrop) mesh.setEnabled(!on); };
    const steer = (id: CityRouteId) => {
      const p = player.capsulePosition(), next = followRoute(CITY_ROUTES[id], waypoint, p.x, p.z);
      waypoint = next.index;
      if (next.done) { stop(); return; }
      const { right, forward } = follow.planarBasis(), x = next.x * right.x + next.z * right.z, y = next.x * forward.x + next.z * forward.z;
      deviceInput.touchAxis(x, y);
      deviceInput.touchLook(Math.atan2(x, y) * 12, 0);
    };
    scene.onBeforeRenderObservable.add(() => {
      const dt = engine.getDeltaTime() / 1000, p = player.capsulePosition();
      playerY = p.y;
      if (run.active && run.id) { run.seconds += dt; steer(run.id); }
      above.orthoTop = OVERHEAD_HALF; above.orthoBottom = -OVERHEAD_HALF;
      above.orthoRight = OVERHEAD_HALF * engine.getAspectRatio(above); above.orthoLeft = -above.orthoRight;
      if (outsideCity(p.x, p.y, p.z)) { player.teleport(safe[0]); follow.snap(); return; }
      sinceSafe += dt;
      const surface = citySurfaceHeight(p.x, p.z, p.y);
      if (sinceSafe > 1 && surface !== null && surface > SEA_Y + 2 && Math.abs(p.y - CAPSULE_HALF - surface) < .3) { safe = [safe[1], p]; sinceSafe = 0; }
    });
    keepCameraClear(scene, follow.camera);

    const city: CityGreybox = {
      scene, player, run, overhead, stop,
      view: v => { stop(); overhead(false); place(standing(v.at), v.toward, v.pitch); },
      reset: () => { stop(); overhead(false); place(spawn, [spawn.x, spawn.z + 10]); },
      start: id => {
        const route = CITY_ROUTES[id];
        stop(); overhead(false); place(standing(route[0]), route[1]);
        waypoint = 1; Object.assign(run, { id, seconds: 0, active: true });
      },
      dispose: () => { stop(); disposeLevel(scene, parts); },
    };
    rig.suspendInput(false);
    return city;
  } catch (error) { disposeLevel(scene, parts); throw error; }
}
