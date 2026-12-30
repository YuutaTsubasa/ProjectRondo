import type { Scene } from '@babylonjs/core/scene';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { PhysicsAggregate } from '@babylonjs/core/Physics/v2/physicsAggregate';
import { PhysicsShapeType } from '@babylonjs/core/Physics/v2/IPhysicsEnginePlugin';
import { MEADOW_BOUNDS } from '../../domain/region/meadow';
import { createGroundTile } from './groundMesh';
import { MEADOW_SHADE } from './groundPaint';
import { createShoreMap } from '../../domain/region/shoreMap';
import { createTownSea } from '../town/townSea';

/** ~57k triangles at 1.5m spacing: physical relief without a huge region-wide physics mesh. */
export function createRegionTerrain(scene: Scene) {
  const material = new StandardMaterial('region-meadow', scene);
  material.diffuseColor = new Color3(.70, .70, .70);
  material.specularColor = Color3.Black(); material.emissiveColor = MEADOW_SHADE;
  const detail = new Texture('/textures/meadow-detail.png', scene);
  detail.gammaSpace = false;
  material.detailMap.texture = detail; material.detailMap.isEnabled = true;
  material.detailMap.diffuseBlendLevel = 1.1; material.detailMap.bumpLevel = 0;
  const ground = createGroundTile(scene, 'region-ground', MEADOW_BOUNDS, 1.5, material);
  new PhysicsAggregate(ground, PhysicsShapeType.MESH, { mass: 0, friction: .8 }, scene);
  // The sea continues beneath the raised coastline. From 76 to 85 m east the terrain descends through it,
  // producing a shoreline around the cove while the city's harbour shares the same sea level.
  // It reaches past the continent's coast on every side by more than the draw distance: the land is an island.
  const sea = createTownSea(scene, createShoreMap()); sea.name = 'region-sea'; sea.scaling.set(4, 1, 3); sea.position.x = -600;
  return { ground, sea };
}
