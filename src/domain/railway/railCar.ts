import { TRACK_OFFSET, linePoint, wrap } from './islandLine';
import { heading, type TrainState } from './timetable';

/**
 * A car of 環島線 and getting about in one. A car has its own axes: +Z ahead, +X to the left, Y up from the floor, so
 * walking in it is the same whether it stands or moves. The platforms are all on its right, between the two tracks.
 */
export interface CarPoint { readonly x: number; readonly y: number; readonly z: number }
/** Half the car's outside; its walls are WALL thick. */
export const CAR = { halfWidth: 2.1, halfLength: 7, wall: .12, height: 2.75 } as const;
export const CARS_PER_TRAIN = 2;
/** Between the middles of the two cars. */
export const CAR_SPACING = 14.8;
/** Doors on the right side: their middles along the car, and half their width. */
export const DOORS = [-4.6, 4.6] as const, DOOR_HALF = .95;
/** Two benches back to back down the middle, each facing its own window. */
export const BENCH = { halfWidth: .62, halfLength: 2.7, height: .46 } as const;
export const SEAT_X = .34, SEATS_Z = [-2.1, -1.05, 0, 1.05, 2.1] as const;
/** How near a body's middle comes to a wall, and how tall it stands. */
const BODY = .36, TALL = 1.95;
const INSIDE = CAR.halfWidth - CAR.wall - BODY, ENDS = CAR.halfLength - CAR.wall - BODY;
/** Past here a passenger stands on the platform. */
export const DOORSTEP = -(CAR.halfWidth + .08);

export interface CarPose { readonly x: number; readonly z: number; readonly floor: number; readonly yaw: number; /** Metres the floor climbs per metre ahead. */ readonly grade: number }
/** Where one of a train's cars hangs: `car` 0 is in front. */
export function carPose(train: Pick<TrainState, 'loop' | 'at'>, car: number): CarPose {
  const way = heading(train.loop), middle = train.at + way * CAR_SPACING * ((CARS_PER_TRAIN - 1) / 2 - car);
  const hanger = (d: number) => { const p = linePoint(wrap(middle + way * d)); return { x: p.x + way * Math.cos(p.yaw) * TRACK_OFFSET, z: p.z - way * Math.sin(p.yaw) * TRACK_OFFSET, floor: p.floor }; };
  // Hung at two points, so on a bend it is a chord of the track.
  const a = hanger(CAR.halfLength * .7), b = hanger(-CAR.halfLength * .7), span = Math.hypot(a.x - b.x, a.z - b.z);
  return { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, floor: (a.floor + b.floor) / 2, yaw: Math.atan2(a.x - b.x, a.z - b.z), grade: (a.floor - b.floor) / span };
}
export const toCar = (pose: CarPose, p: CarPoint): CarPoint => {
  const dx = p.x - pose.x, dz = p.z - pose.z, sin = Math.sin(pose.yaw), cos = Math.cos(pose.yaw), z = dx * sin + dz * cos;
  return { x: dx * cos - dz * sin, y: p.y - pose.floor - pose.grade * z, z };
};
export const fromCar = (pose: CarPose, p: CarPoint): CarPoint => {
  const sin = Math.sin(pose.yaw), cos = Math.cos(pose.yaw);
  return { x: pose.x + p.x * cos + p.z * sin, y: pose.floor + p.y + pose.grade * p.z, z: pose.z - p.x * sin + p.z * cos };
};
/** Turns a direction with the car: out of its axes, or with `-yaw` into them. */
export const turned = (v: { readonly x: number; readonly z: number }, yaw: number) => ({ x: v.x * Math.cos(yaw) + v.z * Math.sin(yaw), z: v.z * Math.cos(yaw) - v.x * Math.sin(yaw) });

const doorAt = (z: number, half: number) => DOORS.find(d => Math.abs(z - d) <= half);
/** Doors open this far let people through. */
const PASSABLE = .75;
/** Whether someone at this point, in a car's axes, has just stepped in through an open door. `y` is at the feet. */
export const stepsIn = (p: CarPoint, doors: number): boolean => doors >= PASSABLE && p.x > DOORSTEP && p.x < 0 && doorAt(p.z, DOOR_HALF) !== undefined && Math.abs(p.y) < 1.6;

export interface CarMove { readonly at: CarPoint; readonly velocity: CarPoint; readonly grounded: boolean; /** Has stepped out onto the platform. */ readonly out: boolean }
/** A step of walking about the car, all in its axes, with `at` at the feet: walls, benches, floor and ceiling stop it. */
export function moveInCar(at: CarPoint, velocity: CarPoint, doors: number, dt: number): CarMove {
  let x = at.x + velocity.x * dt, y = at.y + velocity.y * dt, z = at.z + velocity.z * dt, vx = velocity.x, vy = velocity.y, vz = velocity.z;
  const stop = (axis: 'x' | 'z') => { if (axis === 'x') vx = 0; else vz = 0; };
  const door = doorAt(at.z, DOOR_HALF - BODY + .1), through = doors >= PASSABLE && door !== undefined;
  if (at.x < -INSIDE - .01 && door !== undefined) {
    // In the doorway its sides hold, and shutting doors usher whoever is in it inside.
    const side = DOOR_HALF - BODY; if (Math.abs(z - door) > side) { z = door + Math.sign(z - door) * side; stop('z'); }
    if (!through) x = Math.max(x, at.x + 3 * dt);
  } else if (x < -INSIDE && !through) { x = -INSIDE; stop('x'); }
  if (x > INSIDE) { x = INSIDE; stop('x'); }
  if (Math.abs(z) > ENDS) { z = Math.sign(z) * ENDS; stop('z'); }
  let floor = 0;
  const wide = BENCH.halfWidth + BODY, long = BENCH.halfLength + BODY;
  if (Math.abs(x) < wide && Math.abs(z) < long) {
    if (at.y >= BENCH.height - .02) floor = BENCH.height;
    // Out by the side that is nearest.
    else if (wide - Math.abs(x) < long - Math.abs(z)) { x = (x < 0 ? -1 : 1) * wide; stop('x'); }
    else { z = (z < 0 ? -1 : 1) * long; stop('z'); }
  }
  if (y + TALL > CAR.height) { y = CAR.height - TALL; vy = Math.min(0, vy); }
  const grounded = y <= floor + .001 && vy <= 0;
  if (y <= floor) { y = floor; if (vy < 0) vy = 0; }
  return { at: { x, y, z }, velocity: { x: vx, y: vy, z: vz }, grounded, out: x < DOORSTEP };
}

export interface Seat { readonly x: number; readonly z: number; /** Which side it looks out of: 1 is left. */ readonly side: 1 | -1 }
export const SEATS: readonly Seat[] = [1, -1].flatMap(side => SEATS_Z.map(z => ({ x: side * SEAT_X, z, side: side as 1 | -1 })));
/** The free seat someone standing here can sit down on. */
export function seatNear(p: CarPoint): Seat | undefined {
  if (Math.abs(p.x) > 1.65 || p.y > .6) return undefined;
  const near = SEATS.filter(s => (s.side > 0) === (p.x > 0)).map(seat => ({ seat, d: Math.abs(seat.z - p.z) })).sort((a, b) => a.d - b.d)[0];
  return near.d < .8 ? near.seat : undefined;
}
/** Where someone getting up from a seat stands. */
export const besideSeat = (seat: Seat): CarPoint => ({ x: seat.side * (BENCH.halfWidth + BODY + .02), y: 0, z: seat.z });

/** How much of the way from one height or place to another stays between two others. */
const share = (from: number, to: number, low: number, high: number): number => to > high ? (high - from) / (to - from) : to < low ? (low - from) / (to - from) : 1;
const clamp = (v: number) => Math.max(0, Math.min(1, v));
/**
 * Keeps the camera in the car: how much of the way from `aim` to `eye`, in the car's axes, stays inside. Near the door
 * side it may trail out onto the platform, less and less the further in the passenger walks.
 */
export function cameraReach(aim: CarPoint, eye: CarPoint): number {
  const trail = doorAt(aim.z, DOOR_HALF) === undefined ? 0 : 7 * clamp((-aim.x - .6) / 1.5);
  return Math.max(.05, Math.min(share(aim.x, eye.x, -CAR.halfWidth + .3 - trail, CAR.halfWidth - .3), share(aim.y, eye.y, .25, CAR.height - .2), share(aim.z, eye.z, -CAR.halfLength + .35, CAR.halfLength - .35)));
}
/**
 * The same on a platform, in its axes with heights from its floor: the camera stays off the tracks, but whoever has just
 * stepped out of a car still has it behind them there.
 */
export function platformReach(aim: CarPoint, eye: CarPoint, edge: number): number {
  const trail = clamp((Math.abs(aim.x) - edge + 1.3) / 1.4), beyond = edge + trail * (TRACK_OFFSET + CAR.halfWidth - .3 - edge), out = Math.sign(aim.x) || 1;
  const low = out > 0 ? -edge : -beyond, high = out > 0 ? beyond : edge;
  return Math.max(.05, Math.min(share(aim.x, eye.x, low, high), Math.abs(eye.x) > edge ? share(aim.y, eye.y, .25, CAR.height - .2) : 1));
}
