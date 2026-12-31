import type { Scene } from '@babylonjs/core/scene';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Material } from '@babylonjs/core/Materials/material';
import type { Shadows } from '../babylon/shadows';
import { createNaturalFoliage, type FoliagePatch } from '../babylon/naturalFoliage';
import { grassMesh } from '../babylon/scatter';
import { applyWind } from '../babylon/wind';
import type { TownModel } from '../city/townModels';
import type { ForestModel } from '../speed/speedScenery';
import { flowers } from '../speed/speedOutdoors';
import { palaceHazardRise, type PalaceHazard, type PalacePlatform } from '../../domain/palace/palaceLayout';
import { createArch, createBeveledBox, createColumn } from './palaceArchitecture';
import { mergePalaceParts, SANCTUARY_MIST_COLOR, type SanctuaryMaterials } from './palaceMaterials';
import { PalaceHeightMist } from './palaceLowMist';
import { applyStoneUV } from './palaceStoneSurface';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';

/** The fairy forest's own trees, houses and mushrooms. */
export type SanctuaryModels = Readonly<Record<ForestModel, TownModel>>;

/** Deterministic scatter, so every visit to a stage grows the same forest. */
export function seededRandom(seed: number) {
  let state = seed >>> 0 || 1;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Collects primitive parts and merges them per material, as the palace builders do. */
class Parts {
  list: Mesh[] = [];
  constructor(readonly scene: Scene) {}
  add(mesh: Mesh, x: number, y: number, z: number, material: Material) {
    mesh.position.set(x, y, z); mesh.material = material; mesh.isPickable = false; this.list.push(mesh); return mesh;
  }
  box(x: number, y: number, z: number, width: number, height: number, depth: number, material: Material, bevel = .04) {
    return this.add(createBeveledBox('sanctuaryBlock', { width, height, depth, bevel }, this.scene), x, y, z, material);
  }
  cylinder(x: number, y: number, z: number, height: number, top: number, bottom: number, material: Material, tessellation = 10) {
    return this.add(CreateCylinder('sanctuaryCylinder', { height, diameterTop: top, diameterBottom: bottom, tessellation }, this.scene), x, y, z, material);
  }
  blob(x: number, y: number, z: number, sx: number, sy: number, sz: number, material: Material, segments = 8) {
    const mesh = this.add(CreateSphere('sanctuaryBlob', { diameter: 1, segments }, this.scene), x, y, z, material);
    mesh.scaling.set(sx, sy, sz); return mesh;
  }
  /** Leaves in round patches, each `[x, y, z, wide, high, sprays]`. */
  leaves(patches: readonly (readonly [number, number, number, number, number, number])[], material: Material, seed: number) {
    const mesh = leafMesh(this.scene, 'sanctuaryLeafage', patches, material, seed);
    return this.add(mesh, 0, 0, 0, material);
  }
  /** A tuft of grass, or now and then flowers. */
  tuft(x: number, y: number, z: number, size: number, turn: number, materials: SanctuaryMaterials, bloom = false) {
    const mesh = bloom ? this.flower.clone('sanctuaryFlower') : grassMesh(this.scene, materials.blade);
    mesh.scaling.setAll(size);
    // Blossoms face up: they are tipped towards the camera rather than turned.
    if (bloom) mesh.rotation.x = .7; else mesh.rotation.y = turn; mesh.setEnabled(true);
    return this.add(mesh, x, y, z, bloom ? this.flower.material! : materials.blade);
  }
  private blossom?: Mesh;
  private get flower() {
    if (!this.blossom) { this.blossom = flowers({ scene: this.scene }, 'sanctuary-flowers', '#fffdf4', '#ffd3ea'); this.blossom.setEnabled(false); }
    return this.blossom;
  }
  flush(name: string, shadows: Shadows, cast: boolean, building = false) {
    const merged = this.list.length ? mergePalaceParts(name, this.list, shadows, cast, building) : [];
    this.list = []; return merged;
  }
}

const DEPTH = 4.5;

function leafMesh(scene: Scene, name: string, patches: readonly (readonly [number, number, number, number, number, number])[], material: Material, seed: number): Mesh {
  const mesh = createNaturalFoliage(scene, name, patches.map(([x, y, z, wide, high, sprays]): FoliagePatch => ({ center: [x, y, z], radius: [wide, high, wide], sprays })), seed);
  mesh.material!.dispose(); mesh.material = material;
  return mesh;
}

/** Turf spilling over a ledge's front edge, its foot uneven. */
function turfFringe(scene: Scene, width: number, random: () => number): Mesh {
  const positions: number[] = [], indices: number[] = [], normals: number[] = [], columns = Math.max(4, Math.ceil(width / .16));
  let drop = .5;
  for (let i = 0; i <= columns; i++) {
    const x = i / columns * width;
    // Long tongues with short ones between, tapering to a point now and then.
    if (i % 3 === 0) drop = .34 + random() * .3 + (random() < .16 ? .5 : 0);
    const foot = i % 3 === 1 ? drop : drop * .74 + .06;
    for (const [y, out] of [[-.01, 0], [-.1, .07], [-.28, .1], [-foot, .05]]) positions.push(x, y, DEPTH / 2 + out);
    if (i) for (let k = 0; k < 3; k++) { const a = (i - 1) * 4 + k, b = i * 4 + k; indices.push(a, b, a + 1, b, b + 1, a + 1); }
  }
  VertexData.ComputeNormals(positions, indices, normals);
  // Outward is towards the camera, whichever way the faces wound.
  const out = normals[4 * 3 + 2] < 0 ? -1 : 1;
  const mesh = new Mesh('sanctuaryFringe', scene);
  Object.assign(new VertexData(), { positions, normals: normals.map(value => value * out), uvs: positions.flatMap((_, i) => i % 3 ? [] : [0, 0]), indices: out < 0 ? indices.reverse() : indices }).applyToMesh(mesh);
  return mesh;
}

/**
 * A moss-grown ruin ledge in local space: left edge at x=0, walking surface at y=0. The grass top
 * itself is the caller's, so collision alignment stays checkable on one mesh.
 */
export function addSanctuaryLedge(parts: Parts, materials: SanctuaryMaterials, width: number, height: number, random: () => number) {
  const cx = width / 2;
  parts.box(cx, -.32, 0, width + .08, .1, DEPTH + .08, materials.moss, .03);
  parts.box(cx, -.32 - .45, 0, width - .1, .9, DEPTH - .2, materials.stone, .06);
  parts.box(cx, -height + .12, 0, width - .2, .24, DEPTH - .3, materials.aged, .05);
  // Turf hangs over the front face; nothing tall grows in front of the knight.
  parts.add(turfFringe(parts.scene, width, random), 0, 0, 0, materials.grass);
  // Grass and flowers behind the line that is run along, thickest at the back edge.
  for (let x = .1 + random() * .15; x < width - .1; x += .13 + random() * .17) {
    const back = random() * random();
    parts.tuft(x, -.01, -DEPTH / 2 + .15 + back * 1.5, (1.5 + random() * 1.1) * (1 - back * .4), random() * 6.3, materials, random() < .12);
  }
  // Roots trail from the underside, some of them hung with ivy.
  const ivy: [number, number, number, number, number, number][] = [];
  for (let x = .4 + random() * .6; x < width - .3; x += 1.5 + random() * 2) {
    const length = .7 + random() * 1.3, z = DEPTH / 2 - .4 - random() * 1.2;
    // Each bends once on its way down.
    const thick = .09 + random() * .05, upper = length * .5, lean = (random() - .5) * .5, bend = -lean * (.4 + random());
    const elbow = { x: x + Math.sin(lean) * upper, y: -height + .1 - Math.cos(lean) * upper };
    parts.cylinder((x + elbow.x) / 2, (-height + .1 + elbow.y) / 2, z, upper * 1.04, thick, thick * .6, materials.bark, 6).rotation.z = lean;
    parts.cylinder(elbow.x + Math.sin(bend) * upper / 2, elbow.y - Math.cos(bend) * upper / 2, z, upper, thick * .6, .02, materials.bark, 6).rotation.z = bend;
    if (random() < .6) ivy.push([x, -height - length * .3, z + .1, .26, length * .45, 7]);
  }
  if (random() < .8) ivy.push([.3 + random() * .5, -.5, DEPTH / 2 + .05, .38, .34, 9]);
  if (random() < .8) ivy.push([width - .3 - random() * .5, -.55, DEPTH / 2 + .05, .38, .36, 9]);
  if (ivy.length) parts.leaves(ivy, materials.leaf, 1 + Math.floor(random() * 1e6));
}

/** Static ledges: grass top, ruin stone, and an old pillar or root trunk sinking into the haze. */
export function createSanctuaryTerraces(scene: Scene, shadows: Shadows, materials: SanctuaryMaterials, platforms: readonly PalacePlatform[]) {
  const parts = new Parts(scene);
  for (const [index, p] of platforms.entries()) {
    const random = seededRandom(1013 + index * 7919);
    const cx = p.x + p.width / 2;
    const top = createBeveledBox('palaceWalkable' + index, { width: p.width, height: .28, depth: DEPTH, bevel: .03 }, scene);
    top.position.set(cx, p.y - .14, 0); top.material = materials.grass; top.isPickable = false;
    top.metadata = { palaceWalkable: index };
    applyStoneUV(top); top.freezeWorldMatrix(); shadows.cast(top); shadows.receive(top);
    const start = parts.list.length;
    addSanctuaryLedge(parts, materials, p.width, p.height, random);
    for (const mesh of parts.list.slice(start)) { mesh.position.x += p.x; mesh.position.y += p.y; }
    const base = -16, under = p.y - p.height;
    if (p.width > 6) {
      // Two ruin pillars, ivy-wrapped, under wide ledges.
      for (const x of [p.x + 1.1, p.x + p.width - 1.1]) {
        const height = under - base;
        parts.add(createColumn('sanctuaryPillar', { height, radius: .42 }, scene), x, base, 0, materials.stone);
        // Ivy down to where the haze begins.
        const ivy: [number, number, number, number, number, number][] = [];
        for (let y = under - .3; y > -4; y -= .8 + random() * .9) ivy.push([x + (random() - .5) * .5, y, .35, .42, .5, 10]);
        if (ivy.length) parts.leaves(ivy, materials.leaf, 77 + index);
      }
    } else {
      // A gnarled root trunk under narrow ledges.
      const height = under - base;
      const trunk = parts.cylinder(cx, base + height / 2, -.2, height, 1.1, 1.9, materials.bark, 12);
      trunk.rotation.z = (random() - .5) * .06;
      for (const side of [-1, 1]) {
        const flare = parts.cylinder(cx + side * .7, under - .6, -.2, 1.4, .5, .12, materials.bark, 8);
        flare.rotation.z = side * .7;
      }
    }
    parts.flush('sanctuaryLedge' + index, shadows, true);
  }
}

/** Bramble beds: tangled stems lying on the ground and hooked thorns up to the hazard's visible height. */
export function createSanctuaryThorns(scene: Scene, shadows: Shadows, materials: SanctuaryMaterials, hazards: readonly PalaceHazard[]) {
  const parts = new Parts(scene);
  for (const [index, h] of hazards.entries()) {
    const random = seededRandom(4421 + index * 104729);
    const rise = palaceHazardRise(h), left = h.x - h.width / 2;
    const at = () => left + h.width * (.05 + .9 * random());
    for (let i = 0, n = Math.round(h.width * 6); i < n; i++) {
      const length = .7 + random() * .8;
      const stem = parts.cylinder(at(), h.y + .06 + random() * .22, (random() - .5) * 2.4, length, .04, .07, materials.bramble, 6);
      stem.rotation.z = Math.PI / 2 + (random() - .5) * 1.1; stem.rotation.y = (random() - .5) * 1.6;
    }
    for (let i = 0, n = Math.round(h.width * 2); i < n; i++) {
      parts.leaves([[at(), h.y + .16, (random() - .5) * 2.2, .2, .1, 3]], materials.leaf, 91 + i);
    }
    for (let i = 0, n = Math.round(h.width * 10); i < n; i++) {
      const height = rise * (.4 + random() * .6);
      const thorn = parts.cylinder(at(), h.y + height / 2 - .04, (random() - .5) * 2.2, height, 0, .13 + random() * .1, materials.thorn, 6);
      thorn.rotation.z = (random() - .5) * .6; thorn.rotation.x = (random() - .5) * .5;
    }
    parts.flush('palaceThorns' + index, shadows, true);
  }
}

type Patches = readonly (readonly [number, number, number, number, number, number])[];
/** Crowns a metre in radius about their middle: a spreading one, a tall one, and a pine's tiers. */
const CROWNS: Readonly<Record<'wide' | 'tall' | 'pine', Patches>> = {
  wide: [[0, .1, 0, .72, .6, 60], [-.72, -.25, .1, .5, .4, 34], [.74, -.2, -.1, .5, .42, 34], [.1, .55, .1, .5, .4, 32], [-.35, .3, -.3, .45, .4, 22], [.4, -.5, .3, .42, .3, 18]],
  tall: [[0, .55, 0, .5, .5, 42], [-.32, .05, .1, .5, .45, 38], [.36, -.15, 0, .5, .45, 38], [0, -.6, .15, .62, .4, 36], [.05, 1.05, 0, .32, .36, 18]],
  pine: [[0, -1, 0, .86, .3, 64], [0, -.55, 0, .7, .3, 52], [0, -.1, 0, .55, .29, 40], [0, .35, 0, .4, .28, 28], [0, .8, 0, .24, .3, 18]],
};

/** World-space forest behind the lane: far hills, three rows of trees, and among the nearest the fairies' houses and overgrown ruins. */
export function createSanctuaryForest(scene: Scene, shadows: Shadows, materials: SanctuaryMaterials, width = 192, models?: SanctuaryModels) {
  const parts = new Parts(scene);
  const random = seededRandom(20251210);
  // Rolling hills, palest and farthest first.
  for (const [row, z, height, material] of [[0, -175, 26, materials.hill], [1, -115, 18, materials.roof]] as const) {
    for (let x = -60 - random() * 20; x < width + 60; x += 34 + random() * 30) {
      parts.blob(x, -12 + random() * 4, z - random() * 15, 60 + random() * 40, height * (.7 + random() * .6), 30, material, 16);
    }
    parts.flush('sanctuaryHills' + row, shadows, false, true);
  }
  // Every tree's leaves are an instance of one of these.
  const crowns = Object.fromEntries(Object.entries(CROWNS).flatMap(([kind, patches], i) => [['near', materials.crown, 1], ['far', materials.farCrown, .45]].map(([row, material, fullness]) => {
    const mesh = leafMesh(scene, `sanctuaryCrown-${kind}-${row}`, patches.map(([x, y, z, wide, high, sprays]) => [x, y, z, wide, high, Math.round(sprays * (fullness as number))] as const), material as Material, 600 + i);
    mesh.isVisible = false;
    return [`${kind}-${row}`, mesh];
  }))) as Record<string, Mesh>;
  applyWind(materials.crown, 1, .12);
  let grown = 0;
  const tree = (kind: keyof typeof CROWNS, x: number, z: number, height: number, crown: number, far: boolean) => {
    const pine = kind === 'pine', tall = height + 12, lean = (random() - .5) * .05;
    const trunk = parts.cylinder(x, -12 + tall / 2, z, tall, crown * .1, crown * (pine ? .28 : .4), materials.bark, 9);
    trunk.rotation.z = lean;
    // Boughs reaching up into the leaves.
    if (!pine && !far) for (const side of [-1, 1]) {
      const bough = parts.cylinder(x + side * crown * .34, height - crown * .42, z, crown * .95, crown * .05, crown * .13, materials.bark, 6);
      bough.rotation.z = -side * .85;
    }
    const leaves = crowns[`${kind}-${far ? 'far' : 'near'}`]!.createInstance(`sanctuaryLeaves-${grown++}`);
    leaves.position.set(x - lean * tall / 2, height + crown * (pine ? 0 : .1), z); leaves.rotation.y = random() * 6.3;
    leaves.scaling.set(crown, crown * (pine ? 1.5 : .95 + random() * .2), crown); leaves.isPickable = false; leaves.freezeWorldMatrix();
  };
  // Rows from far to near; the trunks flush in 48 m chunks so off-screen woods are culled.
  for (const [row, z, spacing, size] of [[0, -78, 8, 1.3], [1, -52, 9, 1.05], [2, -31, 13, .85]] as const) {
    // Wide screens see far past both ends of the lane, the more so in the farther rows.
    const past = 14 - z * .6;
    let chunk = 0;
    for (let x = -past + random() * spacing; x < width + past; x += spacing * (.6 + random() * .8)) {
      if (Math.floor(x / 48) !== chunk) { parts.flush(`sanctuaryWood${row}_${chunk}`, shadows, false, true); chunk = Math.floor(x / 48); }
      const zz = z + (random() - .5) * 8, pick = random();
      if (pick < .26) tree('pine', x, zz, (6 + random() * 5) * size, (3.4 + random() * 1.2) * size, row === 0);
      else tree(pick < .7 ? 'wide' : 'tall', x, zz, (6 + random() * 6) * size, (4 + random() * 2) * size, row === 0);
    }
    parts.flush(`sanctuaryWood${row}_${chunk}`, shadows, false, true);
  }
  // The models fade into the haze at their feet as everything else here does.
  if (models) for (const model of Object.values(models)) if (model.mesh.material instanceof PBRMaterial) new PalaceHeightMist(model.mesh.material, SANCTUARY_MIST_COLOR);
  /** A mossy hummock in the haze for something to stand on; its top is at `y`. */
  const hummock = (x: number, y: number, z: number, wide: number) => {
    // Down through the haze, so that it is a rise in the forest's floor and not an island.
    parts.blob(x, y - 6, z, wide, 12.4, wide * .7, materials.moss, 16);
    if (wide > 6) parts.leaves([[x - wide * .36, y - .1, z + wide * .16, .8, .55, 14], [x + wide * .38, y - .2, z + wide * .12, 1, .6, 16]], materials.leaf, 40 + Math.floor(x));
  };
  const mushrooms = (x: number, y: number, z: number, tall: number) => {
    hummock(x, y + .1, z, 4);
    models!['glow-mushrooms'].place(x, y, z, tall, random() * 6);
  };
  // Standing among the nearest trees, out of the haze well below the route so they never read as ground.
  for (let x = 6 + random() * 12, i = 0; x < width + 10; x += 17 + random() * 9, i++) {
    const z = -20 - random() * 5, floor = -2.9 - random() * 1.2;
    if (models && i % 3 === 0) {
      hummock(x, floor, z, 9);
      models['mushroom-house'].place(x, floor - .1, z, 6.4 + random() * 1.4, (random() - .5) * .8);
      mushrooms(x + 4.6, floor - .5, z + 1.6, 2.6 + random());
    } else if (models && i % 3 === 1) {
      hummock(x, floor - .4, z - 2, 9);
      models['great-tree'].place(x, floor - .9, z - 2, 14 + random() * 3, (random() - .5) * 1.6);
      mushrooms(x - 4.2, floor - 1, z + 1, 2.4 + random());
    } else ruin(x - 4, floor - .4, z);
    parts.flush('sanctuaryRuin' + i, shadows, true, true);
  }
  function ruin(x: number, floor: number, z: number): void {
    const bays = 2 + Math.floor(random() * 2), spacing = 3, green: [number, number, number, number, number, number][] = [];
    // High enough that the outermost columns stand in it too.
    hummock(x + bays * spacing / 2, floor + 1, z, bays * spacing + 7);
    for (let n = 0; n <= bays; n++) {
      const broken = n > 0 && n < bays ? random() < .5 : random() < .3;
      const height = broken ? 2.4 + random() * 2.4 : 6;
      parts.add(createColumn('sanctuaryRuinColumn', { height, radius: .24 }, scene), x + n * spacing, floor, z, materials.light);
      green.push([x + n * spacing, floor + height, z, .5, .3, 9], [x + n * spacing, floor + height * .55, z + .2, .34, .9, 8]);
      if (!broken && n < bays && random() < .7) {
        parts.add(createArch('sanctuaryRuinArch', { width: spacing - .5, rise: 1.2, thickness: .28, depth: .8, segments: 20 }, scene),
          x + (n + .5) * spacing, floor + 5.2, z, materials.stone);
        green.push([x + (n + .5) * spacing, floor + 6.5, z + .1, .9, .35, 14]);
      }
    }
    for (const dx of [-.9, bays * spacing + .9]) green.push([x + dx, floor + .5, z + .5, .95, .65, 18], [x + dx + .7, floor + .3, z + 1, .7, .5, 12]);
    parts.leaves(green, materials.leaf, 900 + Math.floor(x));
  }
}

export { Parts as SanctuaryParts };
