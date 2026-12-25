import type { Scene } from '@babylonjs/core/scene';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import '@babylonjs/core/Meshes/instancedMesh';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateLathe } from '@babylonjs/core/Meshes/Builders/latheBuilder';
import type { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import type { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { obstacleOffset, type Obstacle, type SpeedStage } from '../../domain/speed/speedStage';
import type { Footing } from '../../domain/region/shoreMap';
import type { SpeedRun } from '../../domain/speed/speedRun';
import { createMasonry } from '../babylon/masonry';
import { createCrystals } from '../babylon/crystals';
import { createArch, createArchSpandrel, createDome } from '../palace/palaceArchitecture';
import { createSpeedCoins } from './speedCoins';
import { createSpeedGates } from './speedGates';
import { createSpeedRooms } from './speedRooms';
import { SPEED_SEA_Y, createSpeedKit, propObstacle, type SpeedKit } from './speedKit';
import type { TownModel } from '../city/townModels';
import { dressOutdoors } from './speedOutdoors';
import { merge } from './speedMerge';
import { createSkyline, createTowers, type SceneryModels } from './speedScenery';
import { createBoats, createGulls, type Boat, type Flock } from '../city/seaLife';
import { dressDream } from './speedDream';
import { dressForest, forestLauncher } from './speedForest';

const THICKNESS = 1.6, CHUNK = 80, BAY = 40, FOOTING = -20;
export { SPEED_SEA_Y };
/** The balustrade along both edges: its rail's top, and how far apart the balusters stand. */
const RAIL = { top: 1.14, from: .42, spacing: .42, inset: .24 } as const;

export interface SpeedWorld {
  readonly receivers: readonly Mesh[];
  /** Scenery by the distance along the route at which it stands, for choosing what casts a shadow. */
  readonly casters: readonly { readonly s: number; readonly mesh: Mesh }[];
  /** Where piers and towers stand in the sea. */
  readonly footings: readonly Footing[];
  update(run: SpeedRun): void;
  /** Plays a crystal's hit flash. */
  strike(target: number): void;
}

/** The course as a race: red is hit, blue is slid under, bright gold launches. Each theme dresses it its own way. */
export function createSpeedWorld(scene: Scene, stage: SpeedStage, models: SceneryModels): SpeedWorld {
  const kit = createSpeedKit(scene, stage), { palace, receivers, casters, footings, place, box } = kit, bright = kit.paint('bright', '#ffb81c', .8);
  const obstacles = stage.theme === 'city' || stage.theme === 'dream' ? dressCity(kit, models, bright) : stage.theme === 'forest' ? dressForest(kit, models, bright) : dressOutdoors(kit, models, bright);
  if (stage.theme === 'dream') dressDream(kit, models);
  for (const p of stage.pads) launcher(p.s, p.half, 5, .1);
  for (const p of stage.springs) if (stage.theme === 'forest') forestLauncher(kit, models, p.s, p.half); else if (models.props?.['city-spring']) cityLauncher(models.props['city-spring'], p.s, p.half); else launcher(p.s, p.half, 2.4, .5);
  /** A row of round marble springs, over the whole width of the road. */
  function cityLauncher(model: TownModel, s: number, half: number): void {
    const count = Math.max(1, Math.round((half * 2 - 1.2) / 3)), wide = (half * 2 - 1.2) / count, tall = .55, at = stage.at(s);
    for (let i = 0; i < count; i++) {
      const p = stage.position(s, -half + .6 + (i + .5) * wide, at.y - .04), across = Math.min(wide - .15, 3.2) / (model.width * tall);
      const drum = model.place(p.x, p.y, p.z, tall, at.heading, across, across);
      drum.unfreezeWorldMatrix(); drum.rotation.x = -Math.atan(at.slope); drum.freezeWorldMatrix();
    }
  }
  function launcher(s: number, half: number, depth: number, height: number): void {
    const width = half * 2 - 1.2, parts = [place(box(width, height, depth, bright), s, 0, height / 2)];
    // Arrows pointing the way on.
    for (let d = -width / 2 + 1.5; d <= width / 2 - 1.4; d += 2.4) for (const side of [-1, 1]) {
      const arm = CreateBox('speed-arrow', { width: .3, height: .06, depth: Math.min(1.8, depth * .6) }, scene); arm.material = palace.banner;
      place(arm, s, d + side * .5, height + .03); arm.rotation.y += side * .6; parts.push(arm);
    }
    // Tilted with the road, as the landing spot is.
    const slope = -Math.atan(stage.at(s).slope);
    for (const part of parts) part.rotation.x = slope;
    for (const mesh of merge(`speed-launcher-${s}`, parts)) mesh.freezeWorldMatrix();
  }

  const hung = stage.targets.flatMap((t, i) => t.kind === 'crystal' ? [i] : []);
  const crystals = createCrystals(scene, hung.map(i => { const t = stage.targets[i]; return stage.position(t.s, t.d, stage.at(t.s).y + t.y); }));
  const jewels = hung.map((target, i) => ({ target, meshes: [`crystal_${i}`, `crystalCore_${i}`].map(name => scene.getMeshByName(name)!) }));
  const coins = createSpeedCoins(scene, stage), gates = createSpeedGates(kit), doors = createSpeedRooms(kit);

  // Straight below the knight, whatever the sun does: where a jump will land.
  const spot = CreateCylinder('speed-spot', { height: .02, diameter: 1.5, tessellation: 24 }, scene), shade = new StandardMaterial('speed-shade', scene);
  shade.disableLighting = true; shade.emissiveColor = new Color3(.02, .03, .06); shade.alpha = .4; spot.material = shade;

  return {
    receivers, casters, footings,
    strike(target) { crystals.flash(hung.indexOf(target)); },
    update(run) {
      shade.alpha = run.mode === 'ground' ? .12 : .42; spot.setEnabled(run.mode !== 'rail' && !!stage.roadAt(run.s)); place(spot, run.s, run.d, .05); spot.rotation.x = -Math.atan(stage.at(run.s).slope);
      stage.obstacles.forEach((o, i) => { if (o.sweep) place(obstacles[i], o.s, obstacleOffset(o, run.time), 0); });
      for (const { target, meshes } of jewels) for (const mesh of meshes) mesh.setEnabled(!run.downTargets.has(target));
      coins.update(run); gates.update(run); doors.update(run);
    },
  };
}

/** The white palace: marble causeways on viaducts over the sea, towers standing in it and the city on its island. */
function dressCity(kit: SpeedKit, models: SceneryModels, bright: PBRMaterial): Mesh[] {
  const { scene, stage, palace, receivers, casters, footings, paint, place, box, column, strip, centre } = kit, slabs = createMasonry(scene, 'paving'), blocks = createMasonry(scene, 'wall');
  slabs.albedoColor = Color3.FromHexString('#d9d0be').toLinearSpace();
  // Piers are seen from afar, so their blocks are large.
  blocks.albedoColor = Color3.FromHexString('#d2c7b3').toLinearSpace();
  for (const texture of [blocks.albedoTexture, blocks.bumpTexture] as Texture[]) texture.uScale = texture.vScale = .25;
  const red = paint('red', '#c8321f', .35), blue = paint('blue', '#2258d8', .45), seam = paint('seam', '#8f8a80', 0);
  // The banners were the palace's dark navy, which reads black against the sky; the lamps glow a little by day.
  const pennant = paint('pennant', '#2c64b6', .12), lamp = paint('lamp', '#ffe3a6', .9);
  /** A turned baluster, reaching from the kerb to the rail; each road chunk draws its own as thin instances. */
  const tall = RAIL.top - .1 - RAIL.from;
  const balusterShape = [[0, 0], [.1, 0], [.1, .06], [.06, .1], [.05, .18], [.1, .3], [.085, .42], [.05, .5], [.06, .56], [.1, .58], [.1, tall], [0, tall]].map(([x, y]) => new Vector3(x, y, 0));
  const baluster = (name: string) => { const mesh = CreateLathe(name, { shape: balusterShape, tessellation: 8, sideOrientation: Mesh.DOUBLESIDE }, scene); mesh.material = palace.light; mesh.isPickable = false; return mesh; };
  const foot = (s: number, width: number, depth: number) => { const { x, z, heading } = stage.at(s); footings.push({ x, z, width, depth, turn: heading }); };
  /** Nothing else of the route passes below this part of it. */
  const clearBelow = (s: number, y: number) => { const at = stage.at(s); return !centre.some(p => Math.abs(p.s - s) > 60 && p.y < y && Math.hypot(p.x - at.x, p.z - at.z) < 18); };
  /** Side-on, a balustrade or a lamp post would stand between the camera and the knight. */
  const railed = (s: number) => !stage.side(s);

  stage.roads.forEach((road, index) => {
    const { half } = road;
    for (let from = road.from; from < road.to; from += CHUNK) {
      const end = Math.min(road.to, from + CHUNK), parts: Mesh[] = [], steps: [number, number][] = [];
      for (let s = from; s < end; s += 4) steps.push([s, Math.min(end, s + 4)]);
      parts.push(strip(slabs, t => steps.forEach(([a, b]) => t.add(a, b, [-half, 0], [half, 0], 0, 1))));
      parts.push(strip(palace.light, t => steps.forEach(([a, b]) => {
        for (const side of [-1, 1]) {
          t.add(a, b, [side * half, .42], [side * (half - .45), .42], 0, 1);
          t.add(a, b, [side * (half - .45), 0], [side * (half - .45), .42], -side, 0);
          if (!railed(a)) continue;
          // The balustrade's rail, on the balusters.
          const inner = side * (half - RAIL.inset - .16), outer = side * (half - RAIL.inset + .16), low = RAIL.top - .1;
          t.add(a, b, [inner, RAIL.top], [outer, RAIL.top], 0, 1);
          t.add(a, b, [inner, low], [inner, RAIL.top], -side, 0); t.add(a, b, [outer, low], [outer, RAIL.top], side, 0);
          t.add(a, b, [inner, low], [outer, low], 0, -1);
        }
      })));
      parts.push(strip(blocks, t => {
        steps.forEach(([a, b]) => {
          t.add(a, b, [-half, -THICKNESS], [half, -THICKNESS], 0, -1);
          for (const side of [-1, 1]) t.add(a, b, [side * half, .42], [side * half, -THICKNESS], side, 0);
        });
      }));
      // Cross joints and a blue runner are what the eye reads speed from.
      parts.push(strip(seam, t => { for (let s = Math.ceil(from / 8) * 8; s + .25 < end; s += 8) t.add(s, s + .25, [-half + .5, .012], [half - .5, .012], 0, 1); }));
      parts.push(strip(palace.banner, t => steps.forEach(([a, b]) => { for (const side of [-1, 1]) t.add(a, b, [side * (half - .95), .016], [side * (half - .6), .016], 0, 1); })));
      parts.push(strip(palace.gold, t => steps.forEach(([a, b]) => { for (const side of [-1, 1]) t.add(a, b, [side * (half + .02), -.25], [side * (half + .02), -.4], side, 0); })));
      for (const edge of [road.from, road.to]) if (edge >= from && edge <= end) {
        parts.push(place(box(half * 2, THICKNESS - .02, .3, palace.light), edge === road.from ? edge + .14 : edge - .14, 0, -THICKNESS / 2 - .02));
      }
      const gates = [...stage.checkpoints.slice(1).map(c => c.s), stage.goal], balusters = baluster(`speed-balusters-${index}-${from}`);
      for (let s = from + RAIL.spacing / 2; s < end; s += RAIL.spacing) {
        if (!railed(s) || s < road.from + .4 || s > road.to - .4 || gates.some(g => Math.abs(g - s) < 1.4) || (s + 10) % 20 < .7 || (s + 10) % 20 > 19.3) continue;
        const at = stage.at(s);
        for (const side of [-1, 1]) {
          const p = stage.position(s, side * (half - RAIL.inset), at.y + RAIL.from);
          balusters.thinInstanceAdd(Matrix.Compose(Vector3.One(), Quaternion.FromEulerAngles(0, at.heading, 0), new Vector3(p.x, p.y, p.z)), false);
        }
      }
      balusters.thinInstanceBufferUpdated('matrix'); balusters.thinInstanceRefreshBoundingInfo(); balusters.freezeWorldMatrix();
      receivers.push(balusters); casters.push({ s: (from + end) / 2, mesh: balusters });
      for (let s = Math.ceil((from - 10) / 20) * 20 + 10; s < end; s += 20) if (s > road.from + 4 && s < road.to - 4 && railed(s)) for (const side of [-1, 1]) {
        const d = side * (half + .5);
        parts.push(place(column(5, .3, palace.light), s, d, -.1));
        // A lantern hangs over the road from every post; every other post flies a banner as well.
        parts.push(place(box(.09, .09, .95, palace.gold), s, d - side * .45, 4.35), place(box(.05, .32, .05, palace.gold), s, d - side * .85, 4.16));
        parts.push(place(box(.3, .42, .3, lamp), s, d - side * .85, 3.8), place(box(.38, .07, .38, palace.gold), s, d - side * .85, 4.04), place(box(.24, .06, .24, palace.gold), s, d - side * .85, 3.57));
        if (Math.round((s - 10) / 20) % 2 === 0) {
          parts.push(place(box(.62, .07, .1, palace.gold), s - .34, d, 3.6), place(box(.54, 1.7, .05, pennant), s - .34, d, 2.7));
          const tail = CreateCylinder('speed-pennant-tail', { height: .05, diameterTop: 0, diameterBottom: .76, tessellation: 3 }, scene);
          tail.material = pennant; tail.rotation.set(Math.PI / 2, 0, Math.PI); tail.bakeCurrentTransformIntoVertices(); tail.scaling.set(1, .5, 1); tail.bakeCurrentTransformIntoVertices();
          parts.push(place(tail, s - .34, d, 1.75));
        }
        const finial = createDome('speed-finial', { radius: .3, height: .45, segments: 12 }, scene); finial.material = palace.gold;
        parts.push(place(finial, s, d, 4.9));
      }
      // A viaduct underneath, left out wherever the route passes below itself.
      for (let s = Math.ceil(from / BAY) * BAY; s < end; s += BAY) {
        const at = stage.at(s), top = at.y - THICKNESS;
        if (!clearBelow(s, at.y - 5)) continue;
        if (s >= road.from + 2 && s <= road.to - 2) {
          foot(s, half * 2 - 2, 3);
          parts.push(place(box(half * 2 - 2, top - FOOTING, 3, blocks), s, 0, (FOOTING - top) / 2 - THICKNESS));
          parts.push(place(box(half * 2 - 1.2, .5, 3.8, palace.light), s, 0, -THICKNESS - 13));
          // A cutwater base where the pier meets the sea.
          const sea = SPEED_SEA_Y - at.y;
          if (top - SPEED_SEA_Y > 8) {
            parts.push(place(box(half * 2 - .6, 5, 4.6, blocks), s, 0, sea - 1.5), place(box(half * 2 - .2, .45, 5, palace.light), s, 0, sea + 1.2));
            for (const end of [-1, 1]) { const point = box(3.2, 5, 3.2, blocks); point.rotation.y = Math.PI / 4; point.position.x = end * (half - .3); point.bakeCurrentTransformIntoVertices(); parts.push(place(point, s, 0, sea - 1.5)); }
          }
        }
        if (s < road.from || s + BAY > road.to || !clearBelow(s + BAY / 2, at.y - 5)) continue;
        const next = stage.at(s + BAY), wall = createArchSpandrel('speed-viaduct', { width: BAY - 4, rise: 11, thickness: .9, depth: half * 2 - 2.6, segments: 20 }, scene);
        wall.material = blocks;
        place(wall, s + BAY / 2, 0, 0);
        wall.position.set((at.x + next.x) / 2, (at.y + next.y) / 2 - THICKNESS - 12, (at.z + next.z) / 2);
        // The arch spans along its own x axis.
        wall.rotation.set(0, Math.atan2(next.x - at.x, next.z - at.z) - Math.PI / 2, Math.atan2(next.y - at.y, Math.hypot(next.x - at.x, next.z - at.z)));
        parts.push(wall);
      }
      for (const mesh of merge(`speed-road-${index}-${from}`, parts)) {
        mesh.freezeWorldMatrix(); receivers.push(mesh); casters.push({ s: (from + end) / 2, mesh });
      }
    }
  });

  for (const { from, to } of stage.rails.filter(r => r.d === 0)) {
    const set = stage.rails.filter(r => r.from === from), parts = [strip(palace.gold, t => {
      for (const { d } of set) for (let s = from; s < to; s += 3) {
        const b = Math.min(to, s + 3);
        t.add(s, b, [d - .18, 0], [d + .18, 0], 0, 1); t.add(s, b, [d - .18, -.3], [d + .18, -.3], 0, -1);
        for (const side of [-1, 1]) t.add(s, b, [d + side * .18, 0], [d + side * .18, -.3], side, 0);
      }
    })];
    for (let s = from + 25; s < to; s += 30) {
      // A deep cross-beam on a stout pier, which carries it on corbels; from above, a thin post read as a stick.
      parts.push(place(box(10, .75, 1.3, palace.light), s, 0, -.72));
      if (clearBelow(s, stage.at(s).y - 5)) {
        const y = stage.at(s).y, top = y - 1.1, sea = SPEED_SEA_Y - y;
        foot(s, 4.4, 4.4); parts.push(place(box(3, top - FOOTING, 3, blocks), s, 0, (FOOTING - top) / 2 - 1.1));
        parts.push(place(box(4.6, .45, 1.6, palace.light), s, 0, -1.3), place(box(3.6, .5, 3.6, palace.light), s, 0, -1.7), place(box(3.3, .35, 3.3, palace.light), s, 0, -4.2));
        if (top - SPEED_SEA_Y > 8) parts.push(place(box(4.2, 5, 4.2, blocks), s, 0, sea - 1.5), place(box(4.6, .45, 4.6, palace.light), s, 0, sea + 1.2));
      }
    }
    for (const mesh of merge(`speed-rails-${from}`, parts)) mesh.freezeWorldMatrix();
  }

  for (const s of [...stage.checkpoints.slice(1).map(c => c.s), stage.goal]) {
    const half = stage.laneHalf(s) + .6, goal = s === stage.goal, parts: Mesh[] = [], height = goal ? 8 : 6;
    // Side-on, the camera stands on the right: a post there would stand between it and the knight.
    for (const side of stage.side(s) ? [-1] : [-1, 1]) parts.push(place(column(height, .55, palace.light), s, side * half, 0));
    const arch = createArch('speed-gate', { width: half * 2 - .6, rise: 3.4, thickness: .7, depth: 1.2, segments: 24 }, scene); arch.material = goal ? bright : palace.light;
    parts.push(place(arch, s, 0, height), place(box(1, 1.4, 1.5, goal ? bright : palace.gold), s, 0, height + 3.7));
    for (const mesh of merge(`speed-gate-${s}`, parts)) { mesh.freezeWorldMatrix(); casters.push({ s, mesh }); }
  }

  footings.push(...createTowers(scene, stage, palace, blocks, centre, models.tower));
  createSkyline(scene, palace, centre, models, SPEED_SEA_Y);
  createSeaLife(scene, stage, centre);

  return stage.obstacles.map(o => { const mesh = createObstacle(o); place(mesh, o.s, o.d, 0); casters.push({ s: o.s, mesh }); return mesh; });
  function createObstacle(o: Obstacle): Mesh {
    const props = models.props, name = `speed-${o.kind}`;
    if (props && o.kind === 'pillar') { const model = props['city-obelisk']!, tall = o.hi + 2.2, wide = o.half * 1.5 / (model.width * tall); return propObstacle(kit, name, o.s, [{ model: model.place(0, 0, 0, tall, 0, wide, wide) }]); }
    if (props && o.kind === 'spike') return propObstacle(kit, name, o.s, [{ model: props['city-spike']!.place(0, 0, 0, o.hi + .2, o.s) }]);
    if (props && o.kind === 'low') {
      // Side by side they share a post, which is this much of one's length.
      const model = props['city-hurdle']!, post = .23, wide = o.half * 2 - .9, one = model.width * o.hi, count = Math.max(1, Math.round((wide / one - post) / (1 - post))), long = wide / (count * (1 - post) + post), step = long * (1 - post);
      return propObstacle(kit, name, o.s, Array.from({ length: count }, (_, k) => ({ model: model.place(0, 0, 0, o.hi, 0, long / one), x: (k - (count - 1) / 2) * step })));
    }
    let mesh: Mesh;
    const trim: Mesh[] = [], gild = (part: Mesh, x: number, y: number, z = 0) => { part.material = palace.gold; part.position.set(x, y, z); trim.push(part); };
    if (o.kind === 'pillar') { mesh = column(o.hi, o.half / 1.45, red); for (const y of [.3, .62]) gild(CreateCylinder('speed-band', { height: .12, diameter: o.half * 1.5, tessellation: 24 }, scene), 0, o.hi * y); }
    else if (o.kind === 'spike') { mesh = CreateCylinder('speed-spike', { height: o.hi, diameterTop: 0, diameterBottom: 1.8, tessellation: 6 }, scene); mesh.position.y = o.hi / 2; mesh.bakeCurrentTransformIntoVertices(); }
    else {
      const width = o.half * 2 - .9, middle = (o.lo + o.hi) / 2, bar = box(width, o.hi - o.lo, 1.1, red); bar.position.y = middle;
      // Gold rails above and below, and lozenges on both faces.
      for (const y of [o.lo + .1, o.hi - .1]) gild(box(width, .12, 1.2, palace.gold), 0, y);
      const size = (o.hi - o.lo) * .38, count = Math.max(1, Math.round(width / 2.4));
      for (let i = 0; i < count; i++) { const gem = box(size, size, 1.2, palace.gold); gem.rotation.z = Math.PI / 4; gild(gem, (i - (count - 1) / 2) * width / count, middle); }
      const posts = o.kind === 'high' ? [-1, 1].map(side => { const post = box(.5, o.hi + .4, 1.4, red); post.position.set(side * (o.half - .7), (o.hi + .4) / 2, 0); return post; }) : [];
      mesh = Mesh.MergeMeshes([bar, ...posts], true, true)!;
    }
    mesh.name = `speed-${o.kind}`; mesh.material = o.kind === 'high' ? blue : red; mesh.isPickable = false;
    if (trim.length) for (const part of merge(`speed-${o.kind}-trim`, trim)) part.parent = mesh;
    return mesh;
  }
}

/** Boats sailing clear of the route and its towers' places, and gulls circling over it. */
function createSeaLife(scene: Scene, stage: SpeedStage, centre: readonly { x: number; y: number; z: number }[]): void {
  const clear = (x: number, z: number, room: number) => !centre.some(p => Math.hypot(p.x - x, p.z - z) < room);
  const boats: Boat[] = [], flocks: Flock[] = [];
  for (let s = 60, i = 0; s < stage.length; s += 110, i++) {
    const at = stage.at(s), d = (i % 2 ? -1 : 1) * (70 + i * 37 % 90), { x, z } = stage.position(s, d, 0);
    if (clear(x, z, 45)) boats.push([x, z, at.heading + i * 1.3, 1.6 + i % 3 * .3]);
    if (i % 3 === 1) { const p = stage.position(s, (i % 2 ? 1 : -1) * 16, at.y + 9); flocks.push([p.x, p.z, p.y, 14 + i % 4 * 3]); }
  }
  createBoats(scene, boats, SPEED_SEA_Y);
  if (flocks.length) createGulls(scene, flocks, flocks.length * 4);
}

