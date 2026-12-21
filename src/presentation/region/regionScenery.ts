import type { Scene } from '@babylonjs/core/scene';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder';
import type { Material } from '@babylonjs/core/Materials/material';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { PhysicsAggregate } from '@babylonjs/core/Physics/v2/physicsAggregate';
import { PhysicsShapeType } from '@babylonjs/core/Physics/v2/IPhysicsEnginePlugin';
import { REGION_INTERACTION_PLACES, REGION_PLACES, regionHeight } from '../../domain/region/regionLayout';
import type { TownBounds } from '../town/townAssets';
import { createNaturalFoliage } from '../babylon/naturalFoliage';
import { grassMesh, grassMaterial } from '../babylon/scatter';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { createStoneTextures, applyStoneUV } from '../palace/palaceStoneSurface';
import { applyWind } from '../babylon/wind';
import { rng } from '../../domain/math/rng';
import { createMeadowDressing } from './meadowDressing';
import { FIELD, FIELD_DEPTH, FIELD_WIDTH, plantTiles, thinning, type Sprout } from './fieldTiles';
import { groundColor, roadDistance } from './groundPaint';
import { landHeight } from '../../domain/continent/continent';
import { SIGNPOSTS } from '../../domain/continent/signposts';
import { onBeachCourt } from '../../domain/volleyball/beachCourt';

export function createRegionScenery(scene: Scene) {
  const casters: AbstractMesh[] = [], receivers: AbstractMesh[] = [], cameraSolids: TownBounds[] = [];
  const material = (name: string, hex: string) => {
    const m = new StandardMaterial('region-' + name, scene); m.diffuseColor = Color3.FromHexString(hex);
    m.specularColor = Color3.Black(); return m;
  };
  const stone = material('weathered-stone', '#777e6d'), ivory = material('pale-stone', '#b7b5a1'), wood = material('timber', '#67563f');
  const surface = createStoneTextures(scene);
  for(const mat of [stone,ivory]){mat.diffuseTexture=surface.albedo;mat.bumpTexture=surface.normal;mat.diffuseColor.scaleInPlace(.7);}
  // The stone ring and the watch post are pale stone: their shaded faces must not go black against the grass.
  ivory.diffuseColor.set(1.05,1.02,.94);ivory.emissiveColor.set(.3,.31,.34);stone.emissiveColor.set(.12,.13,.14);
  const metal = material('signal-bronze', '#857050'), light = material('signal-light', '#91d6d7');
  light.emissiveColor = new Color3(.19, .53, .55);
  const register = (mesh: Mesh, mat: Material, solid = false) => {
    mesh.material = mat; if(mat===stone||mat===ivory)applyStoneUV(mesh); mesh.isPickable = false; casters.push(mesh); receivers.push(mesh);
    if (solid) {
      new PhysicsAggregate(mesh, PhysicsShapeType.BOX, { mass: 0, friction: .8 }, scene);
      mesh.computeWorldMatrix(true); const bounds = mesh.getBoundingInfo().boundingBox;
      cameraSolids.push({ min: bounds.minimumWorld.clone(), max: bounds.maximumWorld.clone() });
    }
    return mesh;
  };
  const box = (name: string, x: number, y: number, z: number, width: number, height: number, depth: number, mat: Material = stone, solid = true) => {
    const mesh = CreateBox('region-' + name, { width, height, depth }, scene); mesh.position.set(x, y, z);
    return register(mesh, mat, solid);
  };
  const post = (name: string, x: number, z: number, height: number, diameter: number, mat = stone) => {
    const mesh = CreateCylinder('region-' + name, { height, diameter, tessellation: 12 }, scene);
    mesh.position.set(x, regionHeight(x, z) + height / 2, z);
    return register(mesh, mat, true);
  };

  // Beacons and interactions use one anchor, beside the center of the road.
  for (const place of REGION_INTERACTION_PLACES.filter(place=>place.kind!=='expedition')) {
    const { x, z } = place;
    const y = regionHeight(x, z);
    post('beacon-base-' + place.id, x, z, 1.65, .38, metal);
    const lamp = CreateSphere('region-place-' + place.id, { diameter: .48, segments: 12 }, scene);
    lamp.position.set(x, y + 1.92, z); register(lamp, light);
    const halo = CreateTorus('region-beacon-ring-' + place.id, { diameter: .85, thickness: .055, tessellation: 24 }, scene);
    halo.position.set(x, y + 1.75, z); register(halo, metal);
  }
  // The white stone ring: a modest ring of columns, not a wall across the main road.
  for (const [x, z, height] of [[6, -121, 3.4], [-6, -121, 4.8], [6, -113, 2.3], [-6, -113, 3.4]]) post('relay-column', x, z, height, .8, ivory);
  box('relay-lintel', -6, regionHeight(-6, -117) + 4.8, -117, 1.2, .65, 9, ivory);
  // Ridge cairns frame the view without closing the arriving trail.
  for (const [x, z] of [[109, -90], [110, -80]]) {
    box('ridge-cairn-base', x, regionHeight(x, z) + .6, z, 2.3, 1.2, 2, stone);
    box('ridge-cairn-top', x, regionHeight(x, z) + 1.65, z, 1.35, .9, 1.2, ivory);
  }
  // Open-sided watch shelter: clear interior, physical piers and overhead beam.
  const watchY = regionHeight(50, -250);
  for (const x of [55, 45]) for (const z of [-255, -245]) post('watch-pillar', x, z, 5, .75, ivory);
  box('watch-canopy', 50, watchY + 5.35, -250, 12, .65, 12, wood);
  for (const x of [55, 45]) box('watch-rafter', x, watchY + 4.85, -250, .4, .4, 12, wood);
  // Cove fishing shelter and shoreline boulders sit north of the arrival clearing.
  for (const x of [-59, -69]) post('cove-mooring', x, -188, 1.8, .4, wood);
  box('cove-bench', -63, regionHeight(-63, -188) + .5, -188, 4, .25, .8, wood);
  createVegetation(scene, casters, receivers, cameraSolids, wood);
  const current = material('aqueduct-current', '#65cedc'); current.emissiveColor = new Color3(.06, .35, .39);
  // Decorative outflow down the quay wall beside the aqueduct host; the wall leans 17 degrees off north.
  const water = box('aqueduct-water', -51.7, -1.1, 5, .32, 5, 2.2, current, false);
  water.rotation.y = Math.atan2(10, 32);
  let time = 0;
  scene.onBeforeRenderObservable.add(() => {
    time += Math.min(.05, scene.getEngine().getDeltaTime() / 1000);
    water.scaling.z = .94 + Math.sin(time * 3) * .06;
  });
  return { casters, receivers, cameraSolids };
}

function createVegetation(scene: Scene, casters: AbstractMesh[], receivers: AbstractMesh[], cameraSolids: TownBounds[], wood: StandardMaterial): void {
  const random = rng(81723);
  const clear = (x: number, z: number, road = 4) => z < FIELD.maxZ && x > -70 && x < FIELD.maxX && z > FIELD.minZ && !onBeachCourt(x, z, 4)
    && roadDistance(x, z) > road && SIGNPOSTS.every(p => Math.hypot(x - p.x, z - p.z) > Math.min(road, 4)) && REGION_PLACES.every(p => Math.hypot(x - p.x, z - p.z) > 11);
  const canopy = createNaturalFoliage(scene, 'region-tree-template', [
    { center: [0, 4.5, 0], radius: [2.1, 2.2, 2], sprays: 180 },
    { center: [1.2, 3.9, .5], radius: [1.4, 1.45, 1.4], sprays: 110 },
    { center: [-1.1, 4, -.5], radius: [1.4, 1.7, 1.4], sprays: 110 },
  ], 923);
  // Bright, sunlit crowns, as in a picture book.
  (canopy.material as StandardMaterial).diffuseColor.set(1.6, 1.75, 1.1);
  (canopy.material as StandardMaterial).emissiveColor.set(.5, .72, .2);
  applyWind(canopy.material!, 7, .13); canopy.setEnabled(false);
  const trunk = CreateCylinder('region-trunk-template', { diameterBottom: .65, diameterTop: .17, height: 4.8, tessellation: 9 }, scene);
  const barkMaterial = new StandardMaterial('region-bark', scene); barkMaterial.diffuseColor = Color3.FromHexString('#a07a52'); barkMaterial.emissiveColor.set(.12, .08, .05); barkMaterial.specularColor = Color3.Black();
  trunk.material = barkMaterial; trunk.setEnabled(false); void wood;
  // Trees stand together in groves, with a few alone, rather than evenly sprinkled.
  const groves: [number, number][] = [];
  for (let attempt = 0; attempt < 260 && groves.length < 11; attempt++) {
    const x = 188 - random() * 246, z = -80 - random() * 194;
    if (clear(x, z, 10) && groves.every(([gx, gz]) => Math.hypot(x - gx, z - gz) > 34)) groves.push([x, z]);
  }
  const spots: [number, number][] = [];
  for (const [gx, gz] of groves) for (let k = 0; k < 6; k++) { const a = random() * Math.PI * 2, d = Math.sqrt(random()) * 9; spots.push([gx + Math.cos(a) * d, gz + Math.sin(a) * d]); }
  for (let k = 0; k < 18; k++) spots.push([192 - random() * 249, -76 - random() * 204]);
  let planted = 0;
  for (const [x, z] of spots) {
    if (!clear(x, z, 6) || planted >= 68) continue;
    const y = regionHeight(x, z), scale = .7 + random() * .6;
    const crown = canopy.clone('region-tree-' + planted)!; crown.position.set(x, y, z); crown.scaling.setAll(scale); crown.setEnabled(true);
    const bark = trunk.clone('region-trunk-' + planted)!; bark.position.set(x, y + 2.4 * scale, z); bark.scaling.setAll(scale); bark.setEnabled(true);
    crown.isPickable = bark.isPickable = false; casters.push(crown, bark); receivers.push(bark);
    new PhysicsAggregate(bark, PhysicsShapeType.CYLINDER, { mass: 0 }, scene);
    cameraSolids.push({ min: new Vector3(x - .4, y, z - .4), max: new Vector3(x + .4, y + 4.8 * scale, z + .4) });
    planted++;
  }
  createMeadowDressing(scene, clear, groves, { casters, receivers, cameraSolids });
  // Reuse the meadow's slim, curved blades, rather than broad triangular cards.
  const mat=grassMaterial(scene);mat.diffuseColor.set(1.12,1.2,.86);mat.emissiveColor.set(.46,.5,.34);
  // Three tufts to a clump, so the turf looks thick underfoot and not like single blades stuck in a lawn.
  const tufts=[[0,0,1],[.42,.2,.8],[-.14,.46,.7]].map(([x,z,size],i)=>{const tuft=grassMesh(scene,mat);tuft.position.set(x,0,z);tuft.rotation.y=i*1.9;tuft.scaling.setAll(size);return tuft;});
  const grass=Mesh.MergeMeshes(tufts,true)!;grass.name='region-grass';applyWind(mat,.43,.065);
  // Each tuft is tinted from the ground it stands on, so at its root it is the turf and only its tips catch the light.
  const sprouts: Sprout[] = [];
  for (let i = 0; i < 120000; i++) {
    const x = FIELD.maxX - random() * FIELD_WIDTH, z = FIELD.maxZ - random() * FIELD_DEPTH;
    if (!clear(x, z, 3.3)) continue;
    const patch=(Math.sin(-x*.10+Math.cos(z*.04)*2)*Math.cos(z*.065)+1)/2;
    if(random()>(.28+patch*.72)*thinning(x,z))continue;
    const [r, g, b] = groundColor(x, z, landHeight(x, z)), light = .92 + random() * .22;
    sprouts.push({ x, z, yaw: random() * Math.PI * 2, scale: .85 + random() * 1.1, tint: [r * 2.03 * light, g * 1.42 * light, b * 2.6 * light] });
  }
  receivers.push(...plantTiles(scene, grass, sprouts, 95));
}
