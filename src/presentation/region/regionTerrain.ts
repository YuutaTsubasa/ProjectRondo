import type { Scene } from '@babylonjs/core/scene';
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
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
  const sea = createTownSea(scene, createShoreMap()); sea.name = 'region-sea'; sea.scaling.set(2.9, 1, 3); sea.position.x = -910;
  createRegionalBackdrop(scene);
  return { ground, sea };
}

function createRegionalBackdrop(scene: Scene): void {
  for (let layer = 0; layer < 2; layer++) {
    const positions: number[] = [], indices: number[] = [], normals: number[] = [], colors: number[] = [];
    const crest = Color3.FromHexString(layer ? '#94b9c4' : '#739c9c'), haze = Color3.FromHexString(layer ? '#b3d1d8' : '#a2c4c8');
    // West and south, squared off and stretched north to pass behind the city; the east stays an open sea horizon.
    const segments = 130, radius = 255 + layer * 65;
    for (let i = 0; i <= segments; i++) {
      const a = Math.PI * .39 + i / segments * Math.PI * 1.13, north = Math.max(0, Math.sin(a));
      const round = north > 0 ? .6 : 1, across = -Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** round;
      // Both ends run down into the sea as headlands.
      const end = Math.min(1, Math.min(i, segments - i) / (20 + layer * 6)), headland = end * end * (3 - 2 * end);
      const peak = -8 + headland * (39 + 25 * north + layer * 18 + 13 * Math.sin(a * 6 + layer) + 7 * Math.sin(a * 13));
      for (let row = 0; row < 3; row++) {
        const t = row / 2, r = radius + t * 35;
        const color = Color3.Lerp(haze, crest, t); colors.push(color.r, color.g, color.b, 1);
        positions.push(35 + across * r, -8 + (peak + 8) * t, -150 + (north > 0 ? 2.5 * north ** round : Math.sin(a)) * r);
      }
    }
    for (let i = 0; i < segments; i++) for (let row = 0; row < 2; row++) {
      const a = i * 3 + row, b = a + 3; indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
    VertexData.ComputeNormals(positions, indices, normals);
    for (let i = 1; i < normals.length; i += 3) normals[i] = Math.abs(normals[i]);
    const mesh = new Mesh('region-distant-ridge-' + layer, scene), data = new VertexData();
    data.positions = positions; data.indices = indices; data.normals = normals; data.colors = colors; data.applyToMesh(mesh);
    const mat = new StandardMaterial('region-ridge-material-' + layer, scene);
    // Flat silhouettes with their own haze: at this distance the fog would turn them white.
    mat.disableLighting = true; mat.emissiveColor = Color3.White(); mat.fogEnabled = false; mat.backFaceCulling = false;
    mesh.material = mat; mesh.isPickable = false; mesh.freezeWorldMatrix();
  }
}

