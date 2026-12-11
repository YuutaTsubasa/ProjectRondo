import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { applyStoneUV } from '../palace/palaceStoneSurface';

/** The road's slabs are laid along the route, so its meshes keep their own UVs. */
export const ROAD = 'masonry-paving';
/** Other surfaces laid along the route, such as a path's earth or a boardwalk's planks, say so in their metadata. */
const alongRoute = (material: PBRMaterial) => material.name === ROAD || material.metadata?.alongRoute === true;

/** Merges parts into one mesh per material. */
export function merge(name: string, parts: readonly Mesh[]): Mesh[] {
  const groups = new Map<PBRMaterial, Mesh[]>();
  for (const part of parts) {
    const material = part.material as PBRMaterial;
    if (!alongRoute(material)) part.removeVerticesData(VertexBuffer.UVKind);
    groups.set(material, [...groups.get(material) ?? [], part]);
  }
  return [...groups].map(([material, meshes]) => {
    const mesh = Mesh.MergeMeshes(meshes, true, true)!;
    mesh.name = `${name}:${material.name}`; mesh.material = material; mesh.isPickable = false;
    if (material.bumpTexture && !alongRoute(material)) applyStoneUV(mesh);
    return mesh;
  });
}
