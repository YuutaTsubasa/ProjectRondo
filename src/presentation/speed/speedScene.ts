import type { Engine } from '@babylonjs/core/Engines/engine';
import { Scene } from '@babylonjs/core/scene';
import { TargetCamera } from '@babylonjs/core/Cameras/targetCamera';
import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { CAPSULE_HALF } from '../babylon/capsule';
import type { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import type { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { createClouds } from '../babylon/clouds';
import { createWind } from '../babylon/wind';
import { applyClearDay } from '../babylon/clearDay';
import { createEnvironment } from '../babylon/environment';
import { driveKnightAnimation, loadKnight } from '../babylon/knight';
import { createAtmosphere } from '../babylon/postProcessing';
import { createShadows } from '../babylon/shadows';
import { exposeDevHandle } from '../babylon/devHandles';
import { loadTownModel, loadUnitModel, type TownModel } from '../city/townModels';
import { FOREST_MODELS, SPEED_PROPS, VOLCANO_MODELS, type ForestModel, type SpeedProps, type VolcanoModel } from './speedScenery';
import { createFootingMap } from '../../domain/region/shoreMap';
import { createTownSea } from '../town/townSea';
import { createHubAudio } from '../audio/hubAudio';
import { waitForAudioReadiness } from '../audio/audioReadiness';
import { pilot } from '../../domain/speed/speedPilot';
import type { SpeedStage } from '../../domain/speed/speedStage';
import { SPEED, charging, createSpeedRun, homingPoint, homingTarget, skipRoom, stepSpeedRun, type SpeedEvent, type SpeedInput, type SpeedRun } from '../../domain/speed/speedRun';
import { createSpeedAudio } from './speedAudio';
import { createSpeedEffects } from './speedEffects';
import { loadSpeedGuards } from './speedGuards';
import { createSpeedInput } from './speedInput';
import { createSpeedStance } from './speedStance';
import { SPEED_SEA_Y, createSpeedWorld } from './speedWorld';
import { dressDreamDay, dressForestDay, dressVolcanoDay } from './dreamSky';
import { ROOM_CELL } from '../../domain/puzzle/roomWalk';

/** Metres behind and above the feet. The height clears the top of a high beam, which the camera passes straight over. */
const CAMERA = { distance: 6, height: 3.4, lookAhead: 10, lookHeight: .8 } as const;
/** An ordinary jump lifts the camera half as far, which keeps the landing spot in view; a spring takes it along. */
const rise = (height: number) => height < 3 ? height * .5 : height - 1.5;
/** Only what stands near the knight casts: casters all along the route would stretch the shadow map until nothing shows. */
const CAST = { behind: 60, ahead: 130, every: 20 } as const;
const LEAN = { slide: 1, boost: -.32, run: -.12 } as const;
/** Side-on: how far to the right of the route the camera stands, how much higher, and how far ahead it looks. */
const SIDE = { distance: 16, height: 3, lead: 5 } as const;
/** In a push-block room: further back and high over the walls, looking down at the knight the way it came in. */
const ROOM = { distance: 9, height: 8.5, lookAhead: 2, lookHeight: 0 } as const;
/** How fast the knight turns to face its way, and the camera swings round behind it. */
const TURN = { knight: 14, camera: 4.5 } as const;
/** The shorter way round from one angle to another. */
const turnToward = (from: number, to: number, by: number) => { const d = Math.atan2(Math.sin(to - from), Math.cos(to - from)); return from + d * by; };

/**
 * Out of the city the air is clearer, to see the hills or the sea a long way off, and shade takes the colour
 * of what it lies on: grass on the meadow, sand on the coast. The grass moves in the wind.
 */
function dressOutdoorDay(scene: Scene, camera: TargetCamera, theme: 'meadow' | 'coast'): void {
  createWind(scene);
  // The land runs on to the horizon: the city's sky dome and far plane would cut the hills off in ragged lines.
  camera.maxZ = 3200;
  for (const name of ['sky', 'clouds']) scene.getMeshByName(name)!.scaling.setAll(6);
  scene.fogDensity = theme === 'meadow' ? .0011 : .001;
  const ambient = scene.getLightByName('ambient') as HemisphericLight, sun = scene.getLightByName('sun') as DirectionalLight;
  ambient.groundColor = theme === 'meadow' ? new Color3(.46, .56, .38) : new Color3(.66, .62, .52);
  sun.diffuse = theme === 'meadow' ? new Color3(1, .96, .84) : new Color3(1, .97, .88);
}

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
  /** Reads the player's input and advances the stage by `dt` seconds; call before rendering. */
  step(dt: number): SpeedEvent[];
  /** Input and sound start suspended; the mounted session resumes them. */
  suspendInput(on: boolean): void;
  dispose(): void;
}

/** A high-speed stage. Progress lives in the run; records and menus belong to CourseSession. */
export async function createSpeedScene(engine: Engine, stage: SpeedStage): Promise<SpeedScene> {
  const scene = new Scene(engine), owned: { dispose(): void }[] = [];
  const release = () => { for (const part of owned.splice(0).reverse()) part.dispose(); scene.dispose(); };
  try {
    scene.useRightHandedSystem = true;
    const { sun } = createEnvironment(scene, -1);
    scene.environmentIntensity = .5;
    const camera = new TargetCamera('speed-camera', Vector3.Zero(), scene);
    camera.minZ = .1; camera.maxZ = 1600;
    const [tower, townhouse, villa, wing] = await Promise.all((['tower', 'townhouse', 'villa', 'palace-wing'] as const).map(kind => loadTownModel(scene, kind)));
    // A dream lines its streets and harbour with the rest of the city's houses.
    const street = stage.theme === 'dream' ? await Promise.all((['house', 'shop', 'harbour-house'] as const).map(kind => loadTownModel(scene, kind))) : [];
    const load = async <K extends string>(folder: string, kinds: readonly K[]) => Object.fromEntries(await Promise.all(kinds.map(async kind => [kind, await loadUnitModel(scene, `/${folder}/${kind}.glb`, kind)] as const)));
    const props: SpeedProps = await load('parkour', SPEED_PROPS[stage.theme]);
    const forest = stage.theme === 'forest' ? await load('continent', FOREST_MODELS) as Record<ForestModel, TownModel> : undefined;
    const volcano = stage.theme === 'volcano' ? await load('continent', VOLCANO_MODELS) as Record<VolcanoModel, TownModel> : undefined;
    const shadows = createShadows(sun, camera, { maxZ: 90, cascades: 2 }), world = createSpeedWorld(scene, stage, { tower, townhouse, villa, wing, street, props, forest, volcano });
    const sound = createSpeedAudio(), music = sound.prepare();
    // A failed download is reported at the readiness wait below.
    owned.push(sound); music.catch(() => {});
    // As in the region: clears the stripes the shared bias leaves on stone.
    shadows.generator.bias = .002; shadows.generator.normalBias = .01;
    shadows.receive(...world.receivers);
    // Under the volcano's dream lies lava, not the sea.
    if (!volcano) {
      const middle = stage.at(stage.length / 2), sea = createTownSea(scene, world.footings.length ? createFootingMap(world.footings) : undefined);
      sea.position.set(middle.x, SPEED_SEA_Y, middle.z); sea.scaling.set(3, 1, 3);
    }
    createClouds(scene); createAtmosphere(scene, camera); applyClearDay(scene, sun); scene.fogDensity = .0014;
    if (stage.theme === 'meadow' || stage.theme === 'coast') dressOutdoorDay(scene, camera, stage.theme);
    if (stage.theme === 'dream') dressDreamDay(scene);
    if (stage.theme === 'forest') { createWind(scene); dressForestDay(scene); }
    if (volcano) { createWind(scene); dressVolcanoDay(scene); }

    let run = createSpeedRun(stage);
    const root = new TransformNode('player', scene), aim = createAim(scene);
    root.rotation.setAll(0);
    // The feet are placed below, so the foot planting is told they are already on the ground.
    const knight = await loadKnight(scene, root, shadows, () => root.position.y - CAPSULE_HALF);
    owned.push({ dispose: () => knight.release() });
    const motion = () => ({
      planarSpeed: run.walker ? run.walker.speed * ROOM_CELL : run.mode === 'rail' || run.sliding ? 0 : Math.abs(run.v), verticalSpeed: run.up,
      airborne: run.mode === 'air' || run.mode === 'homing', homing: run.mode === 'homing', homingEntrySeconds: .2, bounced: false,
    });
    const stopAnimation = driveKnightAnimation(scene, knight, motion, () => ({ walk: 3, run: run.walker ? 9 : Math.max(8, Math.min(20, Math.abs(run.v) * .45)), airtime: 2 * SPEED.jump / SPEED.gravity }));
    owned.push({ dispose: stopAnimation }, createHubAudio(scene, motion, knight, { music: false }));
    const stance = createSpeedStance(scene, root, () => run.mode === 'rail' ? 'rail' : run.sliding ? 'slide' : null), effects = createSpeedEffects(scene, camera);
    owned.push(stance);
    const guards = await loadSpeedGuards(scene, stage), input = createSpeedInput();
    owned.push(input);
    const scenery = [...world.casters, ...guards.meshes.flatMap(g => g.meshes.map(mesh => ({ s: g.s, mesh })))];
    let cast = new Set<(typeof scenery)[number]>(), castAt = -Infinity;
    const castNear = (s: number) => {
      if (Math.abs(s - castAt) < CAST.every) return;
      castAt = s;
      const near = new Set(scenery.filter(c => c.s > s - CAST.behind && c.s < s + CAST.ahead));
      for (const c of cast) if (!near.has(c)) shadows.generator.removeShadowCaster(c.mesh, false);
      for (const c of near) if (!cast.has(c)) shadows.cast(c.mesh);
      cast = near;
    };

    let side = 0, lean = 0, roll = 0, cameraD = 0, cameraHeight = 0, cameraBack = 0, fov = 1, trail = false, face = 0, look = 0, inRoom = 0;
    const pose = (dt: number) => {
      const ease = (rate: number) => 1 - Math.exp(-rate * dt), at = stage.at(run.s), feet = stage.position(run.s, run.d, run.y), afoot = run.mode === 'ground' || run.mode === 'rail';
      lean += ((run.sliding ? LEAN.slide : charging(run) ? LEAN.boost : Math.abs(run.v) > 20 ? LEAN.run : 0) + (afoot ? Math.atan(at.slope) * run.dir : 0) - lean) * ease(16);
      roll += (run.side * .025 - roll) * ease(12);
      // Which way the knight faces, from along the route toward its right: back along it, or in a room wherever it walks.
      const walker = run.walker, faceTo = walker ? walker.face : run.dir < 0 ? Math.PI : 0;
      face = dt >= 1 ? faceTo : turnToward(face, faceTo, ease(TURN.knight));
      // The knight faces -Z in its own frame, like every level's player root.
      root.rotation.set(walker ? 0 : lean, at.heading - face + Math.PI - run.side * .02 * run.dir, walker ? 0 : roll);
      const up = Vector3.TransformNormal(Vector3.Up(), root.computeWorldMatrix(true));
      root.position.set(feet.x, feet.y, feet.z).addInPlace(up.scaleInPlace(CAPSULE_HALF - stance.drop()));
      const flicker = run.invulnerable > 0 && Math.floor(run.invulnerable * 14) % 2 === 0 ? .4 : 1;
      for (const mesh of root.getChildMeshes()) mesh.visibility = flicker;
      if (trail !== charging(run)) { trail = charging(run); if (trail) knight.trail.start(); else knight.trail.stop(); }

      // The camera rides the route behind the knight, so a bend never swings it through anything.
      cameraD += (run.d * .85 - cameraD) * ease(9); cameraHeight += (rise(Math.max(-6, run.y - at.y)) - cameraHeight) * ease(10);
      // A knight lying in a slide would drop out of the bottom of the picture.
      cameraBack += ((run.sliding ? 1.5 : 0) - cameraBack) * ease(8);
      // Behind the knight the way it faces, swinging round when it turns; in a room, high over it the way it came in.
      const lookTo = walker ? (walker.view < 0 ? Math.PI : 0) : run.dir < 0 ? Math.PI : 0;
      look = dt >= 1 ? lookTo : turnToward(look, lookTo, ease(TURN.camera));
      inRoom += ((walker ? 1 : 0) - inRoom) * (dt >= 1 ? 1 : ease(3));
      const mix = (road: number, room: number) => road + (room - road) * inRoom, along = Math.cos(look), across = Math.sin(look);
      const speed = Math.abs(run.v), back = mix(CAMERA.distance + cameraBack + Math.min(speed, 70) * .006, ROOM.distance), behind = stage.at(run.s - back * along);
      const lead = mix(CAMERA.lookAhead, ROOM.lookAhead), ahead = stage.at(run.s + lead * along);
      const eye = stage.position(run.s - back * along, cameraD - back * across, Math.max(behind.y, at.y - back * .5) + cameraHeight + mix(CAMERA.height, ROOM.height));
      const look3 = stage.position(run.s + lead * along, cameraD + lead * across, (ahead.y + at.y) / 2 + cameraHeight + mix(CAMERA.lookHeight, ROOM.lookHeight));
      fov += ((52 + Math.min(speed, 72) * .14 + (charging(run) ? 4 : 0)) * Math.PI / 180 - fov) * ease(5);
      // Side-on, the camera stands off to the right of the route, level with the knight, and looks across at it.
      side += ((stage.side(run.s) ? 1 : 0) - side) * ease(2.5);
      if (side > .001) {
        const beside = stage.position(run.s + SIDE.lead * along, SIDE.distance, at.y + cameraHeight + SIDE.height), onto = stage.position(run.s + SIDE.lead * along, 0, at.y + cameraHeight + 1);
        for (const axis of ['x', 'y', 'z'] as const) { eye[axis] += (beside[axis] - eye[axis]) * side; look3[axis] += (onto[axis] - look3[axis]) * side; }
      }
      camera.fov = fov; camera.position.set(eye.x, eye.y, eye.z); camera.setTarget(new Vector3(look3.x, look3.y, look3.z));

      effects.update(run, dt);

      const target = homingTarget(run);
      aim.setEnabled(target !== null);
      if (target !== null) {
        const t = homingPoint(run, target), p = stage.position(t.s, t.d, t.launcher ? t.y - .5 : t.y);
        aim.position.set(p.x, p.y, p.z); aim.lookAt(camera.position, 0, Math.PI / 2); aim.scaling.setAll(Vector3.Distance(aim.position, camera.position) * .1);
      }
      world.update(run); guards.update(run, dt); castNear(run.s);
    };
    pose(1);
    let suspended = true, auto = false;
    const level: SpeedScene = {
      scene,
      get run() { return run; },
      restart() { run = createSpeedRun(stage); sound.reset(); effects.clear(); pose(1); },
      step(dt) {
        // The preview's autopilot does not walk rooms: it is put out past them.
        if (import.meta.env.DEV && auto && run.room !== null) skipRoom(run, 15);
        const down = new Set(run.downTargets), controls: SpeedInput = import.meta.env.DEV && auto ? pilot(run) : input.read(), events = stepSpeedRun(run, controls, effects.pace(dt));
        for (const i of run.downTargets) if (!down.has(i) && stage.targets[i].kind === 'crystal') world.strike(i);
        sound.hear(events); effects.hear(run, events);
        pose(events.includes('fall') ? 1 : dt);
        return events;
      },
      suspendInput(on) { if (scene.isDisposed || suspended === on) return; suspended = on; input.setEnabled(!on); sound.pause(on); },
      dispose: release,
    };
    exposeDevHandle(scene, 'course', { level, autopilot(on: boolean) { auto = on; } });
    await waitForAudioReadiness(() => music);
    return level;
  } catch (error) { release(); throw error; }
}
