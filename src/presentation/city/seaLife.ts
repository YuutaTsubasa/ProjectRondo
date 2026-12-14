import type { Scene } from '@babylonjs/core/scene';
import { circle, type PlanPoint } from '../../domain/city/cityPlan';
import { createFinish, linear } from './cityBuildings';
import { createFinishMeshes } from './cityWorld';
import { face, prism, quad, walls } from './cityGeometry';
import { loadUnitModel } from './townModels';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';

const C = Object.fromEntries(Object.entries({ wood: '#7d5f42', plank: '#9a7a56', blue: '#2f5f9e', white: '#ece5d7', sail: '#f4efe2', hull: '#5b4330' }).map(([name, hex]) => [name, linear(hex)])) as Record<'wood' | 'plank' | 'blue' | 'white' | 'sail' | 'hull', ReturnType<typeof linear>>;

/** Sailing boats rocking at the piers and out at sea. */
/** x, z, yaw, size. */
export type Boat = readonly [x: number, z: number, yaw: number, size: number];
/** Centre x, z, height and radius of a circling flock. */
export type Flock = readonly [x: number, z: number, y: number, radius: number];

/** How long a boat of size 1 is, bow to stern, and how far its hull sits in the water. */
const BOAT_LENGTH = 8, DRAFT = .045;

/**
 * Draws a plain boat at each place at once, then swaps every one for the Tripo sailing boat (a varnished hull with a
 * blue and white stripe, cream sails and a blue pennant) once it has loaded. Without the model the plain boats stay.
 */
export function createBoats(scene: Scene, places: readonly Boat[], seaY: number): void {
  const finish = createFinish(), into = finish.plain;
  const hull = (y: number, w: number, l: number): PlanPoint[] => [[0, l], [w * .7, l * .5], [w, -l * .2], [w * .75, -l], [-w * .75, -l], [-w, -l * .2], [-w * .7, l * .5]];
  walls(into, hull(1, 1.35, 4), 1, hull(0, .7, 3.1), -.5, C.hull); walls(into, hull(1, 1.42, 4.1), 1.12, hull(1, 1.4, 4.05), .92, C.white);
  for (const [a, b, c] of [[0, 1, 2], [0, 2, 5], [0, 5, 6], [2, 3, 4], [2, 4, 5]]) { const o = hull(1, 1.3, 3.9); face(into, [o[a][0], .85, o[a][1]], [o[b][0], .85, o[b][1]], [o[c][0], .85, o[c][1]], [0, 1, 0], C.plank); }
  prism(into, circle(0, .4, .09, 6), .8, 8.6, C.wood, C.wood);
  for (const side of [-1, 1]) { face(into, [side * .02, 8.2, .3], [side * .02, 1.9, .3], [side * .6, 1.9, -3.5], [side, 0, 0], C.sail); face(into, [side * .02, 7.6, .55], [side * .02, 1.6, .7], [side * .25, 1.5, 3.9], [side, 0, 0], C.sail); }
  face(into, [0, 8.6, .4], [0, 8.2, .4], [0, 8.4, -.6], [1, 0, 0], C.blue);
  const [template] = createFinishMeshes(scene, 'city-boat', finish);
  template.unfreezeWorldMatrix(); template.isVisible = false;
  let boats: AbstractMesh[] = places.map(([x, z, yaw, size], i) => { const boat = template.createInstance(`city-boat-${i}`); boat.position.set(x, seaY, z); boat.rotation.y = yaw; boat.scaling.setAll(size); boat.isPickable = false; return boat; });
  // How high each boat rests on the water before it bobs.
  let rest = boats.map(() => .1);
  loadUnitModel(scene, '/continent/sailboat.glb', 'sailboat').then(model => {
    if (scene.isDisposed) return;
    // The model's bow is towards -Z; the plain boat's towards +Z.
    const tall = BOAT_LENGTH / model.depth;
    const sailboats = places.map(([x, z, yaw, size]) => { const boat = model.place(x, seaY, z, tall * size, yaw + Math.PI); boat.unfreezeWorldMatrix(); return boat; });
    for (const boat of boats) boat.dispose();
    template.dispose(); boats = sailboats; rest = sailboats.map(boat => -DRAFT * boat.scaling.y);
  }, () => { /* No model (tests, a failed load): the plain boats stay. */ });
  let time = 0;
  scene.onBeforeRenderObservable.add(() => {
    time += Math.min(.05, scene.getEngine().getDeltaTime() / 1000);
    boats.forEach((boat, i) => { boat.position.y = seaY + rest[i] + Math.sin(time * .9 + i * 2) * .12; boat.rotation.x = Math.sin(time * .7 + i) * .025; boat.rotation.z = Math.sin(time * .8 + i * 1.7) * .05; });
  });
}

/** Gulls circling over each flock's centre. A wingbeat is the V of the wings turning over. */
export function createGulls(scene: Scene, flocks: readonly Flock[], count = 20): void {
  const finish = createFinish(), into = finish.plain, grey = linear('#c9d2d8'), tip = linear('#3c444b');
  for (const side of [-1, 1]) { quad(into, [0, 0, .16], [0, 0, -.16], [side * .5, .16, -.14], [side * .5, .16, .14], [0, 1, 0], grey); face(into, [side * .5, .16, .14], [side * .5, .16, -.14], [side * 1, .1, -.16], [0, 1, 0], tip); }
  quad(into, [0, .02, .42], [.09, 0, 0], [0, .02, -.45], [-.09, 0, 0], [0, 1, 0], C.white);
  const [template] = createFinishMeshes(scene, 'city-gull', finish);
  template.unfreezeWorldMatrix(); template.isVisible = false;
  const gulls = Array.from({ length: count }, (_, i) => { const gull = template.createInstance(`city-gull-${i}`); gull.isPickable = false; return { gull, flock: flocks[i % flocks.length], i }; });
  let time = 0;
  scene.onBeforeRenderObservable.add(() => {
    time += Math.min(.05, scene.getEngine().getDeltaTime() / 1000);
    for (const { gull, flock: [x, z, y, radius], i } of gulls) {
      const r = radius + i % 5 * 2.6, way = i % 2 ? 1 : -1, a = i * 1.9 + way * time * 7 / r, glide = Math.sin(time * .5 + i * 2.3) > .1;
      gull.position.set(x + Math.cos(a) * r, y + i % 4 * 1.7 + Math.sin(time * .6 + i) * .8, z + Math.sin(a) * r);
      // Facing along the circle, banked into it.
      gull.rotation.set(0, Math.atan2(-Math.sin(a) * way, Math.cos(a) * way), way * .3); gull.scaling.y = glide ? 1 : .3 + Math.sin(time * 9 + i) * 1.5;
    }
  });
}
