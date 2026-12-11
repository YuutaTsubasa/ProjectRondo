import type { Scene } from '@babylonjs/core/scene';
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { PhysicsAggregate } from '@babylonjs/core/Physics/v2/physicsAggregate';
import { PhysicsShapeType } from '@babylonjs/core/Physics/v2/IPhysicsEnginePlugin';
import { MEADOW_BOUNDS, meadowHeight } from '../../domain/region/meadow';
import { regionPathDistance } from '../../domain/region/regionLayout';
import { createShoreMap } from '../../domain/region/shoreMap';
import { createTownSea } from '../town/townSea';

/** ~55k triangles at 1.5m spacing: physical relief without a huge region-wide physics mesh. */
export function createRegionTerrain(scene: Scene) {
  const width = MEADOW_BOUNDS.maxX - MEADOW_BOUNDS.minX, depth = MEADOW_BOUNDS.maxZ - MEADOW_BOUNDS.minZ;
  const ground = CreateGround('region-ground', { width, height: depth, subdivisionsX: 190, subdivisionsY: 150 }, scene);
  const positions = ground.getVerticesData(VertexBuffer.PositionKind)!;
  const colors: number[] = [];
  // Picture-book greens: cool in the hollows, warm and yellow on the rises, with soft-edged patches.
  const hollow = new Color3(.32, .6, .34), grass = new Color3(.42, .69, .28), fresh = new Color3(.62, .8, .3), crest = new Color3(.78, .86, .4);
  const earth = new Color3(.86, .72, .48), sand = new Color3(1, .91, .7);
  const band = (t: number, edge: number) => Math.max(0, Math.min(1, (t - edge) / .12 + .5));
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i] += (MEADOW_BOUNDS.minX + MEADOW_BOUNDS.maxX) / 2;
    const z = positions[i + 2] += (MEADOW_BOUNDS.minZ + MEADOW_BOUNDS.maxZ) / 2;
    const y = positions[i + 1] = meadowHeight(x, z);
    const east = -x, patch = (Math.sin(east * .09 + Math.sin(z * .034) * 2) * Math.cos(z * .067) + 1) / 2;
    const rise = Math.max(0, Math.min(1, (y + 1) / 13));
    let color = Color3.Lerp(hollow, grass, band(rise + patch * .3, .2));
    color = Color3.Lerp(color, fresh, band(patch, .62) * .8);
    color = Color3.Lerp(color, crest, band(rise, .7) * .7);
    color = Color3.Lerp(color, sand, Math.max(0, Math.min(1, (east - 57) / 24)));
    const distance = regionPathDistance(x, z);
    color = Color3.Lerp(color, earth, Math.max(0, Math.min(1, (3.1 - distance) / .7)));
    colors.push(color.r, color.g, color.b, 1);
  }
  ground.setVerticesData(VertexBuffer.PositionKind, positions, false);
  const normals: number[] = [];
  VertexData.ComputeNormals(positions, ground.getIndices()!, normals);
  if (normals.filter((_, i) => i % 3 === 1).reduce((sum, n) => sum + n, 0) < 0) for (let i = 0; i < normals.length; i++) normals[i] *= -1;
  ground.setVerticesData(VertexBuffer.NormalKind, normals, false);
  ground.setVerticesData(VertexBuffer.ColorKind, colors, false);
  ground.useVertexColors = true;
  ground.refreshBoundingInfo();
  const material = new StandardMaterial('region-meadow', scene);
  material.diffuseColor = new Color3(.70, .70, .70);
  material.specularColor = Color3.Black();
  const detail = new Texture('/textures/meadow-detail.png', scene);
  detail.gammaSpace = false; detail.uScale = width / 8; detail.vScale = depth / 8;
  material.detailMap.texture = detail; material.detailMap.isEnabled = true;
  material.detailMap.diffuseBlendLevel = 1.1; material.detailMap.bumpLevel = 0;
  ground.material = material; ground.isPickable = false;
  new PhysicsAggregate(ground, PhysicsShapeType.MESH, { mass: 0, friction: .8 }, scene);
  // The sea continues beneath the raised coastline. From 76 to 85 m east the terrain descends through it,
  // producing a shoreline around the cove while the city's harbour shares the same sea level.
  // It reaches past the continent's coast on every side by more than the draw distance: the land is an island.
  const sea = createTownSea(scene, createShoreMap()); sea.name = 'region-sea'; sea.scaling.set(4, 1, 3); sea.position.x = -600;
  return { ground, sea };
}
