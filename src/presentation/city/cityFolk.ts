import type { Scene } from '@babylonjs/core/scene';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { createWalkGrid, type Obstacle, type WalkGrid } from '../../domain/city/cityWalks';
import { createTownsfolk, type Home, type Walker } from '../../domain/city/townsfolk';
import { cityObstacles, citySpots } from './cityDressing';
import { createFolkFigure, type FolkFigure, type FolkModel } from './folkFigure';
import type { FootGround } from '../babylon/legIk';

/** People further from the camera than this are not drawn; at most this many of each model are. */
const RANGE = 70, POOL = 16;
/** Feet are fitted to the slope only this close to the camera; further off the difference can't be seen. */
const PLANT_RANGE = 25;

/** The walk grid round the city's furniture and whoever else is `standing` about, which the townsfolk and the letter round share. */
export const createCityWalkGrid = (standing: readonly Obstacle[] = []): WalkGrid => createWalkGrid([...cityObstacles(), ...standing]);
/** The city's residents, drawn from the stage hosts' two models; `homes` are the houses' front steps. */
export function createCityFolk(scene: Scene, homes: readonly Home[], models: readonly FolkModel[], grid: WalkGrid = createCityWalkGrid(), ground?: FootGround): { meshes: AbstractMesh[]; update(dt: number): void } {
  const folk = createTownsfolk(grid, homes, citySpots());
  folk.warm(150);
  const figures = models.map((model, look) => Array.from({ length: POOL }, (_, k) => ({ figure: createFolkFigure(scene, model, `city-folk-${look}-${k}`), walker: null as Walker | null })));
  const meshes = figures.flat().flatMap(f => f.figure.meshes);
  const pose = (f: FolkFigure, w: Walker, close: boolean) => {
    f.place(w.x, w.y, w.z, w.yaw, w.scale);
    if (w.pose === 'stand') f.stand(); else if (w.pose === 'sit') f.sit(w.seat); else f.walk(w.stride);
    f.fade(w.fade);
    // On a slope each foot finds its own footing; a seat is level. Each foot asks the city's height,
    // which tests every terrace, so only people near enough to see their feet do it. Further off a
    // weight of 0 still undoes the last fit, which an idle pose that leaves the legs alone would keep.
    if (ground && w.pose !== 'sit') f.plant(ground, w.y, close ? 1 : 0);
  };
  let sinceAssign = 1;
  return { meshes, update(dt) {
    folk.update(dt);
    const camera = scene.activeCamera;
    if (!camera) return;
    const eye = camera.globalPosition, range = RANGE * .8 / camera.fov;
    sinceAssign += dt;
    if (sinceAssign > .4) {
      sinceAssign = 0;
      // The nearest people in range get a figure; those who leave it give theirs up.
      const near = [...folk.walkers].map(w => ({ w, d: (w.x - eye.x) ** 2 + (w.y - eye.y) ** 2 + (w.z - eye.z) ** 2 })).filter(n => n.d < range * range).sort((a, b) => a.d - b.d);
      for (const [look, pool] of figures.entries()) {
        const wanted = new Set(near.filter(n => n.w.look === look).slice(0, POOL).map(n => n.w));
        for (const f of pool) if (f.walker && !wanted.has(f.walker)) { f.walker = null; f.figure.show(false); }
        const held = new Set(pool.map(f => f.walker));
        for (const w of wanted) if (!held.has(w)) { const free = pool.find(f => !f.walker); if (!free) break; free.walker = w; free.figure.root.metadata = w; free.figure.show(true); }
      }
    }
    for (const pool of figures) for (const f of pool) {
      if (!f.walker) continue;
      if (!folk.walkers.has(f.walker)) { f.walker = null; f.figure.show(false); continue; }
      const w = f.walker;
      pose(f.figure, w, (w.x - eye.x) ** 2 + (w.y - eye.y) ** 2 + (w.z - eye.z) ** 2 < PLANT_RANGE * PLANT_RANGE);
    }
  } };
}
