import type { Engine } from '@babylonjs/core/Engines/engine';
import { Scene } from '@babylonjs/core/scene';
import { TargetCamera } from '@babylonjs/core/Cameras/targetCamera';
import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { CAPSULE_HALF } from '../babylon/capsule';
import { createClouds } from '../babylon/clouds';
import { createEnvironment } from '../babylon/environment';
import { driveKnightAnimation, loadKnight } from '../babylon/knight';
import { createAtmosphere } from '../babylon/postProcessing';
import { createShadows } from '../babylon/shadows';
import { createTownSea } from '../town/townSea';
import { ROUTE_LENGTH, TARGETS, routeAt, routePosition } from '../../domain/speed/speedRoute';
import { SPEED, charging, createSpeedRun, homingTarget, stepSpeedRun, type SpeedEvent, type SpeedInput, type SpeedRun } from '../../domain/speed/speedRun';
import { createSpeedWorld } from './speedWorld';

/** Metres behind and above the feet. The height clears the top of a high beam, which the camera passes straight over. */
const CAMERA = { distance: 3.8, height: 3.2, lookAhead: 8, lookHeight: .7 } as const;
/** An ordinary jump lifts the camera half as far, which keeps the landing spot in view; a spring takes it along. */
const rise = (height: number) => height < 3 ? height * .5 : height - 1.5;
const LEAN = { slide: 1, boost: -.32, run: -.12 } as const;

/** A ring of constant size on screen. The game's own reticle has thin lines that vanish at the 20 m these dashes start from. */
function createAim(scene: Scene) {
  const ring = CreateTorus('speed-aim', { diameter: 1, thickness: .13, tessellation: 32 }, scene), paint = new StandardMaterial('speed-aim', scene);
  paint.disableLighting = true; paint.emissiveColor = new Color3(1, .12, .05); paint.fogEnabled = false;
  ring.material = paint; ring.renderingGroupId = 1; ring.isPickable = false;
  return ring;
}

export interface SpeedScene {
  readonly scene: Scene;
  readonly run: SpeedRun;
  restart(): void;
  /** Advances the stage by `dt` seconds; call before rendering. */
  step(input: SpeedInput, dt: number): SpeedEvent[];
  dispose(): void;
}

/** Greybox of the high-speed test stage. Silent, and never touches saves. */
export async function createSpeedScene(engine: Engine): Promise<SpeedScene> {
  const scene = new Scene(engine);
  try {
    scene.useRightHandedSystem = true;
    const { sun } = createEnvironment(scene, -1);
    sun.intensity = 1.9; scene.getLightByName('ambient')!.intensity = 1;
    const camera = new TargetCamera('speed-camera', Vector3.Zero(), scene);
    camera.minZ = .1; camera.maxZ = 1600;
    const shadows = createShadows(sun, camera, { maxZ: 70, cascades: 2 }), world = createSpeedWorld(scene);
    // Casters spread along 2.5 km stretch the shadow map until nothing shows, so only the knight casts.
    shadows.receive(...world.receivers);
    const middle = routeAt(ROUTE_LENGTH / 2), sea = createTownSea(scene);
    sea.position.set(middle.x, -8, middle.z); sea.scaling.set(3, 1, 3);
    createClouds(scene); createAtmosphere(scene, camera); scene.fogDensity = .0016;

    let run = createSpeedRun();
    const root = new TransformNode('player', scene), aim = createAim(scene);
    root.rotation.setAll(0);
    // The feet are placed below, so the foot planting is told they are already on the ground.
    const knight = await loadKnight(scene, root, shadows, () => root.position.y - CAPSULE_HALF);
    const stopAnimation = driveKnightAnimation(scene, knight, () => ({
      planarSpeed: run.mode === 'rail' || run.sliding ? 0 : Math.abs(run.v), verticalSpeed: run.up,
      airborne: run.mode === 'air' || run.mode === 'homing', homing: run.mode === 'homing', homingEntrySeconds: .2, bounced: false,
    }), () => ({ walk: 3, run: Math.max(8, Math.min(20, Math.abs(run.v) * .45)), airtime: 2 * SPEED.jump / SPEED.gravity }));

    let lean = 0, roll = 0, cameraD = 0, cameraHeight = 0, fov = 1, trail = false;
    const pose = (dt: number) => {
      const ease = (rate: number) => 1 - Math.exp(-rate * dt), at = routeAt(run.s), feet = routePosition(run.s, run.d, run.y), afoot = run.mode === 'ground' || run.mode === 'rail';
      lean += ((run.sliding ? LEAN.slide : charging(run) ? LEAN.boost : Math.abs(run.v) > 20 ? LEAN.run : 0) + (afoot ? Math.atan(at.slope) : 0) - lean) * ease(16);
      roll += (run.side * .025 - roll) * ease(12);
      // The knight faces -Z in its own frame, like every level's player root.
      root.rotation.set(lean, at.heading + Math.PI + (run.v < -1 ? Math.PI : 0) - run.side * .02, roll);
      const up = Vector3.TransformNormal(Vector3.Up(), root.computeWorldMatrix(true));
      root.position.set(feet.x, feet.y, feet.z).addInPlace(up.scaleInPlace(CAPSULE_HALF));
      const flicker = run.invulnerable > 0 && Math.floor(run.invulnerable * 14) % 2 === 0 ? .4 : 1;
      for (const mesh of root.getChildMeshes()) mesh.visibility = flicker;
      if (trail !== charging(run)) { trail = charging(run); if (trail) knight.trail.start(); else knight.trail.stop(); }

      // The camera rides the route behind the knight, so a bend never swings it through anything.
      cameraD += (run.d * .85 - cameraD) * ease(9); cameraHeight += (rise(Math.max(-6, run.y - at.y)) - cameraHeight) * ease(10);
      const speed = Math.abs(run.v), back = CAMERA.distance + Math.min(speed, 70) * .006, behind = routeAt(run.s - back);
      const eye = routePosition(run.s - back, cameraD, Math.max(behind.y, at.y - back * .5) + cameraHeight + CAMERA.height), ahead = routeAt(run.s + CAMERA.lookAhead);
      const look = routePosition(run.s + CAMERA.lookAhead, cameraD, (ahead.y + at.y) / 2 + cameraHeight + CAMERA.lookHeight);
      fov += ((52 + Math.min(speed, 72) * .14 + (charging(run) ? 4 : 0)) * Math.PI / 180 - fov) * ease(5);
      camera.fov = fov; camera.position.set(eye.x, eye.y, eye.z); camera.setTarget(new Vector3(look.x, look.y, look.z));

      const target = homingTarget(run);
      aim.setEnabled(target !== null);
      if (target !== null) {
        const t = TARGETS[target], p = routePosition(t.s, t.d, routeAt(t.s).y + t.y);
        aim.position.set(p.x, p.y, p.z); aim.lookAt(camera.position, 0, Math.PI / 2); aim.scaling.setAll(Vector3.Distance(aim.position, camera.position) * .1);
      }
      world.update(run);
    };
    pose(1);
    return {
      scene,
      get run() { return run; },
      restart() { run = createSpeedRun(); pose(1); },
      step(input, dt) {
        const events = stepSpeedRun(run, input, dt);
        pose(events.includes('fall') ? 1 : dt);
        return events;
      },
      dispose() { stopAnimation(); knight.release(); scene.dispose(); },
    };
  } catch (error) { scene.dispose(); throw error; }
}
