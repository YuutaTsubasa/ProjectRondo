import type { Scene } from '@babylonjs/core/scene';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import type { Material } from '@babylonjs/core/Materials/material';
import type { Shadows } from '../babylon/shadows';
import { palaceMovingPlatformAt, type PalaceMovingPlatform } from '../../domain/palace/palaceLayout';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { createBeveledBox } from './palaceArchitecture';
import { applyStoneUV } from './palaceStoneSurface';
import type { PalaceMaterials, SanctuaryMaterials } from './palaceMaterials';
import { addSanctuaryLedge, seededRandom, SanctuaryParts } from './palaceSanctuary';

const DEPTH = 4.5;

/**
 * One node per moving platform, placed from the run clock every frame exactly as the simulation
 * places its collision box. Sanctuary platforms are floating ledges hung on vines; palace ones
 * would be plain marble slabs.
 */
export function createPalaceMovingPlatforms(scene: Scene, shadows: Shadows, materials: PalaceMaterials | SanctuaryMaterials,
  platforms: readonly PalaceMovingPlatform[]) {
  const sanctuary = 'grass' in materials ? materials : null;
  const nodes = platforms.map((m, index) => {
    const node = new TransformNode('palaceMovingPlatform' + index, scene);
    node.metadata = { palaceMoving: m.id };
    const top = createBeveledBox('palaceMovingWalkable' + index, { width: m.width, height: .28, depth: DEPTH, bevel: .03 }, scene);
    top.position.set(m.width / 2, -.14, 0); top.material = sanctuary?.grass ?? materials.light; top.isPickable = false;
    applyStoneUV(top); top.parent = node; shadows.cast(top); shadows.receive(top);
    const parts = new SanctuaryParts(scene);
    if (sanctuary) {
      const random = seededRandom(7717 + index * 3571);
      addSanctuaryLedge(parts, sanctuary, m.width, m.height, random);
      // Lifts hang from the canopy on vines; ferries carry a leafy crown at their back corners.
      if (m.travel.y !== 0) {
        for (const x of [.35, m.width - .35]) parts.cylinder(x, 7, -DEPTH / 2 + .3, 14, .07, .09, sanctuary.bark, 6);
      } else {
        parts.leaves([.4, m.width - .4].map(x => [x, .25, -DEPTH / 2 + .4, .5, .38, 14] as const), sanctuary.leaf, 300 + index);
      }
    } else {
      parts.box(m.width / 2, -.28 - m.height / 2 + .14, 0, m.width - .1, m.height - .28, DEPTH - .2, materials.stone, .06);
      parts.box(m.width / 2, -.36, DEPTH / 2 - .07, m.width - .3, .055, .07, materials.gold, .008);
    }
    for (const mesh of merge(parts.list)) { mesh.parent = node; shadows.cast(mesh); shadows.receive(mesh); }
    return node;
  });
  const update = (elapsed: number) => {
    platforms.forEach((m, i) => {
      const at = palaceMovingPlatformAt(m, elapsed);
      nodes[i]!.position.set(at.x, at.y, 0);
    });
  };
  update(0);
  return { update };
}

/** Merge per material without freezing: these move every frame. */
function merge(parts: Mesh[]): Mesh[] {
  const groups = new Map<Material, Mesh[]>();
  for (const mesh of parts) {
    mesh.removeVerticesData(VertexBuffer.UVKind);
    const list = groups.get(mesh.material!) ?? [];
    list.push(mesh); groups.set(mesh.material!, list);
  }
  return [...groups].map(([material, meshes]) => {
    const mesh = Mesh.MergeMeshes(meshes, true, true, undefined, false, false)!;
    mesh.name = 'palaceMovingPart:' + material.name; mesh.material = material; mesh.isPickable = false;
    // Stone maps need UVs; project them in the platform's own space, so the texture rides along.
    if (material instanceof PBRMaterial && (material.bumpTexture || material.albedoTexture)) applyStoneUV(mesh);
    return mesh;
  });
}
