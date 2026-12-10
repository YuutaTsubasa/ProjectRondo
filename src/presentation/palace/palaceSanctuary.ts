import type { Scene } from '@babylonjs/core/scene';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { CreateLathe } from '@babylonjs/core/Meshes/Builders/latheBuilder';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Material } from '@babylonjs/core/Materials/material';
import type { Shadows } from '../babylon/shadows';
import { palaceHazardRise, type PalaceHazard, type PalacePlatform } from '../../domain/palace/palaceLayout';
import { createArch, createBeveledBox, createColumn } from './palaceArchitecture';
import { mergePalaceParts, type SanctuaryMaterials } from './palaceMaterials';
import { applyStoneUV } from './palaceStoneSurface';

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
  flush(name: string, shadows: Shadows, cast: boolean, building = false) {
    const merged = this.list.length ? mergePalaceParts(name, this.list, shadows, cast, building) : [];
    this.list = []; return merged;
  }
}

const DEPTH = 4.5;

/**
 * A moss-grown ruin ledge in local space: left edge at x=0, walking surface at y=0. The grass top
 * itself is the caller's, so collision alignment stays checkable on one mesh.
 */
export function addSanctuaryLedge(parts: Parts, materials: SanctuaryMaterials, width: number, height: number, random: () => number) {
  const cx = width / 2;
  parts.box(cx, -.32, 0, width + .08, .1, DEPTH + .08, materials.moss, .03);
  parts.box(cx, -.32 - .45, 0, width - .1, .9, DEPTH - .2, materials.stone, .06);
  parts.box(cx, -height + .12, 0, width - .2, .24, DEPTH - .3, materials.aged, .05);
  // Moss hangs over the front face; nothing grows on the walking surface or in front of it.
  for (let x = .25 + random() * .4; x < width - .2; x += .45 + random() * .6) {
    const drop = .18 + random() * .55, w = .22 + random() * .45;
    parts.box(x, -.3 - drop / 2, DEPTH / 2 - .06, w, drop, .08, random() < .7 ? materials.moss : materials.grass, .02);
  }
  // Grass tufts and a few flowers along the back edge.
  for (let x = .2 + random() * .3; x < width - .15; x += .3 + random() * .45) {
    const h = .18 + random() * .3;
    const blade = parts.cylinder(x, h / 2, -DEPTH / 2 + .18 + random() * .25, h, 0, .1 + random() * .08, random() < .6 ? materials.grass : materials.leavesLight, 5);
    blade.rotation.z = (random() - .5) * .5;
    if (random() < .18) parts.blob(x + .06, h + .03, blade.position.z, .1, .1, .1, materials.bloom, 6);
  }
  // Roots trail from the underside.
  for (let x = .3 + random() * .5; x < width - .2; x += .7 + random() * 1.1) {
    const length = .8 + random() * 1.8;
    const root = parts.cylinder(x, -height - length / 2 + .1, DEPTH / 2 - .5 - random() * 1.5, length, .015, .07 + random() * .06, materials.bark, 6);
    root.rotation.z = (random() - .5) * .35;
  }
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
        for (let y = under - .6; y > base + 4; y -= 1.4 + random() * 1.2) {
          const ivy = parts.blob(x + (random() - .5) * .5, y, .45, .55 + random() * .3, .5 + random() * .5, .3, materials.moss, 6);
          ivy.rotation.z = random();
        }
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
      const leaf = parts.blob(at(), h.y + .12 + random() * .2, (random() - .5) * 2.2, .3, .1, .22, materials.foliage, 6);
      leaf.rotation.y = random() * Math.PI;
    }
    for (let i = 0, n = Math.round(h.width * 10); i < n; i++) {
      const height = rise * (.4 + random() * .6);
      const thorn = parts.cylinder(at(), h.y + height / 2 - .04, (random() - .5) * 2.2, height, 0, .13 + random() * .1, materials.thorn, 6);
      thorn.rotation.z = (random() - .5) * .6; thorn.rotation.x = (random() - .5) * .5;
    }
    parts.flush('palaceThorns' + index, shadows, true);
  }
}

/** World-space forest behind the lane: far hills, three rows of trees and overgrown ruins. */
export function createSanctuaryForest(scene: Scene, shadows: Shadows, materials: SanctuaryMaterials, width = 192) {
  const parts = new Parts(scene);
  const random = seededRandom(20251210);
  // Rolling hills, palest and farthest first.
  for (const [row, z, height, material] of [[0, -175, 26, materials.hill], [1, -115, 18, materials.roof]] as const) {
    for (let x = -60 - random() * 20; x < width + 60; x += 34 + random() * 30) {
      parts.blob(x, -12 + random() * 4, z - random() * 15, 60 + random() * 40, height * (.7 + random() * .6), 30, material, 16);
    }
    parts.flush('sanctuaryHills' + row, shadows, false, true);
  }
  const broadleaf = (x: number, z: number, height: number, crown: number) => {
    parts.cylinder(x, -12 + (height + 12) / 2, z, height + 12, crown * .2, crown * .42, materials.bark, 10);
    const lobes = [[0, 0, 1, false], [-.7, -.45, .8, true], [.75, -.35, .78, false], [.15, .55, .7, true], [-.4, .3, .6, false], [.45, -.85, .6, true]] as const;
    for (const [dx, dy, s, light] of lobes) {
      parts.blob(x + dx * crown, height + dy * crown, z + (random() - .5) * crown * .5,
        crown * s * 1.25, crown * s, crown * s * 1.1, light ? materials.leavesLight : materials.foliage, 10);
    }
  };
  const conifer = (x: number, z: number, height: number) => {
    parts.cylinder(x, -12 + (height * .3 + 12) / 2, z, height * .3 + 12, .4, .8, materials.bark, 8);
    const spire = CreateLathe('sanctuaryConifer', { shape: [
      new Vector3(0, 0, 0), new Vector3(1.9, .4, 0), new Vector3(1.5, 1.6, 0), new Vector3(1.4, 2, 0),
      new Vector3(1, 3.4, 0), new Vector3(.9, 3.8, 0), new Vector3(.45, 5.2, 0), new Vector3(0, 6.2, 0),
    ], tessellation: 14 }, scene);
    spire.scaling.setAll(height / 6.2 * .85);
    parts.add(spire, x, height * .2, z, materials.roof);
  };
  // Rows from far to near; each flushes in 48 m chunks so off-screen woods are culled.
  for (const [row, z, spacing, size] of [[0, -78, 9, 1.25], [1, -52, 11, 1], [2, -31, 15, .8]] as const) {
    let chunk = 0;
    for (let x = -20 + random() * spacing; x < width + 20; x += spacing * (.6 + random() * .8)) {
      if (Math.floor(x / 48) !== chunk) { parts.flush(`sanctuaryWood${row}_${chunk}`, shadows, false, true); chunk = Math.floor(x / 48); }
      const zz = z + (random() - .5) * 8;
      if (random() < .35) conifer(x, zz, (10 + random() * 8) * size);
      else broadleaf(x, zz, (5 + random() * 6) * size, (3.4 + random() * 2) * size);
    }
    parts.flush(`sanctuaryWood${row}_${chunk}`, shadows, false, true);
  }
  // Overgrown ruins among the nearest trees, rising out of the haze well below the route so they never read as ground.
  for (let x = 6 + random() * 20, i = 0; x < width; x += 38 + random() * 26, i++) {
    const z = -22 - random() * 4, floor = -3.2 - random() * 1.5, bays = 2 + Math.floor(random() * 2), spacing = 3;
    for (let n = 0; n <= bays; n++) {
      const broken = n > 0 && n < bays ? random() < .5 : random() < .3;
      const height = broken ? 2.4 + random() * 2.4 : 6;
      parts.add(createColumn('sanctuaryRuinColumn', { height, radius: .24 }, scene), x + n * spacing, floor, z, materials.light);
      parts.blob(x + n * spacing, floor + height, z, .7, .35, .7, materials.moss, 6);
      if (!broken && n < bays && random() < .7) {
        parts.add(createArch('sanctuaryRuinArch', { width: spacing - .5, rise: 1.2, thickness: .28, depth: .8, segments: 20 }, scene),
          x + (n + .5) * spacing, floor + 5.2, z, materials.stone);
      }
    }
    for (const dx of [-.9, bays * spacing + .9]) {
      parts.blob(x + dx, floor + .55, z + .5, 1.6, 1.2, 1.4, materials.foliage, 8);
      parts.blob(x + dx + .45, floor + .4, z + 1, 1, .8, .9, materials.leavesLight, 8);
    }
    parts.flush('sanctuaryRuin' + i, shadows, true, true);
  }
}

export { Parts as SanctuaryParts };
