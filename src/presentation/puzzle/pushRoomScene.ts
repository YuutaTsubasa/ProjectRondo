import type { Engine } from '@babylonjs/core/Engines/engine';
import { Scene } from '@babylonjs/core/scene';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { HavokPlugin } from '@babylonjs/core/Physics/v2/Plugins/havokPlugin';
import { PhysicsAggregate } from '@babylonjs/core/Physics/v2/physicsAggregate';
import { PhysicsMotionType, PhysicsShapeType } from '@babylonjs/core/Physics/v2/IPhysicsEnginePlugin';
import '@babylonjs/core/Physics/joinedPhysicsEngineComponent';
import { createCharacterRig } from '../babylon/characterRig';
import { spawnCentreY } from '../babylon/capsule';
import { createClouds } from '../babylon/clouds';
import { createCrystals } from '../babylon/crystals';
import { createEnvironment } from '../babylon/environment';
import { loadHavok } from '../babylon/havokModule';
import { disposeLevel, type LevelParts } from '../babylon/levelTeardown';
import { createAtmosphere } from '../babylon/postProcessing';
import { createShadows } from '../babylon/shadows';
import { exposeDevHandle } from '../babylon/devHandles';
import { createHubAudio } from '../audio/hubAudio';
import { dressDreamDay } from '../speed/dreamSky';
import {
  DREAM_ROOMS, HEADINGS, blockAt, doorOpen, key, parseRoom, plateDown, push, startState, tileAt,
  type Cell, type Heading, type Room, type RoomState,
} from '../../domain/puzzle/pushRoom';

/**
 * A cell is 2 m square. The walls stand above a jump from the floor but low enough for the camera to look over: a
 * knight who gets over one anyway (off a block, with the second jump) finds only the drop, or a shut exit.
 */
const CELL = 2, WALL = 2.2, FLOOR = 1.2;
/** Rooms float apart in the dream's sky, each in its own patch of it. */
const APART = 60;
/** Holding the stick against a block this long pushes it, and it slides a cell in `SLIDE`. */
const PUSH_HOLD = .25, SLIDE = .18;
/** Close enough to a block's face to push it, and to the lever to strike it. */
const REACH = { face: .75, across: .7, lever: 2.1 } as const;
/** Below this the knight has fallen into a pit, and is put back at the room's door. */
const FALLEN = -5;
/** The camera looks down into the room, over its walls: a negative pitch is from above. */
const PITCH = -.8;

export interface PushRoomScene {
  readonly scene: Scene;
  /** Which room is open, and the seconds spent in it so far. */
  readonly room: number;
  readonly seconds: number;
  /** Puts the knight at the door of a room, set back as it began. */
  enter(room: number): void;
  /** Advances the room's puzzle by `dt`; true once the knight has walked out through its exit. */
  step(dt: number): boolean;
  suspendInput(on: boolean): void;
  dispose(): void;
}

function paint(scene: Scene, name: string, hex: string, glow = 0): StandardMaterial {
  const m = new StandardMaterial(name, scene), color = Color3.FromHexString(hex);
  m.diffuseColor = color; m.specularColor = new Color3(.08, .08, .08); m.emissiveColor = color.scale(glow);
  return m;
}

/** One room laid out in the scene: its fixed stone, and the blocks, plates, doors and lever that change. */
interface Built {
  readonly room: Room;
  readonly origin: Vector3;
  readonly blocks: Mesh[];
  readonly plates: { readonly letter: string; readonly mesh: Mesh }[];
  readonly doors: { readonly letter: string; readonly mesh: Mesh }[];
  lever: Mesh | null;
  readonly fills: Map<string, Mesh>;
}

/** The free-walking rooms of the White City's dream, entered from the dash through a veil and left by their exit. */
export async function createPushRoomScene(engine: Engine, canvas: HTMLCanvasElement): Promise<PushRoomScene> {
  const scene = new Scene(engine), parts: LevelParts = {};
  try {
    scene.useRightHandedSystem = true;
    const { sun } = createEnvironment(scene, -1);
    scene.enablePhysics(Vector3.Zero(), new HavokPlugin(true, await loadHavok()));
    const rooms = DREAM_ROOMS.map(parseRoom);
    const centre = (built: { origin: Vector3 }, [c, r]: Cell, y = 0) => built.origin.add(new Vector3(c * CELL, y, r * CELL));
    const spawnAt = (room: Room, i: number) => centre({ origin: new Vector3(i * APART, 0, 0) }, room.start, spawnCentreY(0));
    const rig = await createCharacterRig(scene, {
      canvas, spawn: spawnAt(rooms[0], 0), makeShadows: camera => createShadows(sun, camera, { maxZ: 60, cascades: 2 }),
      // Every surface is a collider the knight's own probes find.
      groundHeight: () => null, crystals: createCrystals(scene, []), descentFollow: false,
      cameraFraming: { distance: 13, height: 1.6, initialPitch: PITCH },
    });
    parts.rig = rig;
    const { player, follow, shadows } = rig;
    parts.audio = createHubAudio(scene, rig.readMotion, rig.knight, { music: false });
    createClouds(scene); createAtmosphere(scene, follow.camera); dressDreamDay(scene);
    sun.intensity = 1.5; scene.fogDensity = .0012;

    const marble = paint(scene, 'room-marble', '#f3eee6'), tiles = paint(scene, 'room-floor', '#a99cb4'), trim = paint(scene, 'room-trim', '#d9b25c', .15), base = paint(scene, 'room-base', '#c9bfd6');
    const stone = paint(scene, 'room-block', '#e59a4c'), plateUp = paint(scene, 'room-plate', '#3d7be0', .35), plateDown_ = paint(scene, 'room-plate-down', '#3fbf6a', .5);
    const doorShut = paint(scene, 'room-door', '#d4473b', .2), lever = paint(scene, 'room-lever', '#f1c232', .3), veil = paint(scene, 'room-veil', '#fff4fb', .9);
    veil.alpha = .5; veil.disableLighting = true;

    const solid = (mesh: Mesh, material: StandardMaterial, moving = false) => {
      mesh.material = material; mesh.isPickable = false;
      const body = new PhysicsAggregate(mesh, PhysicsShapeType.BOX, { mass: 0 }, scene).body;
      if (moving) { body.setMotionType(PhysicsMotionType.ANIMATED); body.disablePreStep = false; }
      shadows.cast(mesh); shadows.receive(mesh);
      return mesh;
    };
    const built: Built[] = rooms.map((room, i) => {
      const origin = new Vector3(i * APART, 0, 0), at = (cell: Cell, y = 0) => centre({ origin }, cell, y);
      const out: Built = { room, origin, blocks: [], plates: [], doors: [], lever: null, fills: new Map() };
      const ground = (cell: Cell, name: string) => { const slab = CreateBox(name, { width: CELL, height: FLOOR, depth: CELL }, scene); slab.position = at(cell, -FLOOR / 2); return solid(slab, tiles); };
      for (let r = 0; r < room.height; r++) for (let c = 0; c < room.width; c++) {
        const cell: Cell = [c, r], tile = tileAt(room, cell), name = `room${i}-${c}-${r}`;
        if (tile === 'pit') continue;
        if (tile === 'wall') {
          const wall = CreateBox(name, { width: CELL, height: WALL + FLOOR, depth: CELL }, scene);
          wall.position = at(cell, (WALL - FLOOR) / 2); solid(wall, marble);
          const cap = CreateBox(`${name}-cap`, { width: CELL + .1, height: .25, depth: CELL + .1 }, scene);
          cap.position = at(cell, WALL + .12); cap.material = trim; cap.isPickable = false;
          continue;
        }
        ground(cell, name);
        const letter = room.marks.get(key(cell));
        if (tile === 'plate') {
          const plate = CreateCylinder(`${name}-plate`, { diameter: 1.7, height: .16, tessellation: 32 }, scene);
          plate.position = at(cell, .08); plate.material = plateUp; plate.isPickable = false;
          out.plates.push({ letter: letter!, mesh: plate });
        }
        if (tile === 'door') {
          const door = CreateBox(`${name}-door`, { width: CELL, height: WALL, depth: .5 }, scene);
          door.position = at(cell, WALL / 2); out.doors.push({ letter: letter!, mesh: solid(door, doorShut, true) });
        }
        if (tile === 'lever') {
          const post = CreateCylinder(`${name}-lever`, { diameter: .5, height: 1.4, tessellation: 16 }, scene);
          post.position = at(cell, .7); solid(post, lever);
          const knob = CreateTorus(`${name}-knob`, { diameter: .9, thickness: .16, tessellation: 24 }, scene);
          knob.position = at(cell, 1.55); knob.material = lever; knob.isPickable = false;
          out.lever = post;
        }
      }
      // The room floats: a deep base under it, and past the exit a landing with a veil of light to walk into.
      const base_ = CreateBox(`room${i}-base`, { width: room.width * CELL, height: 3, depth: room.height * CELL }, scene);
      base_.position = at([(room.width - 1) / 2, (room.height - 1) / 2], -FLOOR - 6); base_.material = base; base_.isPickable = false;
      const beyond: Cell = [room.exit[0], room.exit[1] - 1];
      ground(beyond, `room${i}-landing`);
      const glow = CreateBox(`room${i}-veil`, { width: CELL * .9, height: 3.2, depth: .1 }, scene);
      glow.position = at(beyond, 1.6).add(new Vector3(0, 0, -CELL * .3)); glow.material = veil; glow.isPickable = false;
      for (const side of [-1, 1]) {
        const jamb = CreateBox(`room${i}-jamb${side}`, { width: .3, height: 3.6, depth: .4 }, scene);
        jamb.position = glow.position.add(new Vector3(side * CELL * .5, .2, 0)); solid(jamb, trim);
      }
      room.blocks.forEach((cell, b) => {
        const block = CreateBox(`room${i}-block${b}`, { size: CELL * .96 }, scene);
        block.position = at(cell, CELL * .48); out.blocks.push(solid(block, stone, true));
      });
      return out;
    });

    let current = 0, state: RoomState = startState(rooms[0]), seconds = 0, pushing = 0, sliding = 0, out = false;
    const slides: { mesh: Mesh; from: Vector3; to: Vector3; t: number }[] = [];
    let struck = false;
    /** Shows a room as its state has it: where the blocks are, which plates are down and which doors are open. */
    const show = (knight: Cell | null) => {
      const b = built[current];
      b.blocks.forEach((mesh, i) => {
        const cell = state.blocks[i];
        if (cell) { mesh.setEnabled(true); if (!slides.some(s => s.mesh === mesh)) mesh.position = centre(b, cell, CELL * .48); }
      });
      for (const p of b.plates) p.mesh.material = plateDown(b.room, state, p.letter, knight) ? plateDown_ : plateUp;
      for (const d of b.doors) {
        const target = doorOpen(b.room, state, d.letter, knight) ? -WALL / 2 - .1 : WALL / 2;
        d.mesh.position.y += (target - d.mesh.position.y) * Math.min(1, engine.getDeltaTime() / 1000 * 9);
      }
    };
    const reset = () => {
      const b = built[current];
      state = startState(b.room); slides.length = 0;
      for (const [, fill] of b.fills) { fill.physicsBody?.dispose(); fill.dispose(); }
      b.fills.clear();
      b.blocks.forEach((mesh, i) => { mesh.setEnabled(true); mesh.position = centre(b, b.room.blocks[i], CELL * .48); });
    };
    const place = () => {
      const b = built[current], to = centre(b, b.room.start, spawnCentreY(0));
      player.teleport(to);
      player.motion = { ...player.motion, facing: { x: 0, y: -1 } };
      player.root.rotation.y = 0; follow.snap(0, PITCH);
    };
    const cellOf = (p: Vector3): Cell => {
      const b = built[current];
      return [Math.round((p.x - b.origin.x) / CELL), Math.round((p.z - b.origin.z) / CELL)];
    };

    scene.onBeforeRenderObservable.add(() => {
      const dt = engine.getDeltaTime() / 1000, b = built[current], p = player.capsulePosition(), here = cellOf(p);
      for (const s of slides.slice()) {
        s.t = Math.min(1, s.t + dt / SLIDE);
        s.mesh.position = Vector3.Lerp(s.from, s.to, s.t * (2 - s.t));
        if (s.t >= 1) { slides.splice(slides.indexOf(s), 1); if (s.to.y < 0) s.mesh.setEnabled(false); }
      }
      if (p.y < FALLEN) { place(); return; }
      const grounded = !player.airborne && p.y < 2.5, knight = grounded ? here : null;
      // Out through the exit, never round it: the door has to be open as the knight crosses.
      const exitOpen = doorOpen(b.room, state, b.room.plan.exit, knight);
      if (exitOpen && knight && knight[0] === b.room.exit[0] && knight[1] === b.room.exit[1] - 1) out = true;
      // Leaning into a block: the stick held toward it, against its face, square to it.
      const stick = rig.axis(), { right, forward } = follow.planarBasis();
      const want = { x: stick.x * right.x + stick.y * forward.x, z: stick.x * right.z + stick.y * forward.z };
      let leaning: [number, Heading] | null = null;
      if (grounded && Math.hypot(want.x, want.z) > .4 && !slides.length) for (const h of Object.keys(HEADINGS) as Heading[]) {
        const [dc, dr] = HEADINGS[h], i = blockAt(state, [here[0] + dc, here[1] + dr]);
        if (i < 0 || (want.x * dc + want.z * dr) / Math.hypot(want.x, want.z) < .75) continue;
        const block = centre(b, state.blocks[i]!), along = (block.x - p.x) * dc + (block.z - p.z) * dr, across = Math.abs((block.x - p.x) * dr) + Math.abs((block.z - p.z) * dc);
        if (along - CELL / 2 < REACH.face && across < REACH.across) leaning = [i, h];
      }
      pushing = leaning ? pushing + dt : 0;
      if (leaning && pushing >= PUSH_HOLD) {
        pushing = 0;
        const [i, h] = leaning, next = push(b.room, state, i, h, here);
        if (next) {
          const mesh = b.blocks[i], to = next.blocks[i];
          if (to) slides.push({ mesh, from: mesh.position.clone(), to: centre(b, to, CELL * .48), t: 0 });
          else {
            // Into the pit: it slides over the edge and sinks to lie flush with the floor, which it now is.
            const [dc, dr] = HEADINGS[h], pit: Cell = [state.blocks[i]![0] + dc, state.blocks[i]![1] + dr];
            slides.push({ mesh, from: mesh.position.clone(), to: centre(b, pit, -CELL * .52), t: 0 });
            const fill = CreateBox(`room${current}-fill-${key(pit)}`, { width: CELL, height: FLOOR, depth: CELL }, scene);
            fill.position = centre(b, pit, -FLOOR / 2); solid(fill, stone); b.fills.set(key(pit), fill);
          }
          state = next;
        }
      }
      // A stroke of the sword at the lever puts the room back as it began.
      const swinging = player.swordSeconds !== null;
      if (swinging && !struck && b.lever && Vector3.Distance(new Vector3(p.x, 0, p.z), new Vector3(b.lever.position.x, 0, b.lever.position.z)) < REACH.lever) reset();
      struck = swinging;
      sliding = slides.length;
      show(knight);
    });
    // No pulling the camera in front of walls: it looks down from above them, and pulled in to the knight's back at
    // every wall beside the door, it would hide the room.

    const level: PushRoomScene = {
      scene,
      get room() { return current; },
      get seconds() { return seconds; },
      enter(room) {
        current = room; out = false; seconds = 0; pushing = 0;
        reset(); place();
      },
      step(dt) { seconds += dt; return out; },
      suspendInput(on) { rig.suspendInput(on); },
      dispose: () => disposeLevel(scene, parts),
    };
    exposeDevHandle(scene, 'rooms', { level, state: () => state, sliding: () => sliding });
    level.enter(0);
    return level;
  } catch (error) { disposeLevel(scene, parts); throw error; }
}
