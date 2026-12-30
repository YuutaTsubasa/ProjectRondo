import type { Scene } from '@babylonjs/core/scene';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { STATIONS } from '../../domain/railway/islandLine';
import {
  CAR, CARS_PER_TRAIN, DOORS, DOOR_HALF, besideSeat, cameraReach, carPose, fromCar, moveInCar, platformReach, seatNear, stepsIn, toCar, turned, type CarPoint, type CarPose, type Seat,
} from '../../domain/railway/railCar';
import { fromStation, stationHere, toStation, PLATFORM } from '../../domain/railway/stationPlan';
import { LOOPS, LOOP_NAMES, TRAINS_PER_LOOP, trainAt, type Loop, type TrainState } from '../../domain/railway/timetable';
import { CAPSULE_HALF } from '../babylon/capsule';
import type { FollowCamera } from '../babylon/followCamera';
import type { Player, Vehicle } from '../babylon/playerController';
import { createRailwayStations } from './railwayStations';
import { createRailwayTrack } from './railwayTrack';
import { LOOP_HEX, createRailCarParts } from './railCarModel';

/** What a passenger can do about a seat right now. */
export type SeatChoice = 'sit' | 'stand' | null;
/** The ride as the screens show it. */
export interface RideView { readonly seat: SeatChoice }
export interface IslandRailway {
  readonly casters: AbstractMesh[]; readonly receivers: AbstractMesh[];
  /** Runs the trains on, and whoever rides in one with them. Call first in a frame, before the camera and the player. */
  before(dt: number, player: Player, follow: FollowCamera): void;
  /** Steps on and off, doors and camera. Call once the player and the camera have moved. */
  after(player: Player, follow: FollowCamera): void;
  readonly riding: boolean;
  readonly seated: boolean;
  /** Null off the trains. */
  view(player: Player): RideView | null;
  /** Sits down on the seat at hand, or gets up. */
  useSeat(player: Player, follow: FollowCamera): boolean;
  /** Puts the player off, wherever that is: they are being taken elsewhere. */
  leave(player: Player): void;
  /** Where the player is, if that is on the line. */
  label(player: Player): string | null;
  /** For tests and pictures: the line's clock, in seconds. */
  clock: number;
  trains(): readonly TrainState[];
}

/** Trains further than this from the camera are not drawn. */
const DRAW = 1100, NEAR_GATES = 90, /** Door leaves are too small to miss further off than this. */ LEAVES = 260, SIT_LEAN = .1;
/** A seated passenger's head over the floor, and how far behind and above it they are watched from: further off, the bench would hide the view. */
const HEAD = 1.4, SEATED = { back: 1.2, up: .26 } as const;
interface Car { readonly node: TransformNode; readonly leaves: readonly { readonly at: number; readonly end: 1 | -1; readonly nodes: readonly AbstractMesh[] }[]; near: boolean; pose: CarPose }
interface Train { readonly loop: Loop; readonly index: number; readonly cars: readonly Car[]; state: TrainState }

export function createIslandRailway(scene: Scene, chime: () => void): IslandRailway {
  const track = createRailwayTrack(scene), stations = createRailwayStations(scene), parts = createRailCarParts(scene), casters: AbstractMesh[] = [];
  const trains: Train[] = LOOPS.flatMap(loop => Array.from({ length: TRAINS_PER_LOOP }, (_, index): Train => {
    const state = trainAt(loop, index, 0);
    return { loop, index, state, cars: Array.from({ length: CARS_PER_TRAIN }, (_, car): Car => {
      const name = `train-${loop}-${index}-${car}`, node = new TransformNode(name, scene), own = parts[loop];
      node.rotationQuaternion = null;
      const add = (source: Mesh) => { const m = source.createInstance(name); m.parent = node; m.isPickable = false; return m; };
      casters.push(add(own.body)); add(own.glass); add(own.light);
      const leaves = DOORS.flatMap(at => ([-1, 1] as const).map(end => ({ at, end, nodes: [add(own.leaf), add(own.pane)] })));
      return { node, leaves, near: true, pose: carPose(state, car) };
    }) };
  }));

  // The next stop, shown over both ends of the car being ridden.
  const texture = new DynamicTexture('rail-display', { width: 1024, height: 176 }, scene, true), screen = new StandardMaterial('rail-display', scene);
  screen.diffuseTexture = texture; screen.emissiveTexture = texture; screen.disableLighting = true; screen.emissiveColor = Color3.White(); texture.anisotropicFilteringLevel = 8;
  const displays = [1, -1].map(end => { const plane = CreatePlane('rail-display', { width: 2.4, height: .4125, sideOrientation: Mesh.BACKSIDE }, scene); plane.material = screen; plane.isPickable = false; plane.position.set(0, 2.52, end * (CAR.halfLength - CAR.wall - .03)); plane.rotation.y = end > 0 ? Math.PI : 0; plane.setEnabled(false); return plane; });
  let written = '';
  const display = (state: TrainState) => {
    const stopped = state.stopped !== null, at = STATIONS[stopped ? state.last : state.next], text = stopped ? at.name : state.seconds < 14 ? `即將抵達 ${at.name}` : `下一站 ${at.name}`, key = `${state.loop}${text}`;
    if (key === written) return; written = key;
    const ctx = texture.getContext() as CanvasRenderingContext2D | null; if (!ctx) return;
    ctx.fillStyle = '#101b33'; ctx.fillRect(0, 0, 1024, 176); ctx.fillStyle = LOOP_HEX[state.loop]; ctx.fillRect(0, 0, 200, 176);
    ctx.textBaseline = 'middle'; ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.font = '800 72px "Noto Sans TC", "Microsoft JhengHei", sans-serif'; ctx.fillText(LOOP_NAMES[state.loop].name, 100, 92);
    ctx.font = '700 74px "Noto Sans TC", "Microsoft JhengHei", sans-serif'; ctx.fillStyle = '#ffe2a6'; ctx.fillText(text, 612, 66); ctx.font = '600 32px "Noto Sans TC", sans-serif'; ctx.fillStyle = '#c4d3f0'; ctx.fillText(at.english, 612, 138);
    texture.update();
  };

  // Written once now: the world counts as loading for as long as any texture is still blank.
  display(trains[0].state);

  let clock = 0, ride: { readonly train: Train; readonly car: Car } | null = null, seat: Seat | null = null, leaving = false, since = 1;
  const place = (car: Car, state: TrainState, eye: Vector3) => {
    const { x, z, floor, yaw, grade } = car.pose, away = Math.hypot(x - eye.x, z - eye.z), near = away < LEAVES;
    car.node.setEnabled(away < DRAW); if (away >= DRAW) return;
    car.node.position.set(x, floor, z); car.node.rotation.set(-Math.atan(grade), yaw, 0);
    if (near !== car.near) { car.near = near; for (const { nodes } of car.leaves) for (const node of nodes) node.setEnabled(near); }
    if (near) for (const { at, end, nodes } of car.leaves) for (const node of nodes) node.position.set(-CAR.halfWidth - .035 * Math.min(1, state.doors * 10) + .06, 0, at + end * (DOOR_HALF / 2 + state.doors * DOOR_HALF * .94));
  };
  const feet = (player: Player): CarPoint => { const p = player.capsulePosition(); return { x: p.x, y: p.y - CAPSULE_HALF, z: p.z }; };
  const vehicle: Vehicle = {
    grounded: true,
    move(from, velocity, dt) {
      const { car, train } = ride!, { yaw } = car.pose;
      if (seat) return { position: from, velocity: { x: 0, y: 0, z: 0 } };
      const step = moveInCar(toCar(car.pose, { x: from.x, y: from.y - CAPSULE_HALF, z: from.z }), { ...turned(velocity, -yaw), y: velocity.y }, train.state.doors, dt), to = fromCar(car.pose, step.at);
      vehicle.grounded = step.grounded; if (step.out) leaving = true;
      return { position: { x: to.x, y: to.y + CAPSULE_HALF, z: to.z }, velocity: { ...turned(step.velocity, yaw), y: step.velocity.y } };
    },
  };
  const board = (player: Player, train: Train, car: Car) => { ride = { train, car }; leaving = false; vehicle.grounded = true; player.vehicle = vehicle; for (const d of displays) { d.parent = car.node; d.setEnabled(true); } display(train.state); };
  const alight = (player: Player) => { ride = null; seat = null; leaving = false; player.vehicle = null; for (const d of displays) d.setEnabled(false); };
  /** Brings the camera nearer what it looks at, to this share of the way. */
  const pull = ({ camera }: FollowCamera, reach: number) => { if (reach >= 1) return; const aim = camera.getTarget().clone(); camera.position.copyFrom(aim.add(camera.position.subtract(aim).scale(reach))); camera.setTarget(aim); };
  const face = (player: Player, x: number, z: number) => { player.motion = { ...player.motion, velocity: { x: 0, y: 0, z: 0 }, facing: { x, y: z } }; player.root.rotation.y = Math.atan2(-x, -z); };

  return {
    casters: [...track.meshes, ...stations.meshes], receivers: [...track.meshes, ...stations.meshes, ...LOOPS.map(loop => parts[loop].body)],
    get riding() { return ride !== null; }, get seated() { return seat !== null; },
    get clock() { return clock; }, set clock(value) { clock = value; },
    trains: () => trains.map(t => t.state),
    before(dt, player, follow) {
      clock += dt; since += dt;
      const eye = follow.camera.position, was = ride?.car.pose, doors = ride?.train.state.doors ?? 0;
      for (const train of trains) { train.state = trainAt(train.loop, train.index, clock); train.cars.forEach((car, i) => { car.pose = carPose(train.state, i); place(car, train.state, eye); }); }
      if (ride && was) {
        // Everything about the passenger goes with the car: place, heading and speed.
        const { pose } = ride.car, at = player.capsulePosition(), here = toCar(was, { x: at.x, y: at.y - CAPSULE_HALF, z: at.z }), to = fromCar(pose, here), turn = Math.atan2(Math.sin(pose.yaw - was.yaw), Math.cos(pose.yaw - was.yaw));
        player.shift(new Vector3(to.x, to.y + CAPSULE_HALF, to.z), turn); follow.shift(turn, to.y + CAPSULE_HALF - at.y);
        const { state } = ride.train; display(state);
        if (doors === 0 && state.doors > 0) chime();
      }
      const p = player.capsulePosition(), told = since > .5; if (told) since = 0;
      STATIONS.forEach((station, i) => {
        stations.showGates(i, Math.hypot(eye.x - station.x, eye.z - station.z) < LEAVES);
        if (Math.hypot(p.x - station.x, p.z - station.z) > NEAR_GATES) return;
        for (const loop of LOOPS) stations.gates(i, loop, Math.max(0, ...trains.map(t => t.loop === loop && t.state.stopped === i ? t.state.doors : 0)));
        if (told) stations.announce(i, clock);
      });
    },
    after(player, follow) {
      if (ride && leaving) alight(player);
      if (!ride) {
        const at = feet(player), here = stationHere(at);
        if (here === null) return;
        for (const train of trains) if (train.state.stopped === here) for (const car of train.cars) if (stepsIn(toCar(car.pose, at), train.state.doors)) { board(player, train, car); return; }
        // Gates that shut on somebody put them back on the platform.
        const station = STATIONS[here], local = toStation(station, at), edge = PLATFORM.halfWidth - .5;
        if (Math.abs(local.x) > edge + .12 && Math.abs(local.z) < PLATFORM.halfLength && !trains.some(t => t.state.stopped === here && (t.loop === 'inner') === (local.x > 0) && t.state.doors > .7)) {
          const back = fromStation(station, Math.sign(local.x) * edge, local.z); player.shift(new Vector3(back.x, at.y + CAPSULE_HALF, back.z), 0);
        }
        if (at.y > station.floor - .5 && Math.abs(local.z) < PLATFORM.halfLength) {
          const here = (p: Vector3) => ({ ...toStation(station, p), y: p.y - station.floor }), aim = follow.camera.getTarget();
          pull(follow, platformReach(here(aim), here(follow.camera.position), PLATFORM.halfWidth - .4));
        }
        return;
      }
      // The camera stays in the car.
      const { pose } = ride.car, camera = follow.camera, aim = camera.getTarget();
      if (seat) {
        const at = feet(player), look = camera.getTarget().subtract(camera.position).normalize(), head = new Vector3(at.x, at.y + HEAD + SEATED.up, at.z), eye = head.subtract(look.scale(SEATED.back));
        camera.position.copyFrom(head.add(eye.subtract(head).scale(cameraReach(toCar(pose, head), toCar(pose, eye))))); camera.setTarget(camera.position.add(look.scale(10)));
        return;
      }
      const reach = cameraReach(toCar(pose, aim), toCar(pose, camera.position));
      pull(follow, reach);
    },
    view: player => ride && { seat: seat ? 'stand' : seatNear(toCar(ride.car.pose, feet(player))) ? 'sit' : null },
    useSeat(player, follow) {
      if (!ride) return false;
      const { pose } = ride.car;
      if (seat) { const to = fromCar(pose, besideSeat(seat)); seat = null; player.shift(new Vector3(to.x, to.y + CAPSULE_HALF, to.z), 0); return true; }
      const found = seatNear(toCar(pose, feet(player))); if (!found) return false;
      seat = found;
      const to = fromCar(pose, { x: found.x + found.side * SIT_LEAN, y: 0, z: found.z }), out = turned({ x: found.side, z: 0 }, pose.yaw);
      player.shift(new Vector3(to.x, to.y + CAPSULE_HALF, to.z), 0); face(player, out.x, out.z);
      follow.snap(Math.atan2(-out.x, -out.z), -.06);
      return true;
    },
    leave(player) { if (ride) alight(player); },
    label(player) {
      if (ride) { const { state } = ride.train, { name, english } = LOOP_NAMES[state.loop]; return `環島線 ${name} 往${STATIONS[state.next].name} · ISLAND LINE ${english}`; }
      const here = stationHere(feet(player)); return here === null ? null : `${STATIONS[here].name}站 · ISLAND LINE`;
    },
  };
}
