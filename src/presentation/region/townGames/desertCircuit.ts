import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { PhysicsAggregate } from '@babylonjs/core/Physics/v2/physicsAggregate';
import { PhysicsShapeType } from '@babylonjs/core/Physics/v2/IPhysicsEnginePlugin';
import type { CameraView } from '../../babylon/followCamera';
import type { KnightMotionSample } from '../../babylon/knight';
import { createFolkFigure, type FolkFigure } from '../../city/folkFigure';
import {
  BIKE, DESERT_COURSE, LAP, airHeight, bikeHud, bikeResult, courseFrame, coursePoint, createBikeRace, stepBikeRace,
  type BikeEvent, type BikeState, type Rider, type Thing,
} from '../../../domain/minigames/desertBike';
import type { SoundCue } from '../../../domain/audio/soundCue';
import { STILL, createGameControls, dressWithProp, flat, type TownGame, type TownGameHost, type TownGameSession } from './townGame';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';

const FRAME = 1 / 60;
const SOUNDS: Record<BikeEvent, SoundCue> = {
  count: 'game.bike.count', go: 'game.bike.go', boost: 'game.bike.boost', ramp: 'game.bike.ramp', land: 'game.bike.land', crash: 'game.bike.crash',
  lap: 'game.bike.lap', 'final-lap': 'game.bike.lap', finish: 'stage.goal',
};
/** Draped things sit this far over the ground samples, so the terrain's own triangles never cover them. */
const LIFT = { road: .1, paint: .13, glow: .15 } as const;
const W = BIKE.halfWidth;
/** Where the double's capsule centre rides, over the seat, in the bike's frame. */
const KNIGHT_SEAT = { y: .95, z: -.12 } as const;
const BIKE_COLOURS = ['#2f6fd6', '#d64a2f', '#e0b52a', '#7a3fc9'] as const;

/**
 * 沙漠機車's circuit: a sand road ringing 綠洲之都 out past its palms (see the domain for why there), draped on the
 * land, with kerbs, lane dashes, a chequered line under a start arch north of the town, and the cacti, rocks, boost
 * strips and ramps the race is about. Four bikes; the knight's double rides the blue one, townsfolk the others.
 */
export function createDesertBike(host: TownGameHost): TownGame {
  const { scene } = host, casters: AbstractMesh[] = [], receivers: AbstractMesh[] = [];

  // The ground under the course, sampled once on a grid along and across it.
  const ROWS = Math.ceil(LAP), ROW = LAP / ROWS, SPAN = W + 3, COLS = Math.round(SPAN * 2) + 1;
  const table = new Float32Array(ROWS * COLS);
  for (let i = 0; i < ROWS; i++) for (let j = 0; j < COLS; j++) { const p = coursePoint(i * ROW, j - SPAN); table[i * COLS + j] = host.ground(p.x, p.z); }
  const heightAt = (s: number, l: number) => {
    const u = (((s % LAP) + LAP) % LAP) / ROW, i0 = Math.floor(u) % ROWS, i1 = (i0 + 1) % ROWS, fu = u - Math.floor(u);
    const v = Math.max(0, Math.min(COLS - 1.001, l + SPAN)), j0 = Math.floor(v), fv = v - j0;
    const a = table[i0 * COLS + j0] * (1 - fv) + table[i0 * COLS + j0 + 1] * fv, b = table[i1 * COLS + j0] * (1 - fv) + table[i1 * COLS + j0 + 1] * fv;
    return a + (b - a) * fu;
  };
  /** A rotation whose front is `f` and whose right is near `r`; the bike's lean turns it about its front. */
  const orient = (f: Vector3, r: Vector3, lean = 0, out = new Quaternion()) => {
    const up = Vector3.Cross(r, f).normalize(), right = Vector3.Cross(f, up).normalize();
    const tilted = up.scale(Math.cos(lean)).addInPlace(right.scale(Math.sin(lean)));
    return Quaternion.RotationQuaternionFromAxisToRef(Vector3.Cross(tilted, f).normalize(), tilted, f, out);
  };
  /** The course's frame at a point, sloped as the ground is. */
  const slopeFrame = (s: number, l: number) => {
    const c = courseFrame(s);
    const f = new Vector3(c.tx, heightAt(s + 1, l) - heightAt(s - 1, l), c.tz).normalize();
    const r = new Vector3(c.rx, (heightAt(s, l + 1) - heightAt(s, l - 1)) / 2, c.rz).normalize();
    return { c, f, r };
  };

  /** Rectangles in course coordinates (from s0 to s1, l0 to l1), laid over the ground as one mesh. */
  const drape = (name: string, pieces: readonly (readonly [number, number, number, number])[], lift: number, material: StandardMaterial, across = 99) => {
    const positions: number[] = [], indices: number[] = [];
    for (const [s0, s1, l0, l1] of pieces) {
      const n = Math.max(1, Math.ceil((s1 - s0) / ROW - 1e-6)), m = Math.max(1, Math.ceil((l1 - l0) / across - 1e-6)), base = positions.length / 3;
      for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
        const s = s0 + (s1 - s0) * i / n, l = l0 + (l1 - l0) * j / m, p = coursePoint(s, l);
        positions.push(p.x, heightAt(s, l) + lift, p.z);
      }
      for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = base + i * (m + 1) + j, b = a + m + 1; indices.push(a, b, a + 1, a + 1, b, b + 1); }
    }
    return finish(name, positions, indices, material);
  };
  /** Free quads in course coordinates (corners in order), laid over the ground: the chevrons. */
  const patches = (name: string, quads: readonly (readonly (readonly [number, number])[])[], lift: number, material: StandardMaterial) => {
    const positions: number[] = [], indices: number[] = [];
    for (const quad of quads) {
      const base = positions.length / 3;
      for (const [s, l] of quad) { const p = coursePoint(s, l); positions.push(p.x, heightAt(s, l) + lift, p.z); }
      indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
    return finish(name, positions, indices, material);
  };
  const finish = (name: string, positions: number[], indices: number[], material: StandardMaterial) => {
    const normals: number[] = [];
    VertexData.ComputeNormals(positions, indices, normals);
    // Whichever way the triangles wind, the lit side faces up.
    if (normals.length && normals[1] < 0) for (let i = 0; i < normals.length; i++) normals[i] = -normals[i];
    const data = new VertexData(); data.positions = positions; data.indices = indices; data.normals = normals;
    const mesh = new Mesh(name, scene); data.applyToMesh(mesh); mesh.material = material; mesh.isPickable = false; mesh.freezeWorldMatrix();
    receivers.push(mesh);
    return mesh;
  };
  const decal = (name: string, hex: string, glow = 0, bias = -2) => { const m = flat(scene, name, hex, glow); m.backFaceCulling = false; m.zOffset = bias; return m; };

  // The road, its kerbs, dashes between three loose lanes, and the chequered line.
  const roadPieces: [number, number, number, number][] = [];
  for (let s = 0; s < LAP; s += 40) roadPieces.push([s, Math.min(LAP, s + 40), -W, W]);
  drape('bike-road', roadPieces, LIFT.road, decal('bike-road', '#b98a58', .05, -1), 1.5);
  const kerbs: [number, number, number, number][][] = [[], []];
  for (let s = 0, k = 0; s < LAP; s += 2.5, k++) for (const side of [-1, 1]) kerbs[k % 2].push([s, Math.min(LAP, s + 2.5), side > 0 ? W : -W - .7, side > 0 ? W + .7 : -W]);
  drape('bike-kerb-red', kerbs[0], LIFT.paint, decal('bike-kerb-red', '#c8402e', .1));
  drape('bike-kerb-white', kerbs[1], LIFT.paint, decal('bike-kerb-white', '#f3efe6', .15));
  const dashes: [number, number, number, number][] = [];
  for (let s = 6; s < LAP - 4; s += 7) for (const l of [-W / 3, W / 3]) dashes.push([s, s + 3, l - .08, l + .08]);
  drape('bike-dashes', dashes, LIFT.paint, decal('bike-dashes', '#fff4dc', .25));
  const checks: [number, number, number, number][][] = [[], []], square = W / 6;
  for (let row = 0; row < 2; row++) for (let k = 0; k < 12; k++) checks[(row + k) % 2].push([row * square - square, row * square, -W + k * square, -W + (k + 1) * square]);
  drape('bike-line-black', checks[0], LIFT.paint, decal('bike-line-black', '#1b1b1b'));
  drape('bike-line-white', checks[1], LIFT.paint, decal('bike-line-white', '#f7f5ee', .25));

  // The start arch, over the line.
  const archMaterial = flat(scene, 'bike-arch', '#f2c64a', .12), bannerMaterial = flat(scene, 'bike-banner', '#c8402e', .1);
  const archHeight = 5.6, archFeet = [-1, 1].map(side => coursePoint(0, side * (W + 1.4)));
  const archBase = Math.max(...[-1, 1].map(side => heightAt(0, side * (W + 1.4))));
  const start = courseFrame(0), archYaw = Math.atan2(start.tx, start.tz);
  for (const [k, p] of archFeet.entries()) {
    const floor = heightAt(0, (k ? 1 : -1) * (W + 1.4)), tall = archBase + archHeight - floor;
    const pillar = CreateBox('bike-arch-pillar', { width: .6, height: tall, depth: .6 }, scene);
    pillar.position.set(p.x, floor + tall / 2, p.z); pillar.rotation.y = archYaw; pillar.material = archMaterial; pillar.isPickable = false; casters.push(pillar);
    new PhysicsAggregate(pillar, PhysicsShapeType.BOX, { mass: 0 }, scene);
  }
  const span = (W + 1.4) * 2 + .6, mid = coursePoint(0, 0);
  const beam = CreateBox('bike-arch-beam', { width: span, height: .5, depth: .6 }, scene);
  beam.position.set(mid.x, archBase + archHeight, mid.z); beam.rotation.y = archYaw; beam.material = archMaterial; beam.isPickable = false;
  const banner = CreateBox('bike-arch-banner', { width: span - 2.4, height: 1.1, depth: .2 }, scene);
  banner.position.set(mid.x, archBase + archHeight - .75, mid.z); banner.rotation.y = archYaw; banner.material = bannerMaterial; banner.isPickable = false;
  casters.push(beam, banner);

  // What lies on the road.
  const hash = (a: number, b: number) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
  /** Where the cactus and rock models go once they load: x, ground, z, turn, and a rock's width. */
  const cactusSpots: [number, number, number, number][] = [], rockSpots: [number, number, number, number, number][] = [];
  const cactusParts: Mesh[] = [], rockParts: Mesh[] = [], rampParts: Mesh[] = [], chevrons: [number, number][][] = [], pads: [number, number, number, number][] = [];
  DESERT_COURSE.forEach((t: Thing, i) => {
    const p = coursePoint(t.s, t.l), y = heightAt(t.s, t.l), turn = hash(i, 7) * Math.PI * 2;
    if (t.kind === 'cactus') {
      cactusSpots.push([p.x, y, p.z, turn]);
      const trunk = CreateCylinder('bike-cactus', { height: 2.3, diameterTop: .38, diameterBottom: .48, tessellation: 8 }, scene); trunk.position.set(p.x, y + 1.1, p.z); cactusParts.push(trunk);
      // Two arms, out sideways and up, at different heights.
      for (const [side, at, up] of [[1, .9, .7], [-1, 1.35, .55]] as const) {
        const ax = Math.cos(turn) * side, az = Math.sin(turn) * side;
        const out = CreateCylinder('bike-cactus', { height: .55, diameter: .26, tessellation: 6 }, scene);
        // Tipped from upright onto +Z, then turned to point out along the arm.
        out.position.set(p.x + ax * .4, y + at, p.z + az * .4); out.rotation.set(Math.PI / 2, Math.atan2(ax, az), 0);
        const rise = CreateCylinder('bike-cactus', { height: up, diameter: .26, tessellation: 6 }, scene); rise.position.set(p.x + ax * .65, y + at + up / 2 - .05, p.z + az * .65);
        cactusParts.push(out, rise);
      }
    } else if (t.kind === 'rock') {
      rockSpots.push([p.x, y, p.z, Math.atan2(courseFrame(t.s).tx, courseFrame(t.s).tz) + (hash(i, 9) - .5) * .6, t.half * 2.1]);
      const rock = CreateSphere('bike-rock', { diameter: 1, segments: 4 }, scene);
      rock.scaling.set(t.half * 2.1, .85 + hash(i, 3) * .4, 1.1 + hash(i, 5) * .4); rock.position.set(p.x, y + .25, p.z); rock.rotation.y = Math.atan2(courseFrame(t.s).tx, courseFrame(t.s).tz) + (hash(i, 9) - .5) * .6;
      rockParts.push(rock);
    } else if (t.kind === 'boost') {
      pads.push([t.s, t.s + t.length, t.l - t.half, t.l + t.half]);
      for (let k = 0; k < 3; k++) {
        // A chevron pointing down the road: two arms meeting ahead of their ends.
        const s0 = t.s + .7 + k * 1.7, h = t.half - .2, tip = .9, thick = .35;
        chevrons.push([[s0, t.l - h], [s0 + thick, t.l - h], [s0 + tip + thick, t.l], [s0 + tip, t.l]], [[s0 + tip, t.l], [s0 + tip + thick, t.l], [s0 + thick, t.l + h], [s0, t.l + h]]);
      }
    } else {
      // A wedge: a plank from the road up to its lip, a board down from the lip.
      const { f, r } = slopeFrame(t.s, t.l), foot = new Vector3(p.x, y, p.z), lipAt = coursePoint(t.s + t.length, t.l), rise = .95;
      const lip = new Vector3(lipAt.x, heightAt(t.s + t.length, t.l) + rise, lipAt.z), slope = lip.subtract(foot), length = slope.length();
      const plank = CreateBox('bike-ramp', { width: t.half * 2, height: .14, depth: length }, scene);
      plank.position.copyFrom(foot.add(slope.scale(.5))); plank.rotationQuaternion = orient(slope.normalize(), r);
      const back = CreateBox('bike-ramp', { width: t.half * 2, height: rise, depth: .14 }, scene);
      back.position.set(lip.x, lip.y - rise / 2, lip.z); back.rotationQuaternion = orient(f, r);
      rampParts.push(plank, back);
    }
  });
  const merge = (parts: Mesh[], name: string, hex: string, glow = 0) => {
    if (!parts.length) return;
    const mesh = Mesh.MergeMeshes(parts, true, true);
    if (!mesh) return;
    mesh.name = name; mesh.material = flat(scene, name, hex, glow); mesh.isPickable = false; mesh.freezeWorldMatrix(); casters.push(mesh);
    return mesh;
  };
  const cacti = merge(cactusParts, 'bike-cacti', '#4f8a3c', .05), rocks = merge(rockParts, 'bike-rocks', '#8c7058'); merge(rampParts, 'bike-ramps', '#d9822b', .08);
  dressWithProp(host, 'cactus', cacti ? [cacti] : [], model => cactusSpots.map(([x, y, z, turn], i) => model.place(x, y - .05, z, 2.8 + hash(i, 2) * .5, turn)));
  // As wide as the plain rock was (its solid's width), and a little taller, so nothing seems to stop the bike in mid-air.
  dressWithProp(host, 'desert-rocks', rocks ? [rocks] : [], model => rockSpots.map(([x, y, z, yaw, width]) => {
    const tall = .95; return model.place(x, y - .05, z, tall, yaw, width / (model.width * tall), 1.3 / (model.depth * tall));
  }));
  const padMaterial = decal('bike-boost-pad', '#3a2a1a', .05), glow = decal('bike-boost-glow', '#ffb02e', .9, -3);
  drape('bike-boost-pads', pads, LIFT.paint, padMaterial);
  patches('bike-boost-chevrons', chevrons, LIFT.glow, glow);

  // The bikes, with the knight's double and three townsfolk riding.
  interface BikeModel { root: TransformNode; wheels: TransformNode[]; spin: number }
  const makeBike = (k: number): BikeModel => {
    const root = new TransformNode(`bike-${k}`, scene), paint = flat(scene, `bike-paint-${k}`, BIKE_COLOURS[k], .12), dark = flat(scene, `bike-dark-${k}`, '#26231f');
    const part = (mesh: Mesh, x: number, y: number, z: number, material: StandardMaterial, parent: TransformNode = root) => { mesh.parent = parent; mesh.position.set(x, y, z); mesh.material = material; mesh.isPickable = false; casters.push(mesh); return mesh; };
    part(CreateBox('bike-body', { width: .34, height: .3, depth: 1.15 }, scene), 0, .58, 0, paint);
    part(CreateBox('bike-tank', { width: .4, height: .22, depth: .5 }, scene), 0, .8, .22, paint);
    part(CreateBox('bike-seat', { width: .3, height: .1, depth: .55 }, scene), 0, .82, -.3, dark);
    const fork = part(CreateCylinder('bike-fork', { height: .7, diameter: .07, tessellation: 6 }, scene), 0, .66, .55, dark); fork.rotation.x = -.35;
    part(CreateBox('bike-bars', { width: .72, height: .05, depth: .05 }, scene), 0, 1.0, .46, dark);
    part(CreateSphere('bike-lamp', { diameter: .16, segments: 6 }, scene), 0, .84, .66, flat(scene, `bike-lamp-${k}`, '#fff6c8', .9));
    const wheels = [.58, -.55].map((z, i) => {
      const pivot = new TransformNode(`bike-wheel-${k}-${i}`, scene); pivot.parent = root; pivot.position.set(0, .31, z);
      const tyre = part(CreateTorus('bike-tyre', { diameter: .5, thickness: .13, tessellation: 18 }, scene), 0, 0, 0, dark, pivot); tyre.rotation.z = Math.PI / 2;
      const hub = part(CreateCylinder('bike-hub', { height: .1, diameter: .2, tessellation: 6 }, scene), 0, 0, 0, paint, pivot); hub.rotation.z = Math.PI / 2;
      return pivot;
    });
    root.rotationQuaternion = new Quaternion(); root.setEnabled(false);
    return { root, wheels, spin: 0 };
  };
  const bikes = [0, 1, 2, 3].map(makeBike);
  // The Tripo bike, one copy per bike (not instances) so each can be tinted its rider's colour. Its wheels do not
  // turn; the plain bike's did.
  dressWithProp(host, 'dirt-bike', bikes.flatMap(b => b.root.getChildMeshes()), model => bikes.map((b, k) => {
    const copy = model.mesh.clone(`bike-model-${k}`, b.root, true);
    if (!copy) return model.mesh;
    copy.isVisible = true; copy.position.setAll(0); copy.rotation.setAll(0); copy.scaling.setAll(1);
    if (k > 0 && model.mesh.material instanceof PBRMaterial) {
      const paint = model.mesh.material.clone(`bike-model-paint-${k}`);
      paint.albedoColor = Color3.Lerp(Color3.White(), Color3.FromHexString(BIKE_COLOURS[k]), .55); copy.material = paint;
    }
    return copy;
  }));
  const riders: (FolkFigure | null)[] = [null, ...[1, 2, 3].map(k => {
    const model = host.folkModels[(k - 1) % Math.max(1, host.folkModels.length)];
    if (!model) return null;
    const f = createFolkFigure(scene, model, `bike-rider-${k}`);
    f.root.parent = bikes[k].root; casters.push(...f.meshes);
    return f;
  })];
  /** Seated, leaning to the bars. Under the bike's root, so the bike's slope and lean carry it. */
  const seat = (f: FolkFigure) => {
    f.place(0, .31, -.3, 0); f.sit();
    for (const side of ['L', 'R'] as const) { f.bend(`${side}_Upperarm`, -1.05); f.bend(`${side}_Forearm`, .35); f.bend(`${side}_Thigh`, -1.3); f.bend(`${side}_Calf`, 1.65); }
    f.bend('Spine01', .35);
  };

  const controls = createGameControls(['—', '煞車']);
  scene.onDisposeObservable.add(() => controls.dispose());
  let game: BikeState = createBikeRace(1), session: TownGameSession | null = null, playing = false, carry = 0, finished = false, lastHud = '', seconds = 0;
  let knight: TransformNode | null = null;
  const motion: KnightMotionSample = { ...STILL, airborne: true, verticalSpeed: 0 };
  const showPlay = (on: boolean) => { for (const b of bikes) b.root.setEnabled(on); for (const f of riders) f?.show(on); knight?.setEnabled(on); if (on) for (const f of riders) if (f) seat(f); };
  showPlay(false);

  const where = { x: 0, y: 0, z: 0 };
  const poseBike = (b: BikeModel, r: Rider, dt: number) => {
    const { c, f, r: right } = slopeFrame(r.s, r.l), p = coursePoint(r.s, r.l), y = heightAt(r.s, r.l) + airHeight(r);
    // Heading off the centre line as the bike slides across it; leaning into the bend and the swerve, and
    // wobbling in a crash.
    const v = Math.max(r.speed, 1), slip = Math.atan2(r.slide, v), cs = Math.cos(slip), sn = Math.sin(slip);
    const fwd = new Vector3(f.x * cs + right.x * sn, f.y, f.z * cs + right.z * sn).normalize(), side = new Vector3(right.x * cs - f.x * sn, right.y, right.z * cs - f.z * sn).normalize();
    const lean = r.crashed > 0 ? Math.sin(seconds * 24) * .4 * r.crashed : Math.max(-.6, Math.min(.6, .5 * Math.atan(r.speed * r.speed * c.bend / 9.8) + r.slide * .05));
    b.root.position.set(p.x, y, p.z); orient(fwd, side, lean, b.root.rotationQuaternion!);
    b.spin += r.speed * dt / .31;
    for (const w of b.wheels) w.rotation.x = b.spin;
  };
  const place = (dt: number) => {
    game.riders.forEach((r, k) => poseBike(bikes[k], r, dt));
    where.x = bikes[0].root.position.x; where.y = bikes[0].root.position.y; where.z = bikes[0].root.position.z;
  };
  const pulse = glow.emissiveColor.clone();

  let eye: Vector3 | null = null;
  const view: CameraView = {
    turn() { /* fixed: behind the bike */ },
    zoom() { /* fixed framing */ },
    place(camera, dt) {
      const you = game.riders[0], back = coursePoint(you.s - 7.5, you.l * .6), ahead = coursePoint(you.s + 9, you.l * .8);
      const lift = Math.max(heightAt(you.s - 7.5, you.l * .6) + 2.2, heightAt(you.s, you.l) + 3);
      const want = new Vector3(back.x, lift, back.z);
      if (!eye) eye = want.clone(); else eye.addInPlace(want.subtract(eye).scale(1 - Math.exp(-6 * dt)));
      const aspect = scene.getEngine().getAspectRatio(camera);
      camera.fov = Math.min(1.7, Math.max(.9, 2 * Math.atan(Math.tan(.6) / aspect))); camera.minZ = .2;
      camera.position.copyFrom(eye); camera.setTarget(new Vector3(ahead.x, heightAt(you.s + 9, you.l * .8) + 1, ahead.z));
    },
  };
  const report = () => {
    if (!session) return;
    const hud = bikeHud(game), key = JSON.stringify(hud);
    if (key !== lastHud) { lastHud = key; session.hud(hud); }
    const result = bikeResult(game);
    if (result && !finished) { finished = true; session.finish(result); }
  };

  return {
    id: 'desert-bike', casters, receivers, view,
    /** Shadows follow your bike round the ring. */
    get centre() { return where; },
    get playing() { return playing; },
    start(next) {
      session = next; game = createBikeRace(Date.now()); playing = true; finished = false; carry = 0; eye = null; lastHud = '';
      controls.setEnabled(true); showPlay(true);
      if (!knight) void host.knight('bike-knight', () => motion).then(node => {
        // Seated on the blue bike, facing its front (the knight's own front is -Z).
        knight = node; node.parent = bikes[0].root; node.position.set(0, KNIGHT_SEAT.y, KNIGHT_SEAT.z); node.rotation.set(0, Math.PI, 0); node.setEnabled(playing);
      });
      place(0); report();
    },
    stop() { playing = false; session = null; controls.setEnabled(false); showPlay(false); },
    suspend(on) { controls.setEnabled(playing && !on); },
    update(dt) {
      if (!playing) return;
      seconds += dt; carry += dt;
      const steer = controls.move().x, brake = controls.held('alt');
      for (let steps = 0; carry >= FRAME && steps < 6; steps++) {
        carry -= FRAME;
        stepBikeRace(game, { steer, brake }, FRAME);
        for (const event of game.events) host.playCue(SOUNDS[event]);
      }
      if (carry > FRAME) carry = 0;
      glow.emissiveColor.copyFrom(pulse.scale(.75 + .25 * Math.sin(seconds * 9)));
      place(dt); report();
    },
  };
}
