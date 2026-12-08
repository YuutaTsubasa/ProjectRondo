import type { Scene } from '@babylonjs/core/scene';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import '@babylonjs/core/Meshes/instancedMesh';
import type { InstancedMesh } from '@babylonjs/core/Meshes/instancedMesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import type { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { obstacleOffset, type Obstacle, type SpeedStage } from '../../domain/speed/speedStage';
import type { Footing } from '../../domain/region/shoreMap';
import type { SpeedRun } from '../../domain/speed/speedRun';
import { MASONRY_METRES, createMasonry } from '../babylon/masonry';
import type { TownModel } from '../city/townModels';
import { createCrystals } from '../babylon/crystals';
import { createArch, createArchSpandrel, createBeveledBox, createColumn, createDome } from '../palace/palaceArchitecture';
import { createPalaceMaterials, type PalaceMaterials } from '../palace/palaceMaterials';
import { applyStoneUV } from '../palace/palaceStoneSurface';
import { createSpeedCoins } from './speedCoins';

const THICKNESS = 1.6, CHUNK = 80, BAY = 40, FOOTING = -20;
/** Its slabs are laid along the route, so its meshes keep their own UVs. */
const ROAD = 'masonry-paving';

/** Quads that follow the route: each joins two edges given as (offset, height above the route). */
class Strip {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly indices: number[] = [];
  private readonly uvs: number[] = [];
  constructor(private readonly stage: SpeedStage) {}
  /** `side` and `up` are the outward normal in the route's own frame. */
  add(from: number, to: number, a: readonly [number, number], b: readonly [number, number], side: number, up: number): void {
    const start = this.positions.length / 3, corners: Vector3[] = [], outward = new Vector3();
    for (const s of [from, to]) for (const [d, h] of [a, b]) {
      const at = this.stage.at(s), p = this.stage.position(s, d, at.y + h);
      corners.push(new Vector3(p.x, p.y, p.z));
      outward.set(-Math.cos(at.heading) * side, up, Math.sin(at.heading) * side);
      this.uvs.push(d / MASONRY_METRES, s / MASONRY_METRES); this.positions.push(p.x, p.y, p.z); this.normals.push(outward.x, outward.y, outward.z);
    }
    // The same winding as palaceArchitecture's solids: front faces use the reverse cross product.
    const front = Vector3.Dot(Vector3.Cross(corners[2].subtract(corners[0]), corners[1].subtract(corners[0])), outward) > 0;
    this.indices.push(...(front ? [0, 1, 2, 1, 3, 2] : [0, 2, 1, 1, 2, 3]).map(i => start + i));
  }
  build(scene: Scene, name: string): Mesh {
    const mesh = new Mesh(name, scene);
    Object.assign(new VertexData(), { positions: this.positions, normals: this.normals, indices: this.indices, uvs: this.uvs }).applyToMesh(mesh);
    return mesh;
  }
}

/** Merges parts into one mesh per material. */
function merge(name: string, parts: readonly Mesh[]): Mesh[] {
  const groups = new Map<PBRMaterial, Mesh[]>();
  for (const part of parts) {
    const material = part.material as PBRMaterial;
    if (material.name !== ROAD) part.removeVerticesData(VertexBuffer.UVKind);
    groups.set(material, [...groups.get(material) ?? [], part]);
  }
  return [...groups].map(([material, meshes]) => {
    const mesh = Mesh.MergeMeshes(meshes, true, true)!;
    mesh.name = `${name}:${material.name}`; mesh.material = material; mesh.isPickable = false;
    if (material.bumpTexture && material.name !== ROAD) applyStoneUV(mesh);
    return mesh;
  });
}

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

/** The white palace as a race: red marble is hit, blue is slid under, bright gold launches. */
export function createSpeedWorld(scene: Scene, stage: SpeedStage, tower: TownModel): SpeedWorld {
  const palace = createPalaceMaterials(scene), slabs = createMasonry(scene, 'paving'), blocks = createMasonry(scene, 'wall'), receivers: Mesh[] = [], casters: { s: number; mesh: Mesh }[] = [], footings: Footing[] = [];
  const paint = (name: string, hex: string, glow: number) => {
    const material = new PBRMaterial(`speed-${name}`, scene), color = Color3.FromHexString(hex).toLinearSpace();
    material.albedoColor = color; material.emissiveColor = color.scale(glow); material.roughness = .5; material.metallic = 0; material.environmentIntensity = .3;
    return material;
  };
  slabs.albedoColor = Color3.FromHexString('#d9d0be').toLinearSpace();
  // Piers are seen from afar, so their blocks are large.
  blocks.albedoColor = Color3.FromHexString('#d2c7b3').toLinearSpace();
  for (const texture of [blocks.albedoTexture, blocks.bumpTexture] as Texture[]) texture.uScale = texture.vScale = .25;
  const red = paint('red', '#c8321f', .35), blue = paint('blue', '#2258d8', .45), bright = paint('bright', '#ffb81c', .8), seam = paint('seam', '#8f8a80', 0);
  /** Places a mesh on the route, turned to face along it. */
  const place = <T extends Mesh | InstancedMesh>(mesh: T, s: number, d: number, height: number): T => {
    const at = stage.at(s), p = stage.position(s, d, at.y + height);
    mesh.position.set(p.x, p.y, p.z); mesh.rotation.y = at.heading; mesh.isPickable = false;
    return mesh;
  };
  const foot = (s: number, width: number, depth: number) => { const { x, z, heading } = stage.at(s); footings.push({ x, z, width, depth, turn: heading }); };
  const box = (width: number, height: number, depth: number, material: PBRMaterial) => { const mesh = createBeveledBox('speed-box', { width, height, depth }, scene); mesh.material = material; return mesh; };
  const column = (height: number, radius: number, material: PBRMaterial) => { const mesh = createColumn('speed-column', { height, radius }, scene); mesh.material = material; return mesh; };
  const strip = (material: PBRMaterial, fill: (strip: Strip) => void) => { const result = new Strip(stage); fill(result); const mesh = result.build(scene, 'speed-strip'); mesh.material = material; return mesh; };
  const centre = Array.from({ length: Math.ceil(stage.length / 10) }, (_, i) => ({ s: i * 10, ...stage.at(i * 10) }));
  /** Nothing else of the route passes below this part of it. */
  const clearBelow = (s: number, y: number) => { const at = stage.at(s); return !centre.some(p => Math.abs(p.s - s) > 60 && p.y < y && Math.hypot(p.x - at.x, p.z - at.z) < 18); };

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
        if (edge > 0 && edge < stage.length) parts.push(place(box(half * 2 - 1, .05, .7, bright), edge === road.from ? edge + .5 : edge - .5, 0, .01));
      }
      for (let s = Math.ceil((from - 10) / 20) * 20 + 10; s < end; s += 20) if (s > road.from + 4 && s < road.to - 4) for (const side of [-1, 1]) {
        parts.push(place(column(5, .3, palace.light), s, side * (half + .5), -.1));
        parts.push(place(box(.7, 2.4, .07, palace.banner), s - .38, side * (half + .5), 2.9));
        const finial = createDome('speed-finial', { radius: .3, height: .45, segments: 12 }, scene); finial.material = palace.gold;
        parts.push(place(finial, s, side * (half + .5), 4.9));
      }
      // A viaduct underneath, left out wherever the route passes below itself.
      for (let s = Math.ceil(from / BAY) * BAY; s < end; s += BAY) {
        const at = stage.at(s), top = at.y - THICKNESS;
        if (!clearBelow(s, at.y - 5)) continue;
        if (s >= road.from + 2 && s <= road.to - 2) {
          foot(s, half * 2 - 2, 3);
          parts.push(place(box(half * 2 - 2, top - FOOTING, 3, blocks), s, 0, (FOOTING - top) / 2 - THICKNESS));
          parts.push(place(box(half * 2 - 1.2, .5, 3.8, palace.light), s, 0, -THICKNESS - 13));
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
      parts.push(place(box(10, .4, .7, palace.light), s, 0, -.55));
      if (clearBelow(s, stage.at(s).y - 5)) { const top = stage.at(s).y - .7; foot(s, 1.4, 1.4); parts.push(place(box(1.4, top - FOOTING, 1.4, blocks), s, 0, (FOOTING - top) / 2 - .7)); }
    }
    for (const mesh of merge(`speed-rails-${from}`, parts)) mesh.freezeWorldMatrix();
  }

  for (const s of [...stage.checkpoints.slice(1).map(c => c.s), stage.goal]) {
    const half = stage.laneHalf(s) + .6, goal = s === stage.goal, parts: Mesh[] = [], height = goal ? 8 : 6;
    for (const side of [-1, 1]) parts.push(place(column(height, .55, palace.light), s, side * half, 0));
    const arch = createArch('speed-gate', { width: half * 2 - .6, rise: 3.4, thickness: .7, depth: 1.2, segments: 24 }, scene); arch.material = goal ? bright : palace.light;
    parts.push(place(arch, s, 0, height), place(box(1, 1.4, 1.5, goal ? bright : palace.gold), s, 0, height + 3.7));
    for (const mesh of merge(`speed-gate-${s}`, parts)) { mesh.freezeWorldMatrix(); casters.push({ s, mesh }); }
  }

  footings.push(...createTowers(scene, stage, palace, blocks, centre, tower));

  const obstacles = stage.obstacles.map(o => { const mesh = createObstacle(o); place(mesh, o.s, o.d, 0); casters.push({ s: o.s, mesh }); return mesh; });
  function createObstacle(o: Obstacle): Mesh {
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
  for (const p of stage.pads) launcher(p.s, p.half, 5, .1);
  for (const p of stage.springs) launcher(p.s, p.half, 2.4, .5);
  function launcher(s: number, half: number, depth: number, height: number): void {
    const width = half * 2 - 1.2, parts = [place(box(width, height, depth, bright), s, 0, height / 2)];
    // Arrows pointing the way on.
    for (let d = -width / 2 + 1.5; d <= width / 2 - 1.4; d += 2.4) for (const side of [-1, 1]) {
      const arm = CreateBox('speed-arrow', { width: .3, height: .06, depth: Math.min(1.8, depth * .6) }, scene); arm.material = palace.banner;
      place(arm, s, d + side * .5, height + .03); arm.rotation.y += side * .6; parts.push(arm);
    }
    const slope = -Math.atan(stage.at(s).slope);
    for (const mesh of merge(`speed-launcher-${s}`, parts)) if (!slope) mesh.freezeWorldMatrix();
  }

  const hung = stage.targets.flatMap((t, i) => t.kind === 'crystal' ? [i] : []);
  const crystals = createCrystals(scene, hung.map(i => { const t = stage.targets[i]; return stage.position(t.s, t.d, stage.at(t.s).y + t.y); }));
  const jewels = hung.map((target, i) => ({ target, meshes: [`crystal_${i}`, `crystalCore_${i}`].map(name => scene.getMeshByName(name)!) }));
  const coins = createSpeedCoins(scene, stage);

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
      coins.update(run);
    },
  };
}

/** Palace towers standing in the sea off both sides of the route, one to run towards at the end, and any the route circles. */
function createTowers(scene: Scene, stage: SpeedStage, palace: PalaceMaterials, blocks: PBRMaterial, centre: readonly { x: number; y: number; z: number }[], model: TownModel): Footing[] {
  const width = 10, depth = 110, crown = 27, parts: Mesh[] = [], footings: Footing[] = [];
  const add = (mesh: Mesh, x: number, y: number, z: number, material: PBRMaterial) => { mesh.position.set(x, y, z); mesh.material = material; parts.push(mesh); return mesh; };
  const box = (w: number, h: number, d: number) => createBeveledBox('speed-tower', { width: w, height: h, depth: d }, scene);
  add(box(width, depth, width), 0, -depth / 2, 0, blocks);
  for (const y of [-34, -22, -10, 0]) add(box(width + 1.4, .7, width + 1.4), 0, y, 0, palace.light);
  for (const face of [-1, 1]) for (const offset of [-2.5, 2.5]) for (const y of [-5, -16, -28]) {
    add(box(1.4, 4, .12), offset, y, face * (width / 2 + .03), palace.recess); add(box(.12, 4, 1.4), face * (width / 2 + .03), y, offset, palace.recess);
  }
  const templates = merge('speed-tower', parts);
  for (const mesh of templates) mesh.isVisible = false;
  /** `top` is the height its dome reaches; the modelled crown stands on a plain pier. */
  const raise = (x: number, top: number, z: number, turn: number, scale = 1) => {
    footings.push({ x, z, width: width * scale, depth: width * scale, turn });
    top -= (crown - 10) * scale; model.place(x, top + .3 * scale, z, crown * scale, turn + Math.PI);
    for (const template of templates) {
      const mesh = template.createInstance(template.name);
      mesh.position.set(x, top, z); mesh.rotation.y = turn; mesh.scaling.setAll(scale); mesh.isPickable = false; mesh.freezeWorldMatrix();
    }
  };
  const clear = (x: number, z: number, room: number) => !centre.some(p => Math.hypot(p.x - x, p.z - z) < room);
  for (let s = 40, i = 0; s < stage.length; s += 55, i++) {
    const at = stage.at(s), d = (i % 2 ? 1 : -1) * (34 + i * 29 % 60), { x, z } = stage.position(s, d, 0);
    if (clear(x, z, 26)) raise(x, at.y + 2 + i * 17 % 30, z, at.heading);
  }
  const end = stage.at(stage.length);
  raise(end.x + Math.sin(end.heading) * 60, end.y + 45, end.z + Math.cos(end.heading) * 60, end.heading, 2.6);
  if (stage.circled) {
    const [from, to] = stage.circled, ring = centre.slice(Math.ceil(from / 10), Math.floor(to / 10)), mean = (axis: 'x' | 'z') => ring.reduce((sum, p) => sum + p[axis], 0) / ring.length;
    raise(mean('x'), stage.at(from).y + 34, mean('z'), 0, 4);
  }
  return footings;
}
