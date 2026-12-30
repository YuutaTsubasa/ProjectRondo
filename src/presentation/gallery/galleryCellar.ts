import type { Scene } from '@babylonjs/core/scene';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { PointLight } from '@babylonjs/core/Lights/pointLight';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { ChangeId } from '../../domain/minigames/inspection';
import { CELLAR_END_Z, CELLAR_ORIGIN, HALL, PASSAGE, PASSAGE_MIDDLE } from '../../domain/town/gallery';
import { BANNER_SIZE, bannerMaterial } from '../city/cityBanners';
import { loadUnitModel, type TownModel } from '../city/townModels';
import { beachBall } from '../region/beachVolleyball';
import { drawSign } from '../parlor/parlorSign';
import { createRoomBuilder, exhibit, painted, picture, roomPoint, type GalleryMaterials } from './galleryKit';
import { paintClock, paintFish, paintShield, windTile } from './galleryPaint';

/** What is on show that the city already has: its model files, by name. */
const MODELS = {
  boat: '/continent/sailboat.glb', tower: '/town/tower.glb', house: '/town/villa.glb', mushroom: '/continent/mushroom-house.glb', post: '/continent/post-box.glb', lamp: '/continent/street-lamp.glb',
  bench: '/continent/park-bench.glb', planter: '/continent/stone-planter.glb', cactus: '/continent/cactus.glb', barrel: '/continent/cargo-barrel.glb', crate: '/continent/cargo-crate.glb', table: '/continent/cafe-table.glb',
  chair: '/continent/cafe-chair.glb', stallBlue: '/continent/market-stall-blue.glb', stallGold: '/continent/market-stall-gold.glb', snowman: '/continent/snowman.glb',
} as const;
type Kind = keyof typeof MODELS;
const kindOf = (url: string) => url.slice(url.lastIndexOf('/') + 1, -4);

const LEFT = HALL.halfWidth, RIGHT = -HALL.halfWidth, FROM_LEFT = -Math.PI / 2, FROM_RIGHT = Math.PI / 2, BACK = Math.PI;

export interface GalleryCellar {
  readonly root: TransformNode;
  readonly casters: AbstractMesh[]; readonly receivers: AbstractMesh[];
  /** Everything on show has arrived, so every change can be made; gives the models that came last. */
  readonly ready: Promise<AbstractMesh[]>;
  /** Makes one change to the room as it should be, or with null puts everything back. */
  show(change: ChangeId | null): void;
}

/** The gallery under 白石藏品館: one hall of the White City's things between two bent passages. */
export async function createGalleryCellar(scene: Scene, materials: GalleryMaterials): Promise<GalleryCellar> {
  const { plaster, trim, dado, dadoDark, gold, wood, carpet, carpetEdge, light } = materials;
  const room = createRoomBuilder(scene, 'cellar', [CELLAR_ORIGIN.x, CELLAR_ORIGIN.y, CELLAR_ORIGIN.z], materials), { box, face, solid, add } = room;
  const { halfWidth: W, halfLength: L, height: H } = HALL, P = PASSAGE.half, leg = PASSAGE.leg, C = PASSAGE.across / 2, ph = PASSAGE.height;
  const keep = new Set<Mesh>(), casters: AbstractMesh[] = [];

  // One floor under everything, for the feet.
  solid([0, -.5, 0], [2 * (C * 2 + P + 2), 1, 2 * CELLAR_END_Z + 4]);

  /** A wall along x or z between two corners, `face` the side it is seen from: plaster over a panelled blue dado. */
  const wall = (x0: number, z0: number, x1: number, z1: number, height: number, out: readonly [number, number]) => {
    const along = x0 === x1 ? 'z' : 'x', length = Math.hypot(x1 - x0, z1 - z0), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, t = .3;
    const piece = (id: string, y: number, h: number, thick: number, material: PBRMaterial, run = length, at = 0) => {
      const off = thick / 2 - .001, x = cx + out[0] * off + (along === 'x' ? at : 0), z = cz + out[1] * off + (along === 'z' ? at : 0);
      box(id, [x, y, z], along === 'x' ? [run, h, thick] : [thick, h, run], material);
    };
    box('wall', [cx - out[0] * t / 2, height / 2, cz - out[1] * t / 2], along === 'x' ? [length + 2 * t, height, t] : [t, height, length + 2 * t], plaster);
    solid([cx - out[0] * .5, height / 2, cz - out[1] * .5], along === 'x' ? [length, height + 2, 1] : [1, height + 2, length]);
    piece('dado', .5, 1, .03, dado); piece('skirting', .09, .18, .06, trim); piece('rail', 1.02, .07, .07, gold); piece('cornice', height - .09, .18, .12, trim); piece('cornice-line', height - .21, .03, .06, gold);
    const panels = Math.max(1, Math.round(length / 1.3)), step = length / panels;
    for (let k = 0; k < panels; k++) piece('dado-panel', .56, .58, .045, dadoDark, Math.max(.2, step - .3), (k + .5) * step - length / 2);
  };

  // The hall.
  room.floor(-W, W, -L, L);
  for (const side of [-1, 1]) {
    wall(side * W, -L, side * W, L, H, [-side, 0]);
    for (const end of [-1, 1]) {
      wall(Math.min(side * P, side * W), end * L, Math.max(side * P, side * W), end * L, H, [0, -end]);
      // The doorway's gilt reveal.
      box('reveal', [side * (P + .06), ph / 2, end * (L - .05)], [.16, ph, .14], trim); box('reveal-line', [side * (P + .15), ph / 2, end * (L - .04)], [.04, ph, .1], gold);
    }
  }
  for (const end of [-1, 1]) {
    box('over-door', [0, (H + ph) / 2, end * (L + .15)], [2 * P + .02, H - ph, .3], plaster); box('door-head', [0, ph + .08, end * (L - .05)], [2 * P + .4, .16, .16], trim); box('door-head-line', [0, ph + .18, end * (L - .05)], [2 * P + .5, .04, .2], gold);
    solid([0, (H + ph) / 2, end * (L + .15)], [2 * P, H - ph, .3]);
    box('cornice', [0, H - .09, end * (L - .06)], [2 * P, .18, .12], trim);
  }
  box('ceiling', [0, H + .1, 0], [2 * W + .6, .2, 2 * L + .6], trim); solid([0, H + .6, 0], [2 * W + 2, 1, 2 * L + 2]);
  // Skylights: five bright panes in gilt frames down the middle.
  for (let k = -2; k <= 2; k++) { box('skylight-frame', [0, H - .02, k * 3.8], [2.6, .1, 2.6], gold); box('skylight', [0, H - .06, k * 3.8], [2.4, .06, 2.4], light); }

  // The passages. Each is one half and the same half turned round its middle, so that turning it changes nothing.
  const half = createRoomBuilder(scene, 'passage', [0, 0, 0], materials);
  {
    const quiet = (x: number, z: number, w: number, d: number, out: readonly [number, number]) => {
      const alongX = w > d, length = alongX ? w : d, t = .3;
      half.box('wall', [x - out[0] * t / 2, ph / 2, z - out[1] * t / 2], alongX ? [length, ph, t] : [t, ph, length], plaster);
      for (const [y, h, thick, material] of [[.5, 1, .03, dado], [.09, .18, .06, trim], [1.02, .07, .07, gold], [ph - .08, .16, .12, trim]] as const)
        half.box('band', [x + out[0] * thick / 2, y, z + out[1] * thick / 2], alongX ? [length, h, thick] : [thick, h, length], material);
      const panels = Math.max(1, Math.round(length / 1.3)), step = length / panels;
      for (let k = 0; k < panels; k++) { const at = (k + .5) * step - length / 2; half.box('dado-panel', [x + (alongX ? at : out[0] * .022), .56, z + (alongX ? out[1] * .022 : at)], alongX ? [step - .3, .58, .045] : [.045, .58, step - .3], dadoDark); }
    };
    const near = -C - P, far = -P - leg;
    half.floor(near, 0, -P, P); half.floor(near, -C + P, far, -P);
    quiet((near + 0) / 2, P, -near, .1, [0, -1]);
    quiet(near, (far + P) / 2, .1, P - far, [1, 0]);
    quiet(-C + P, (far - P) / 2, .1, leg, [-1, 0]);
    quiet((-C + P) / 2, -P, C - P, .1, [0, 1]);
    half.box('ceiling', [near / 2, ph + .1, 0], [-near + .3, .2, 2 * P + .6], trim); half.box('ceiling', [-C, ph + .1, (far - P) / 2], [2 * P + .6, .2, leg], trim);
    for (const [x, z] of [[-C, 0], [-C, -P - leg / 2], [-C / 2 + .6, 0]] as const) { half.box('light-frame', [x, ph - .01, z], [1.3, .06, 1.3], gold); half.box('light', [x, ph - .04, z], [1.15, .05, 1.15], light); }
    // Half an arch at the middle; the other half is the turned copy's.
    for (const z of [-1, 1]) { half.box('pilaster', [-.14, ph / 2, z * (P - .1)], [.28, ph, .2], trim); half.box('pilaster-line', [-.29, ph / 2, z * (P - .07)], [.03, ph, .14], gold); }
    half.box('arch', [-.14, ph - .14, 0], [.28, .28, 2 * P], trim); half.box('arch-line', [-.29, ph - .3, 0], [.03, .04, 2 * P], gold);
  }
  const halves = half.merge(new Set()), passages: AbstractMesh[] = [];
  for (const end of [-1, 1]) for (const turn of [0, 1]) {
    const node = new TransformNode('cellar-passage', scene); node.parent = room.root; node.position.set(end * PASSAGE_MIDDLE.x, 0, end * PASSAGE_MIDDLE.z); node.rotation.y = turn * Math.PI;
    for (const part of halves) { const copy = part.clone(`${part.name}-${end}-${turn}`, node, true); copy.unfreezeWorldMatrix(); copy.position.setAll(0); copy.isPickable = false; copy.computeWorldMatrix(true); copy.freezeWorldMatrix(); passages.push(copy); }
    const m = turn ? -1 : 1, cx = end * PASSAGE_MIDDLE.x, cz = end * PASSAGE_MIDDLE.z, block = (x: number, z: number, w: number, d: number) => solid([cx + m * x, ph / 2, cz + m * z], [w, ph + 2, d]);
    block(-(C + P) / 2, P + .5, C + P + 1, 1); block(-C - P - .5, -leg / 2, 1, 2 * P + leg);
    block(-C + P + .5, -P - leg / 2, 1, leg); block((-C + P) / 2, -P - .5, C - P, 1);
    solid([cx - m * (C + P) / 2, ph + .5, cz], [C + P, 1, 2 * P + 1]); solid([cx - m * C, ph + .5, cz - m * (P + leg / 2)], [2 * P + 1, 1, leg]);
  }
  half.root.dispose(false);
  // The outer ends: the stairs up at the start, a plain wall at the other.
  for (const end of [-1, 1]) {
    const x = end * PASSAGE.across, z = end * CELLAR_END_Z;
    wall(x - P, z, x + P, z, ph, [0, -end]);
  }
  {
    const x = -PASSAGE.across, z = -CELLAR_END_Z;
    box('stairs-light', [x, 1.35, z + .1], [1.5, 2.5, .04], materials.day);
    for (const side of [-1, 1]) box('stairs-post', [x + side * .84, 1.35, z + .1], [.18, 2.7, .2], trim);
    box('stairs-head', [x, 2.7, z + .1], [1.86, .2, .22], trim); box('stairs-head-line', [x, 2.83, z + .1], [1.96, .05, .26], gold);
    for (let k = 0; k < 3; k++) box('step', [x, .09 + k * .17, z + .5 - k * .14], [1.5, .17, .3], trim);
    solid([x, .2, z + .35], [1.6, .4, .6]);
    face('stairs-sign', [x, 3.06, z + .09], 1.3, .34, 0, await drawSign(scene, 'cellar-stairs-sign', ['回櫃台'], 512, 134));
  }

  // The runner down the hall.
  const runner = box('runner', [0, .012, 0], [2, .024, 2 * L - .8], carpet); keep.add(runner);
  for (const side of [-1, 1]) box('runner-edge', [side * 1.04, .013, 0], [.1, .026, 2 * L - .8], carpetEdge);
  const redCarpet = materials.make('carpet-red', '#9c2f35', .95);

  // ---- What is on show. Each change is a way to put one thing wrong, and back.
  const changes = {} as Record<ChangeId, (on: boolean) => void>;
  const hide = (mesh: AbstractMesh) => (on: boolean) => mesh.setEnabled(!on);
  const reveal = (mesh: AbstractMesh) => { mesh.setEnabled(false); return (on: boolean) => mesh.setEnabled(on); };
  const wear = (mesh: Mesh, other: PBRMaterial) => { const own = mesh.material; return (on: boolean) => { mesh.material = on ? other : own; }; };
  const image = (mesh: Mesh, other: PBRMaterial['albedoTexture']) => { const m = mesh.material as PBRMaterial, own = m.albedoTexture; return (on: boolean) => { m.albedoTexture = on ? other : own; if (m.emissiveTexture) m.emissiveTexture = m.albedoTexture; }; };
  const kept = (mesh: Mesh) => { keep.add(mesh); return mesh; };
  changes['carpet-red'] = wear(runner, redCarpet);

  // Pictures: the harbour on the right, the meadow on the left, 一目元 by the way out.
  room.frame([RIGHT + .01, 2.45, -5], 3, 1.69, FROM_RIGHT);
  const harbour = kept(face('harbour', [RIGHT + .05, 2.45, -5], 3, 1.69, FROM_RIGHT, picture(scene, 'harbour'), .42));
  changes['harbour-night'] = image(harbour, picture(scene, 'harbour-night')); changes['harbour-boat'] = image(harbour, picture(scene, 'harbour-boat'));
  room.frame([LEFT - .01, 2.45, -1.6], 3, 1.69, FROM_LEFT);
  changes['meadow-snow'] = image(kept(face('meadow', [LEFT - .05, 2.45, -1.6], 3, 1.69, FROM_LEFT, picture(scene, 'meadow'), .42)), picture(scene, 'meadow-snow'));
  room.frame([LEFT - .01, 2.5, 8], 1.7, 1.7, FROM_LEFT);
  changes['eye-shut'] = image(kept(face('eye', [LEFT - .05, 2.5, 8], 1.7, 1.7, FROM_LEFT, picture(scene, 'eye'), .42)), picture(scene, 'eye-shut'));

  // The clock over the way on.
  const clock = kept(face('clock', [0, 4, L - .13], .92, .92, BACK, painted(scene, 'clock', 512, 512, ctx => paintClock(ctx, 10, 10)), .35));
  changes['clock-time'] = image(clock, painted(scene, 'clock-other', 512, 512, ctx => paintClock(ctx, 4, 0)));

  // Either side of it: a shield, and four mahjong tiles for the four winds.
  const shield = kept(face('shield', [-2.95, 2.5, L - .09], 1.5, 1.7, BACK, painted(scene, 'shield', 512, 580, paintShield), .3));
  changes['shield-turned'] = on => { shield.rotation.z = on ? Math.PI : 0; };
  box('tile-shelf', [2.95, 1.86, L - .14], [1.9, .07, .28], wood); box('tile-shelf-line', [2.95, 1.81, L - .27], [1.9, .03, .03], gold);
  const winds = await Promise.all(['東', '南', '西', '北'].map((wind, i) => windTile(scene, i, wind)));
  winds.forEach((texture, i) => {
    const x = 2.95 + .66 - i * .44;
    box('tile', [x, 2.17, L - .13], [.38, .54, .16], materials.trim); box('tile-back', [x, 2.17, L - .04], [.385, .545, .05], materials.dado);
    const front = kept(face(`tile-${i}`, [x, 2.17, L - .213], .35, .5, BACK, texture, .25));
    if (i === 1 || i === 2) { const swap = image(front, winds[3 - i]), before = changes['tiles-swapped']; changes['tiles-swapped'] = on => { before?.(on); swap(on); }; }
  });

  // The fish, on its board.
  box('fish-board', [RIGHT + .04, 2.4, 3.2], [.08, 1.02, 2.1], wood); room.frame([RIGHT + .01, 2.4, 3.2], 2.1, 1.02, FROM_RIGHT);
  const fish = kept(face('fish', [RIGHT + .1, 2.4, 3.2], 1.9, .95, FROM_RIGHT, painted(scene, 'fish', 768, 384, paintFish), .3));
  changes['fish-turned'] = image(fish, painted(scene, 'fish-turned', 768, 384, ctx => { ctx.translate(768, 0); ctx.scale(-1, 1); paintFish(ctx); }));

  // Four banners, two to a side.
  const blue = bannerMaterial(scene, 'gallery-banner'), red = bannerMaterial(scene, 'gallery-banner-red', ['#7d1f27', '#a93238']);
  for (const m of [blue, red]) { m.emissiveTexture = m.albedoTexture; m.emissiveColor = new Color3(.18, .18, .18); }
  const banners = ([[RIGHT, -8, FROM_RIGHT], [RIGHT, .1, FROM_RIGHT], [LEFT, -5.4, FROM_LEFT], [LEFT, 5, FROM_LEFT]] as const).map(([x, z, yaw], i) => {
    const out = Math.sign(-x), scale = .8, length = BANNER_SIZE.length * scale, top = 4.05;
    box('banner-rod', [x + out * .14, top + .02, z], [.05, .05, BANNER_SIZE.width * scale + .3], gold);
    const cloth = kept(face(`banner-${i}`, [x + out * .13, top - length / 2, z], BANNER_SIZE.width * scale, length, yaw, blue.albedoTexture!));
    cloth.material = blue;
    return cloth;
  });
  changes['banner-red'] = wear(banners[2], red); changes['banner-gone'] = hide(banners[1]);

  // Four pendant lamps.
  const pendants = ([[-2.3, -4], [2.3, -4], [-2.3, 4.6], [2.3, 4.6]] as const).map(([x, z]) => {
    const pendant = new TransformNode('cellar-pendant', scene); pendant.parent = room.root; pendant.position.set(x, 3.75, z);
    const part = (mesh: Mesh, y: number, material: PBRMaterial) => { add(mesh, material); mesh.parent = pendant; mesh.position.y = y; kept(mesh); };
    part(CreateCylinder('cellar-pendant-cord', { height: H - 3.75, diameter: .03 }, scene), (H - 3.75) / 2, gold);
    part(CreateCylinder('cellar-pendant-shade', { height: .34, diameterTop: .22, diameterBottom: .8, tessellation: 24, cap: 2 }, scene), 0, dado);
    part(CreateCylinder('cellar-pendant-rim', { height: .05, diameter: .82, tessellation: 24 }, scene), -.17, gold);
    part(CreateSphere('cellar-pendant-bulb', { diameter: .3, segments: 10 }, scene), -.2, light);
    return pendant;
  });
  changes['pendant-gone'] = on => pendants[2].setEnabled(!on);

  // Stands.
  room.plinth(-2.75, -1.5, 1.5, 2.5, .75); // the boat
  room.plinth(2.8, -8, 1, 1, .4); // the letter box
  room.plinth(2.75, -5.4, 1.5, 1.5, .6); // the tower
  room.plinth(2.7, 1.9, 1.9, 1.9, .6); // the house
  room.plinth(-3, 6.1, .8, .8, 1.05); // the ball
  room.plinth(3.05, 8.5, 1.1, 1.1, .3); // nothing, as a rule
  const ball = kept(add(beachBall(scene), materials.make('ball', '#ffffff', .6))); ball.useVertexColors = true;
  const radius = ball.getBoundingInfo().boundingBox.extendSize.y, sit = (size: number) => { const r = size / 2; ball.scaling.setAll(r / radius); ball.position.set(-3, 1.05 + r, 6.1); };
  sit(.55);
  changes['volleyball-gone'] = hide(ball); changes['volleyball-big'] = on => sit(on ? 1.05 : .55);

  const staticMeshes = room.merge(keep);
  casters.push(...staticMeshes.filter(m => /plinth|ball|wood/.test(m.name)));

  const lamp = (x: number, y: number, z: number, intensity: number, range: number) => { const l = new PointLight('cellar-lamp', roomPoint(room, x, y, z), scene); l.diffuse = Color3.FromHexString('#fff0d2'); l.specular = Color3.FromHexString('#8a8272'); l.intensity = intensity; l.range = range; return l; };
  const hallLamps = [lamp(0, 3.6, -5.5, 26, 16), lamp(0, 3.6, 5.5, 26, 16)], passageLamps = [-1, 1].map(end => lamp(end * PASSAGE_MIDDLE.x, 2.9, end * PASSAGE_MIDDLE.z, 20, 13));
  const inHall: AbstractMesh[] = [...staticMeshes];
  hallLamps.forEach(l => { l.includedOnlyMeshes = inHall; });
  passageLamps.forEach((l, i) => { l.includedOnlyMeshes = passages.slice(i * passages.length / 2, (i + 1) * passages.length / 2); });

  // ---- The models, which the city or the towns have loaded or are about to.
  const kinds = Object.keys(MODELS) as Kind[], postBlue = picture(scene, 'post-blue', false);
  const ready = Promise.all(kinds.map(k => loadUnitModel(scene, MODELS[k], kindOf(MODELS[k])))).then(loaded => {
    if (scene.isDisposed) return [];
    const model = Object.fromEntries(kinds.map((k, i) => [k, loaded[i]])) as Record<Kind, TownModel>, models: Mesh[] = [];
    const put = (kind: Kind, x: number, y: number, z: number, tall: number, yaw: number) => { const mesh = exhibit(scene, room, model[kind], [x, y, z], tall, yaw); models.push(mesh); return mesh; };
    const turn = (mesh: Mesh) => { const own = mesh.rotation.y; return (on: boolean) => { mesh.rotation.y = own + (on ? Math.PI : 0); }; };

    changes['boat-turned'] = turn(put('boat', -2.75, .75, -1.5, 2.1, 0));
    const post = put('post', 2.8, .4, -8, 1.45, FROM_LEFT);
    changes['post-gone'] = hide(post); changes['post-blue'] = image(post, postBlue);
    const tower = put('tower', 2.75, .6, -5.4, 2.7, FROM_LEFT);
    changes['tower-short'] = on => { tower.scaling.y = on ? 1.7 : 2.7; };
    const house = put('house', 2.7, .6, 1.9, 1.5, FROM_LEFT), mushroom = put('mushroom', 2.7, .6, 1.9, 1.7, FROM_LEFT), swapHouse = reveal(mushroom);
    changes['house-mushroom'] = on => { swapHouse(on); house.setEnabled(!on); };

    // Lamps at the two ends, benches between the pictures, a planter under the meadow.
    const lamps = ([[-3.4, -9.35], [3.4, -9.35], [-3.4, 9.3]] as const).map(([x, z]) => { solid([x, 1.3, z], [.4, 2.6, .4]); return put('lamp', x, 0, z, 2.9, 0); });
    changes['lamp-gone'] = hide(lamps[2]);
    solid([-3.45, .45, -5], [.9, .9, 2]);
    changes['bench-turned'] = turn(put('bench', -3.4, 0, -5, .95, FROM_RIGHT));
    solid([3.4, .5, -1.6], [1, 1, 1]);
    put('planter', 3.4, 0, -1.6, .75, 0);
    const cactus = put('cactus', 3.4, .5, -1.6, 1.2, 0), leaves = add(CreateSphere('cellar-planter-leaves', { diameterX: .85, diameterY: .75, diameterZ: .85, segments: 10 }, scene), materials.make('leaves', '#4f8a45', .9));
    leaves.position.set(3.4, .95, -1.6); models.push(leaves);
    const swapPlant = reveal(cactus); changes['planter-cactus'] = on => { swapPlant(on); leaves.setEnabled(!on); };

    // The harbour's cargo, on its pallet.
    box('pallet', [-3.1, .06, 2.9], [1.5, .12, 2.4], wood); models.push(room.meshes[room.meshes.length - 1]); solid([-3.15, .6, 2.9], [1.5, 1.2, 2.4]);
    put('crate', -3.3, .12, 2.25, .95, .1); put('barrel', -3.35, .12, 3.6, 1.05, .4);
    changes['barrel-extra'] = reveal(put('barrel', -2.75, .12, 3.05, 1.05, 1.3));

    // A café table for two, and a market stall.
    solid([-2.9, .5, 8], [1.1, 1, 1.9]);
    put('table', -2.9, 0, 8, .76, 0); put('chair', -2.9, 0, 7.25, .92, 0);
    changes['chair-gone'] = hide(put('chair', -2.9, 0, 8.75, .92, Math.PI));
    solid([3.05, 1, 5.1], [1.4, 2, 2.1]);
    const stall = put('stallBlue', 3.05, 0, 5.1, 2.25, FROM_LEFT), goldStall = put('stallGold', 3.05, 0, 5.1, 2.25, FROM_LEFT), swapStall = reveal(goldStall);
    changes['stall-gold'] = on => { swapStall(on); stall.setEnabled(!on); };
    changes.snowman = reveal(put('snowman', 3.05, .3, 8.5, 1.35, FROM_LEFT));

    inHall.push(...models); hallLamps.forEach(l => { l.includedOnlyMeshes = [...inHall]; });
    return models;
  });
  let current: ChangeId | null = null;
  return {
    root: room.root, casters, receivers: [...staticMeshes, ...passages], ready,
    show(change) {
      if (current) changes[current]?.(false);
      current = change;
      if (current) changes[current]?.(true);
    },
  };
}
