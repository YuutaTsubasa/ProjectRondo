import type { Scene } from '@babylonjs/core/scene';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import '@babylonjs/core/Meshes/instancedMesh';
import type { InstancedMesh } from '@babylonjs/core/Meshes/instancedMesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreatePolyhedron } from '@babylonjs/core/Meshes/Builders/polyhedronBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { CHECKPOINTS, GOAL, OBSTACLES, PADS, RAILS, ROADS, SHARDS, SPRINGS, TARGETS, obstacleOffset, roadAt, routeAt, routePosition } from '../../domain/speed/speedRoute';
import type { SpeedRun } from '../../domain/speed/speedRun';

type Rgb = readonly [number, number, number];
const THICKNESS = 1.6, SEA_Y = -8;

/** Quads that follow the route: each joins two edges given as (offset, height above the route). */
class Strip {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly colors: number[] = [];
  private readonly indices: number[] = [];
  /** `side` and `up` are the face normal in the route's own frame. */
  add(from: number, to: number, a: readonly [number, number], b: readonly [number, number], side: number, up: number, color: Rgb): void {
    const start = this.positions.length / 3;
    for (const s of [from, to]) for (const [d, h] of [a, b]) {
      const at = routeAt(s), p = routePosition(s, d, at.y + h);
      this.positions.push(p.x, p.y, p.z);
      this.normals.push(-Math.cos(at.heading) * side, up, Math.sin(at.heading) * side);
      this.colors.push(...color, 1);
    }
    this.indices.push(start, start + 1, start + 2, start + 1, start + 3, start + 2);
  }
  build(scene: Scene, name: string, material: StandardMaterial): Mesh {
    const mesh = new Mesh(name, scene);
    Object.assign(new VertexData(), { positions: this.positions, normals: this.normals, colors: this.colors, indices: this.indices }).applyToMesh(mesh);
    mesh.material = material; mesh.isPickable = false; mesh.freezeWorldMatrix();
    return mesh;
  }
}

export interface SpeedWorld { readonly receivers: readonly Mesh[]; update(run: SpeedRun): void }

/** Plain shapes only. Red is hit, blue is slid under, yellow launches, cyan is picked up or homed on. */
export function createSpeedWorld(scene: Scene): SpeedWorld {
  const material = (name: string, [r, g, b]: Rgb, glow = .35) => {
    const result = new StandardMaterial(`speed-${name}`, scene);
    result.diffuseColor = new Color3(r, g, b).scale(.7); result.emissiveColor = new Color3(r, g, b).scale(glow); result.specularColor = Color3.Black();
    return result;
  };
  const stone = material('stone', [1, 1, 1], .3); stone.backFaceCulling = false;
  const white = material('white', [.8, .82, .86]), red = material('red', [.9, .2, .12], .5), blue = material('blue', [.12, .35, .95], .5);
  const yellow = material('yellow', [1, .75, .1], .7), cyan = material('cyan', [.2, .85, 1], .8), violet = material('violet', [.5, .2, .65], .5), deep = material('crystal', [.05, .3, .5], .4);
  /** Places a mesh on the route, turned to face along it. */
  const place = <T extends Mesh | InstancedMesh>(mesh: T, s: number, d: number, height: number): T => {
    const at = routeAt(s), p = routePosition(s, d, at.y + height);
    mesh.position.set(p.x, p.y, p.z); mesh.rotation.y = at.heading; mesh.isPickable = false;
    return mesh;
  };
  const box = (name: string, width: number, height: number, depth: number, paint: StandardMaterial) => { const mesh = CreateBox(`speed-${name}`, { width, height, depth }, scene); mesh.material = paint; return mesh; };

  const receivers: Mesh[] = [];
  const pier = box('pier', 3, 1, 3, white), post = box('post', .5, 3.2, .5, white);
  pier.isVisible = post.isVisible = false;
  for (const [i, road] of ROADS.entries()) {
    const strip = new Strip(), { half } = road;
    for (let s = road.from; s < road.to; s += 4) {
      const to = Math.min(road.to, s + 4), tone = Math.floor(s / 12) % 2 ? .62 : .72;
      strip.add(s, to, [-half, 0], [half, 0], 0, 1, [tone, tone * .97, tone * .9]);
      strip.add(s, to, [-half, -THICKNESS], [half, -THICKNESS], 0, -1, [.4, .42, .5]);
      for (const side of [-1, 1]) {
        strip.add(s, to, [side * half, .35], [side * (half - .4), .35], 0, 1, [.35, .5, .85]);
        strip.add(s, to, [side * (half - .4), 0], [side * (half - .4), .35], -side, 0, [.3, .42, .75]);
        strip.add(s, to, [side * half, .35], [side * half, -THICKNESS], side, 0, [.55, .56, .62]);
      }
    }
    receivers.push(strip.build(scene, `speed-road-${i}`, stone));
    // Posts close to the road are what the eye reads speed from.
    for (let s = road.from + 10; s < road.to; s += 20) for (const side of [-1, 1]) place(post.createInstance('speed-post'), s, side * (half + .3), 1.3);
    for (let s = road.from + 15; s < road.to; s += 45) {
      const drop = routeAt(s).y - THICKNESS - SEA_Y, leg = place(pier.createInstance('speed-pier'), s, 0, -THICKNESS - drop / 2);
      leg.scaling.y = drop;
    }
  }
  const rails = new Strip();
  for (const rail of RAILS) for (let s = rail.from; s < rail.to; s += 3) {
    const to = Math.min(rail.to, s + 3);
    rails.add(s, to, [rail.d - .18, 0], [rail.d + .18, 0], 0, 1, [.95, .75, .25]);
    for (const side of [-1, 1]) rails.add(s, to, [rail.d + side * .18, 0], [rail.d + side * .18, -.3], side, 0, [.6, .42, .12]);
  }
  rails.build(scene, 'speed-rails', stone);
  for (let s = RAILS[0].from + 25; s < RAILS[0].to; s += 40) place(box('rail-tie', 9, .3, .5, white), s, 0, -.5);

  // Towers out in the sea, off both sides of the route, give the distance something to move against.
  const tower = CreateCylinder('speed-tower', { height: 1, diameterTop: 12, diameterBottom: 16, tessellation: 8 }, scene), roof = CreateCylinder('speed-roof', { height: 16, diameterTop: 0, diameterBottom: 17, tessellation: 8 }, scene);
  tower.material = white; roof.material = blue; tower.isVisible = roof.isVisible = false;
  const centre = Array.from({ length: Math.ceil(GOAL / 20) }, (_, i) => routeAt(i * 20));
  for (let s = 60, i = 0; s < GOAL; s += 75, i++) {
    const side = i % 2 ? 1 : -1, d = side * (45 + i * 29 % 50), base = routePosition(s, d, 0), height = routeAt(s).y - SEA_Y + 8 + i * 17 % 30;
    if (centre.some(p => Math.hypot(p.x - base.x, p.z - base.z) < 35)) continue;
    const body = tower.createInstance('speed-tower'), cap = roof.createInstance('speed-roof');
    body.scaling.y = height; body.position.set(base.x, SEA_Y + height / 2, base.z); cap.position.set(base.x, SEA_Y + height + 8, base.z);
    body.isPickable = cap.isPickable = false;
  }

  const obstacles = OBSTACLES.map(o => {
    const mesh = o.kind === 'spike' ? CreateCylinder('speed-spike', { height: o.hi, diameterTop: 0, diameterBottom: 1.8, tessellation: 6 }, scene) : box(o.kind, o.half * 2, o.hi - o.lo, 1.2, o.kind === 'high' ? blue : red);
    mesh.material = o.kind === 'high' ? blue : red;
    return place(mesh, o.s, o.d, (o.lo + o.hi) / 2);
  });
  const targets = TARGETS.map(t => {
    const mesh = t.kind === 'guard' ? box('guard', 1.2, 2, 1, violet) : CreatePolyhedron('speed-crystal', { type: 1, size: .45 }, scene);
    if (t.kind === 'crystal') mesh.material = deep;
    return place(mesh, t.s, t.d, t.y);
  });
  const shard = CreatePolyhedron('speed-shard', { type: 1, size: .24 }, scene);
  shard.material = cyan; shard.isVisible = false;
  const shards = SHARDS.map(p => place(shard.createInstance('speed-shard'), p.s, p.d, p.y));
  for (const p of PADS) place(box('pad', p.half * 2 - .9, .12, 5, yellow), p.s, 0, .07);
  for (const p of SPRINGS) place(box('spring', p.half * 2 - .9, .5, 2.4, yellow), p.s, 0, .25);
  for (const s of [...CHECKPOINTS.slice(1), GOAL]) {
    const half = ROADS.find(r => s <= r.to)!.half + .3, paint = s === GOAL ? yellow : white;
    for (const side of [-1, 1]) place(box('gate', .8, 9, .8, paint), s, side * half, 4.5);
    place(box('gate', half * 2 + .8, .8, .8, paint), s, 0, 9);
  }

  // Straight below the knight, whatever the sun does: where a jump will land.
  const spot = CreateCylinder('speed-spot', { height: .02, diameter: 1.5, tessellation: 24 }, scene), shade = material('shade', [.02, .03, .06], 1);
  shade.alpha = .4; spot.material = shade;

  return {
    receivers,
    update(run) {
      spot.setEnabled(run.mode !== 'rail' && !!roadAt(run.s)); place(spot, run.s, run.d, .05); spot.rotation.x = -Math.atan(routeAt(run.s).slope);
      OBSTACLES.forEach((o, i) => { if (o.sweep) place(obstacles[i], o.s, obstacleOffset(o, run.time), (o.lo + o.hi) / 2); });
      targets.forEach((mesh, i) => mesh.setEnabled(!run.downTargets.has(i)));
      shards.forEach((mesh, i) => { mesh.setEnabled(!run.takenShards.has(i)); mesh.rotation.y = run.time * 3; });
    },
  };
}
