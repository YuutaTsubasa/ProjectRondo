import type { Scene } from '@babylonjs/core/scene';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { PointLight } from '@babylonjs/core/Lights/pointLight';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { GALLERY_NAME, LOBBY, LOBBY_DESK, LOBBY_KEEPER, LOBBY_ORIGIN } from '../../domain/town/gallery';
import { createFolkFigure, type FolkModel } from '../city/folkFigure';
import { drawSign } from '../parlor/parlorSign';
import { createRoomBuilder, picture, roomPoint, type GalleryMaterials } from './galleryKit';

export interface GalleryLobby { readonly root: TransformNode; readonly keeper: TransformNode; readonly casters: AbstractMesh[]; readonly receivers: AbstractMesh[] }

/** The front room of 白石藏品館: the keeper at a desk, the way down to the gallery behind it, and the street behind you. */
export async function createGalleryLobby(scene: Scene, materials: GalleryMaterials, keeperModel: FolkModel): Promise<GalleryLobby> {
  const { plaster, trim, dado, dadoDark, gold, wood, carpet, carpetEdge, light, day, plinth } = materials;
  const room = createRoomBuilder(scene, 'lobby', [LOBBY_ORIGIN.x, LOBBY_ORIGIN.y, LOBBY_ORIGIN.z], materials), { box, face, solid, add } = room;
  const { minX, maxX, minZ, maxZ, height: H } = LOBBY, width = maxX - minX, depth = maxZ - minZ, cz = (minZ + maxZ) / 2, back = Math.PI;
  room.floor(minX, maxX, minZ, maxZ); solid([0, -.5, cz], [width + 2, 1, depth + 2]);
  // Walls over a panelled dado, as in the gallery below.
  for (const [x, z, alongX, out] of [[0, maxZ, true, -1], [0, minZ, true, 1], [minX, cz, false, 1], [maxX, cz, false, -1]] as const) {
    const length = alongX ? width : depth;
    const piece = (id: string, y: number, h: number, thick: number, material: typeof plaster, run: number = length, at = 0) =>
      box(id, alongX ? [x + at, y, z + out * thick / 2] : [x + out * thick / 2, y, z + at], alongX ? [run, h, thick] : [thick, h, run], material);
    box('wall', alongX ? [x, H / 2, z - out * .15] : [x - out * .15, H / 2, z], alongX ? [length + .6, H, .3] : [.3, H, length + .6], plaster);
    solid(alongX ? [x, H / 2, z - out * .5] : [x - out * .5, H / 2, z], alongX ? [length, H + 2, 1] : [1, H + 2, length]);
    piece('dado', .5, 1, .03, dado); piece('skirting', .09, .18, .06, trim); piece('rail', 1.02, .07, .07, gold); piece('cornice', H - .09, .18, .12, trim); piece('cornice-line', H - .21, .03, .06, gold);
    const panels = Math.round(length / 1.3), step = length / panels;
    for (let k = 0; k < panels; k++) piece('dado-panel', .56, .58, .045, dadoDark, step - .3, (k + .5) * step - length / 2);
  }
  box('ceiling', [0, H + .1, cz], [width + .6, .2, depth + .6], trim); solid([0, H + .6, cz], [width + 2, 1, depth + 2]);
  for (const z of [-4.8, -1.25, 2.3]) { box('light-frame', [0, H - .02, z], [2.2, .1, 2.2], gold); box('light', [0, H - .06, z], [2, .06, 2], light); }

  /** A doorway in a wall across the room: `out` is the way it is seen from. */
  const doorway = (x: number, z: number, w: number, h: number, out: number, fill: typeof plaster) => {
    box('door-light', [x, h / 2, z + out * .06], [w, h, .04], fill);
    for (const side of [-1, 1]) box('door-post', [x + side * (w / 2 + .1), h / 2, z + out * .08], [.2, h, .18], trim);
    box('door-head', [x, h + .1, z + out * .08], [w + .4, .2, .2], trim); box('door-line', [x, h + .23, z + out * .08], [w + .5, .05, .24], gold);
  };
  doorway(0, minZ, 1.7, 2.8, 1, day);
  // The way down, at the back on the left: steps going under a sign.
  const stairX = 3.3;
  doorway(stairX, maxZ, 1.6, 2.6, -1, materials.glow('stairwell', '#ffe9bd', .8));
  for (let k = 0; k < 3; k++) box('step', [stairX, .42 - k * .14, maxZ - .12], [1.5, .03, .1], wood);
  face('stairs-sign', [stairX, 3.15, maxZ - .08], 1.7, .43, back, await drawSign(scene, 'lobby-stairs-sign', ['地下藏品廊'], 768, 194));

  // Tall windows on both sides, the harbour's picture between those on the left.
  for (const x of [minX, maxX]) for (const z of [-4.4, 1.9]) {
    const out = -Math.sign(x);
    box('window', [x + out * .03, 2.35, z], [.03, 1.9, 1.2], day);
    for (const dz of [-.65, .65]) box('window-post', [x + out * .06, 2.35, z + dz], [.12, 2.05, .1], trim);
    for (const y of [1.36, 3.34]) box('window-rail', [x + out * .06, y, z], [.14, .1, 1.4], trim);
    box('window-bar', [x + out * .05, 2.35, z], [.05, 1.9, .05], trim); box('window-bar', [x + out * .05, 2.6, z], [.05, .05, 1.2], trim);
  }
  room.frame([minX + .01, 2.4, -1.25], 1.9, 1.07, Math.PI / 2); face('lobby-harbour', [minX + .05, 2.4, -1.25], 1.9, 1.07, Math.PI / 2, picture(scene, 'harbour'), .4);
  room.frame([maxX - .01, 2.4, -1.25], 1.9, 1.07, -Math.PI / 2); face('lobby-meadow', [maxX - .05, 2.4, -1.25], 1.9, 1.07, -Math.PI / 2, picture(scene, 'meadow'), .4);

  // The desk, its bell and its book, under the museum's name.
  const { x: dx, z: dz, width: dw, depth: dd } = LOBBY_DESK;
  box('desk', [dx, .52, dz], [dw, 1.04, dd], dado); box('desk-foot', [dx, .08, dz], [dw + .08, .16, dd + .08], trim); box('desk-top', [dx, 1.08, dz], [dw + .16, .08, dd + .16], wood); box('desk-line', [dx, 1.02, dz], [dw + .06, .03, dd + .06], gold);
  for (let k = -1; k <= 1; k++) box('desk-panel', [dx + k * 1.02, .55, dz - dd / 2 - .01], [.84, .62, .04], dadoDark);
  solid([dx, .6, dz], [dw + .1, 1.2, dd + .1]);
  const paper = materials.make('paper', '#fdf8ea', .9);
  for (const side of [-1, 1]) box('book', [dx - .75 + side * .16, 1.14, dz - .05], [.31, .03, .42], paper); box('book-cover', [dx - .75, 1.125, dz - .05], [.68, .02, .46], dado);
  const bell = add(CreateSphere('lobby-bell', { diameter: .2, slice: .5, segments: 12 }, scene), gold); bell.position.set(dx + .85, 1.14, dz - .12);
  const knob = add(CreateSphere('lobby-bell-knob', { diameter: .05, segments: 8 }, scene), wood); knob.position.set(dx + .85, 1.25, dz - .12);
  box('plaque-back', [0, 2.85, maxZ - .03], [3.5, 1.12, .06], wood);
  face('plaque', [0, 2.85, maxZ - .07], 3.3, .95, back, await drawSign(scene, 'lobby-plaque', [GALLERY_NAME, 'WHITE STONE COLLECTION'], 1024, 295), .25);

  // A runner from the door to the desk, a potted bay in each front corner, a rope by the stairs.
  box('runner', [0, .012, -2.9], [1.6, .024, 7.4], carpet); for (const side of [-1, 1]) box('runner-edge', [side * .84, .013, -2.9], [.09, .026, 7.4], carpetEdge);
  const leaves = materials.make('bay', '#4c7d43', .9);
  for (const x of [minX + .7, maxX - .7]) {
    const pot = add(CreateCylinder('lobby-pot', { height: .55, diameterTop: .62, diameterBottom: .46, tessellation: 20 }, scene), plinth); pot.position.set(x, .275, minZ + .7);
    const stem = add(CreateCylinder('lobby-stem', { height: .7, diameter: .07 }, scene), wood); stem.position.set(x, .85, minZ + .7);
    const crown = add(CreateSphere('lobby-crown', { diameter: .9, segments: 12 }, scene), leaves); crown.position.set(x, 1.5, minZ + .7);
    solid([x, .9, minZ + .7], [.62, 1.8, .62]);
  }
  for (const x of [2.25, 4.35]) {
    const post = add(CreateCylinder('lobby-rope-post', { height: .95, diameter: .06 }, scene), gold); post.position.set(x, .475, 3.55);
    const top = add(CreateSphere('lobby-rope-top', { diameter: .12, segments: 8 }, scene), gold); top.position.set(x, .97, 3.55);
  }
  box('rope', [stairX, .82, 3.55], [2.1, .05, .05], carpet); solid([stairX, .6, 3.55], [2.3, 1.2, .2]);

  const meshes: Mesh[] = room.merge(new Set());
  const lamp = new PointLight('lobby-lamp', roomPoint(room, 0, 3.4, -1.6), scene);
  lamp.diffuse = Color3.FromHexString('#fff0d2'); lamp.intensity = 26; lamp.range = 14; lamp.includedOnlyMeshes = meshes;

  const keeper = createFolkFigure(scene, keeperModel, 'gallery-keeper');
  keeper.place(LOBBY_ORIGIN.x + LOBBY_KEEPER.x, LOBBY_ORIGIN.y, LOBBY_ORIGIN.z + LOBBY_KEEPER.z, LOBBY_KEEPER.yaw); keeper.show(true); keeper.stand();
  return { root: room.root, keeper: keeper.root, casters: meshes.filter(m => /plinth|wood|bay|dado$/.test(m.name)), receivers: meshes };
}
