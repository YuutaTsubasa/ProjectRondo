import type { Scene } from '@babylonjs/core/scene';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { PaintedShape, blend, type Point } from './paintedShape';
import type { Rgb } from './groundPaint';

/** A plant or stone of the four lands: as it is drawn near by, and a light copy for the distance. */
export interface LandPlant { readonly near: Mesh; readonly far: Mesh }

const hex = (value: string): Rgb => { const c = Color3.FromHexString(value); return [c.r, c.g, c.b]; };
const BARK_LOW = hex('#5a3f2a'), BARK_HIGH = hex('#96704c'), LEAF_LOW = hex('#2b6a3c'), LEAF = hex('#5c9e3c'), LEAF_SUN = hex('#a6d158');
const PINE_LOW = hex('#1d5636'), PINE_HIGH = hex('#5fa54c'), SNOW = hex('#f7fbff'), SNOW_SHADE = hex('#a9c6e6'), ICE_LOW = hex('#6fb6e4'), ICE_HIGH = hex('#dff6ff');
const CACTUS_LOW = hex('#3f7f4c'), CACTUS_HIGH = hex('#8cc06a'), STRAW_LOW = hex('#a58a4c'), STRAW_HIGH = hex('#f0dc9a'), SILVER = hex('#fbf3dc'), BASALT_LOW = hex('#2f2a31'), BASALT_HIGH = hex('#6a5f66');
const canopy = (up: number): Rgb => up < .5 ? blend(LEAF_LOW, LEAF, up * 2) : blend(LEAF, LEAF_SUN, up * 2 - 1);

const TAU = Math.PI * 2;
function broadleaf(near: boolean): PaintedShape {
  const s = new PaintedShape(31), lobes: readonly (readonly [Point, Point])[] = [[[0, 5.3, 0], [2.3, 1.95, 2.3]], [[1.35, 4.3, .5], [1.6, 1.25, 1.5]], [[-1.2, 4.45, -.8], [1.6, 1.3, 1.6]], [[-.25, 4.2, 1.35], [1.4, 1.1, 1.35]]];
  s.stem([0, -.4, 0], [0, 4, 0], .34, .18, near ? 6 : 4, BARK_LOW, BARK_HIGH);
  if (!near) { lobes.forEach(([middle, size], i) => s.ball(middle, [size[0] * 1.12, size[1] * 1.1, size[2] * 1.12], i ? 3 : 4, i ? 6 : 8, .1, up => canopy(up * .9))); return s.leaves(...lobes[0], 16, .8, canopy); }
  lobes.forEach(([middle, size], i) => { s.ball(middle, size, i ? 4 : 6, i ? 7 : 10, .05, up => canopy(up * .9)); s.leaves(middle, size, i ? 55 : 120, .55, canopy); });
  return s;
}
const PINE_TIERS = [[1.7, 2.3, 2.7], [3, 1.95, 2.5], [4.3, 1.55, 2.3], [5.5, 1.15, 2.1], [6.6, .75, 1.9]] as const;
function pine(near: boolean, snowy: boolean): PaintedShape {
  const s = new PaintedShape(57); s.stem([0, -.4, 0], [0, 3, 0], .28, .2, near ? 6 : 4, BARK_LOW, BARK_HIGH);
  PINE_TIERS.forEach(([y, r, h], i) => { if (near || i % 2 === 0) s.skirt(y, near ? r : r * 1.05, near ? h : h * 1.35, near ? 8 : 5, snowy ? blend(PINE_LOW, SNOW_SHADE, .35) : PINE_LOW, snowy ? SNOW : PINE_HIGH); });
  return s;
}
function cactus(near: boolean): PaintedShape {
  const s = new PaintedShape(5), sides = near ? 9 : 5;
  const limb = (from: Point, to: Point, r: number) => { s.stem(from, to, r, r * .92, sides, CACTUS_LOW, CACTUS_HIGH); s.ball(to, [r * .92, r * .8, r * .92], near ? 4 : 2, sides, 0, () => CACTUS_HIGH); };
  limb([0, -.3, 0], [0, 4, 0], .42);
  for (const [side, y, high] of [[1, 1.5, 1.7], [-1, 2.1, 1.2]] as const) { limb([side * .3, y, 0], [side * .95, y + .22, 0], .25); limb([side * .95, y + .1, 0], [side * .98, y + high, 0], .27); }
  if (near) for (let i = 0; i < 5; i++) s.ball([Math.cos(i * 1.26) * .22, 4.35, Math.sin(i * 1.26) * .22], [.13, .13, .13], 3, 5, 0, () => [.98, .45, .5]);
  return s;
}
/** Boulders of a size to sit on: `cap` is what lies on top of them. */
function boulders(near: boolean, low: Rgb, high: Rgb, cap: Rgb): PaintedShape {
  const s = new PaintedShape(11), paint = (up: number) => up > .74 ? cap : blend(low, high, up * 1.2);
  s.ball([0, .35, 0], [1.25, .85, 1], near ? 6 : 3, near ? 9 : 6, .07, paint);
  if (near) { s.ball([1.25, .1, .5], [.6, .45, .55], 4, 7, .08, paint); s.ball([-.75, .1, 1], [.42, .32, .45], 4, 6, .08, paint); }
  return s;
}
/** Six-sided columns packed together, each broken off at its own height. */
function basalt(near: boolean): PaintedShape {
  const s = new PaintedShape(83), spots = near ? 12 : 5;
  for (let i = 0; i < spots; i++) { const a = i * 2.4, r = near ? .62 * Math.sqrt(i) : i ? 1.35 : 0, x = Math.cos(a) * r, z = Math.sin(a) * r, high = Math.max(.5, 4.2 - r * 1.35 + Math.sin(i * 3.7) * .8); s.prism([x, -.6, z], [x, high, z], near ? .58 : .95, 6, 0, BASALT_LOW, BASALT_HIGH, [.62, .56, .56]); }
  return s;
}
function crystals(near: boolean): PaintedShape {
  const s = new PaintedShape(19);
  for (let i = 0; i < (near ? 7 : 3); i++) { const a = i * 2.4 + .5, lean = i ? .75 + .12 * i : .12, high = i ? 2.6 - i * .22 : 4.2; s.prism([Math.cos(a) * .3 * Math.min(i, 2), -.3, Math.sin(a) * .3 * Math.min(i, 2)], [Math.cos(a) * lean, high, Math.sin(a) * lean], i ? .3 : .52, near ? 6 : 4, .3, ICE_LOW, ICE_HIGH, SNOW); }
  return s;
}
/** Small things seen only from near by. */
function fern(): PaintedShape { const s = new PaintedShape(3); for (let i = 0; i < 9; i++) s.blade([0, 0, 0], i / 9 * TAU + (i % 2) * .2, .95, .95 + (i % 3) * .18, .26, LEAF_LOW, hex('#8fca58'), 3); return s; }
function toadstools(): PaintedShape {
  const s = new PaintedShape(4), cream = hex('#f7ecd4');
  for (const [x, z, h, r] of [[0, 0, .5, .3], [.38, .2, .32, .2], [-.2, .34, .24, .15]] as const) { s.stem([x, 0, z], [x, h, z], .07, .05, 5, cream, cream); s.ball([x, h, z], [r, r * .62, r], 4, 8, 0, up => up > .48 ? hex('#ea5a4e') : cream); }
  return s;
}
function bells(): PaintedShape { const s = new PaintedShape(6), lilac = hex('#8f86e8'), pale = hex('#c9c4ff'); for (let i = 0; i < 6; i++) { const a = i * 2.4, r = .14 * Math.sqrt(i) * 1.6, x = Math.cos(a) * r, z = Math.sin(a) * r, h = .42 + (i % 3) * .1; s.blade([x, 0, z], a, .3, h, .05, LEAF_LOW, LEAF, 2); s.ball([x + Math.cos(a) * h * .2, h * .92, z + Math.sin(a) * h * .2], [.07, .1, .07], 3, 5, 0, up => blend(lilac, pale, up)); } return s; }
function tussock(low: Rgb, high: Rgb, count: number, tall: number, lean: number): PaintedShape { const s = new PaintedShape(8); for (let i = 0; i < count; i++) { const a = i * 2.4, r = .05 * Math.sqrt(i); s.blade([Math.cos(a) * r, 0, Math.sin(a) * r], a, lean * (.6 + (i % 4) * .2), tall * (.7 + (i % 3) * .2), .07, low, high, 2); } return s; }
function pebbles(low: Rgb, high: Rgb): PaintedShape { const s = new PaintedShape(9); for (let i = 0; i < 4; i++) { const a = i * 2.4, r = i * .24; s.ball([Math.cos(a) * r, .03, Math.sin(a) * r], [.2 - i * .02, .12, .16], 3, 5, .08, up => blend(low, high, up)); } return s; }

/** Every plant and stone the lands are dressed with. They share one material and carry their own colours. */
export function createLandPlants(scene: Scene) {
  const material = new StandardMaterial('continent-plants', scene);
  material.diffuseColor.setAll(.72); material.specularColor = Color3.Black(); material.ambientColor.setAll(.72); material.emissiveColor.set(.1, .15, .2);
  material.backFaceCulling = false; material.twoSidedLighting = false;
  const both = (name: string, shape: (near: boolean) => PaintedShape): LandPlant => ({ near: shape(true).build(scene, `continent-${name}`, material), far: shape(false).build(scene, `continent-${name}-far`, material) });
  const small = (name: string, shape: PaintedShape) => shape.build(scene, `continent-${name}`, material);
  return {
    broadleaf: both('broadleaf', broadleaf), pine: both('pine', n => pine(n, false)), snowPine: both('snow-pine', n => pine(n, true)), cactus: both('cactus', cactus), basalt: both('basalt', basalt), crystals: both('crystals', crystals),
    stone: both('stone', n => boulders(n, hex('#77808a'), hex('#c2bfb2'), hex('#9dba6a'))), sandstone: both('sandstone', n => boulders(n, hex('#b0764c'), hex('#eab987'), hex('#f6d5a4'))), snowrock: both('snowrock', n => boulders(n, hex('#6d829c'), hex('#aebfd2'), SNOW)),
    small: {
      fern: small('fern', fern()), toadstools: small('toadstools', toadstools()), bells: small('bells', bells()), straw: small('straw', tussock(STRAW_LOW, STRAW_HIGH, 14, .7, .7)), silver: small('silver-grass', tussock(hex('#8a8a4c'), SILVER, 16, 1.35, .55)),
      frost: small('frost-grass', tussock(hex('#7ea6c4'), SNOW, 12, .5, .8)), gravel: small('gravel', pebbles(hex('#a06a44'), hex('#f0c999'))), cinders: small('cinders', pebbles(BASALT_LOW, BASALT_HIGH)),
    },
  };
}
export type LandPlants = ReturnType<typeof createLandPlants>;
