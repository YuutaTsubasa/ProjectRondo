import type { Scene } from '@babylonjs/core/scene';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { grassMaterial } from '../babylon/scatter';
import { barkMaterial, drawn, tiled } from '../speed/speedSurfaces';
import { createStoneTextures, applyStoneUV } from './palaceStoneSurface';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { PalaceHeightMist } from './palaceLowMist';
import type { Shadows } from '../babylon/shadows';

/** Linear colour the height mist fades building bases into, per theme. */
export const PALACE_MIST_COLOR = '.49,.65,.76';
export const SANCTUARY_MIST_COLOR = '.4,.52,.37';

function materialMaker(scene: Scene, mist = PALACE_MIST_COLOR) {
  const stoneTextures = createStoneTextures(scene);
  return (name: string, color: string, roughness: number, metallic = 0) => {
    const material = new PBRMaterial(name, scene);
    material.albedoColor = Color3.FromHexString(color).toLinearSpace();
    material.roughness = roughness; material.metallic = metallic;
    // Broad studio IBL suits steel, but chalky stone needs stronger sun/shade separation.
    material.environmentIntensity = metallic > .5 ? 1 : .28;
    if (name.includes('Stone') || name === 'palaceLimestone') {
      material.albedoTexture = stoneTextures.albedo;
      material.bumpTexture = stoneTextures.normal;
      material.environmentIntensity = .025;
      material.metallicTexture = stoneTextures.roughness;
      material.useRoughnessFromMetallicTextureAlpha = false;
      material.useRoughnessFromMetallicTextureGreen = true;
      material.useMetallnessFromMetallicTextureBlue = true;
    }
    new PalaceHeightMist(material, mist);
    return material;
  };
}

export function createPalaceMaterials(scene: Scene) {
  const make = materialMaker(scene);
  return {
    stone: make('palaceLimestone', '#d9d2c2', .83),
    light: make('palaceCutStone', '#ebe5d7', .72),
    aged: make('palaceWeatheredStone', '#b5ad99', .91),
    roof: make('palaceSlate', '#526879', .66, .08),
    gold: make('palaceAntiqueBrass', '#ad9560', .43, .65),
    recess: make('palaceWindowRecess', '#273c4b', .88),
    banner: make('palaceBanner', '#345778', .94),
    foliage: make('palaceGarden', '#425c48', .92),
  };
}
export type PalaceMaterials = ReturnType<typeof createPalaceMaterials>;

/**
 * Emerald Sanctuary: the same roles in moss-grown ruin stone, plus the forest's own surfaces.
 * Names containing "Stone" take the shared masonry maps, as in the palace.
 */
export function createSanctuaryMaterials(scene: Scene) {
  const make = materialMaker(scene, SANCTUARY_MIST_COLOR);
  const broad = tiled(5, 311), tufty = tiled(48, 312), fine = tiled(96, 313);
  const turf = drawn({ scene }, 'sanctuaryTurf', 256, (u, v) => {
    const tone = .74 + broad(u * 5, v * 5) * .2 + tufty(u * 48, v * 48) * .2 + (fine(u * 96, v * 96) - .5) * .2;
    return [205 * tone, 222 * tone, 168 * tone];
  });
  /** Gives a surface a drawn texture, `size` metres to a repeat; `applyStoneUV` makes one of 1.5 m. */
  const drape = (material: PBRMaterial, from: PBRMaterial, size: number) => {
    const texture = from.albedoTexture as Texture;
    texture.uScale = texture.vScale = 1.5 / size; material.albedoTexture = texture;
    return material;
  };
  const ridged = barkMaterial({ scene });
  /** Leaves with colour of their own in each vertex. */
  const leafy = (name: string, tint: readonly [number, number, number], glow: readonly [number, number, number]) => {
    const material = new StandardMaterial(name, scene);
    material.diffuseColor.set(...tint); material.emissiveColor.set(...glow); material.specularColor = Color3.Black();
    material.backFaceCulling = false; material.twoSidedLighting = false;
    return material;
  };
  const blade = grassMaterial(scene);
  blade.name = 'sanctuaryBlades'; blade.diffuseColor.set(1, 1.2, .8); blade.emissiveColor.set(.1, .15, .05);
  const made = {
    stone: make('sanctuaryMossStone', '#8c9a7e', .88),
    light: make('sanctuaryCutStone', '#a9b394', .8),
    aged: make('sanctuaryRootStone', '#6c7a5c', .93),
    roof: make('sanctuaryCanopyShade', '#2f4d33', .9),
    gold: make('sanctuaryAntiqueBrass', '#b39a5c', .43, .65),
    recess: make('sanctuaryHollow', '#22301f', .95),
    banner: make('sanctuaryPennant', '#3f6b3a', .94),
    foliage: make('sanctuaryLeaves', '#3e7134', .9),
    grass: drape(make('sanctuaryGrass', '#86bd58', .95), turf, 4),
    moss: drape(make('sanctuaryMoss', '#6f9f4c', .97), turf, 4),
    bark: drape(make('sanctuaryBark', '#f0e2cc', .95), ridged, 5),
    hill: make('sanctuaryHill', '#4f7d45', .97),
    bramble: make('sanctuaryBramble', '#4a5228', .9),
    thorn: make('sanctuaryThorn', '#7d3a22', .55),
    /** Leaves near the road, on the trees behind it, and in the haze beyond those. */
    leaf: leafy('sanctuaryLeaf', [1.5, 2, 1], [.2, .34, .08]),
    crown: leafy('sanctuaryCrown', [1.75, 2.15, 1.05], [.3, .46, .13]),
    farCrown: leafy('sanctuaryFarCrown', [1.35, 1.75, 1.05], [.27, .4, .2]),
    blade,
  };
  turf.dispose(); ridged.dispose();
  return made;
}
export type SanctuaryMaterials = ReturnType<typeof createSanctuaryMaterials>;

/** Keep spatial batches small enough to cull whole buildings and reuse one draw per material. */
export function mergePalaceParts(name: string, parts: Mesh[], shadows: Shadows, cast: boolean, building = false) {
  const groups = new Map(parts.map(mesh => [mesh.material!, [] as Mesh[]]));
  for (const mesh of parts) {
    // Normalize vertex attributes before merging; world UVs are rebuilt on each finished batch.
    mesh.removeVerticesData(VertexBuffer.UVKind);
    groups.get(mesh.material!)!.push(mesh);
  }
  const merged: Mesh[] = [];
  for (const [material, meshes] of groups) {
    const mesh = Mesh.MergeMeshes(meshes, true, true, undefined, false, false)!;
    mesh.name = `${name}:${material.name}`;
    mesh.material = material; mesh.isPickable = false;
    if (material instanceof PBRMaterial && (material.bumpTexture || material.albedoTexture)) applyStoneUV(mesh);
    mesh.metadata = { palaceBuilding: building };
    mesh.freezeWorldMatrix();
    if (cast) shadows.cast(mesh);
    shadows.receive(mesh); merged.push(mesh);
  }
  return merged;
}
