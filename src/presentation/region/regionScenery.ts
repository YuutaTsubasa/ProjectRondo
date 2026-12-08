import type { Scene } from '@babylonjs/core/scene';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder';
import type { Material } from '@babylonjs/core/Materials/material';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3, Matrix, Quaternion } from '@babylonjs/core/Maths/math.vector';
import { PhysicsAggregate } from '@babylonjs/core/Physics/v2/physicsAggregate';
import { PhysicsShapeType } from '@babylonjs/core/Physics/v2/IPhysicsEnginePlugin';
import { REGION_INTERACTION_PLACES, REGION_PLACES, regionHeight, regionPathDistance } from '../../domain/region/regionLayout';
import type { TownBounds } from '../town/townAssets';
import { createNaturalFoliage } from '../babylon/naturalFoliage';
import { grassMesh, grassMaterial } from '../babylon/scatter';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { createStoneTextures, applyStoneUV } from '../palace/palaceStoneSurface';
import { applyWind } from '../babylon/wind';
import { rng } from '../../domain/math/rng';
import {createActivityHosts} from './activityHosts';

export function createRegionScenery(scene: Scene) {
  const casters: AbstractMesh[] = [], receivers: AbstractMesh[] = [], cameraSolids: TownBounds[] = [];
  const material = (name: string, hex: string) => {
    const m = new StandardMaterial('region-' + name, scene); m.diffuseColor = Color3.FromHexString(hex);
    m.specularColor = Color3.Black(); return m;
  };
  const stone = material('weathered-stone', '#777e6d'), ivory = material('pale-stone', '#b7b5a1'), wood = material('timber', '#67563f');
  const surface = createStoneTextures(scene);
  for(const mat of [stone,ivory]){mat.diffuseTexture=surface.albedo;mat.bumpTexture=surface.normal;mat.diffuseColor.scaleInPlace(.7);}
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
  const hosts=createActivityHosts(scene);casters.push(...hosts.meshes);receivers.push(...hosts.meshes);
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
  createVegetation(scene, casters, receivers, cameraSolids, wood, stone);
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

function createVegetation(scene: Scene, casters: AbstractMesh[], receivers: AbstractMesh[], cameraSolids: TownBounds[], wood: StandardMaterial, stone: StandardMaterial): void {
  const random = rng(81723);
  const clear = (x: number, z: number, road = 4) => z < -64.5 && x > -70 && x < 119 && z > -275
    && regionPathDistance(x, z) > road && REGION_PLACES.every(p => Math.hypot(x - p.x, z - p.z) > 11);
  const canopy = createNaturalFoliage(scene, 'region-tree-template', [
    { center: [0, 4.5, 0], radius: [2.1, 2.2, 2], sprays: 180 },
    { center: [1.2, 3.9, .5], radius: [1.4, 1.45, 1.4], sprays: 110 },
    { center: [-1.1, 4, -.5], radius: [1.4, 1.7, 1.4], sprays: 110 },
  ], 923);
  (canopy.material as StandardMaterial).diffuseColor.set(.58,.62,.59);
  applyWind(canopy.material!, 7, .13); canopy.setEnabled(false);
  const trunk = CreateCylinder('region-trunk-template', { diameterBottom: .65, diameterTop: .17, height: 4.8, tessellation: 9 }, scene);
  trunk.material = wood; trunk.setEnabled(false);
  let planted = 0;
  for (let attempt = 0; attempt < 300 && planted < 43; attempt++) {
    const x = 116 - random() * 173, z = -76 - random() * 196;
    if (!clear(x, z, 7)) continue;
    const y = regionHeight(x, z), scale = .8 + random() * .45;
    const crown = canopy.clone('region-tree-' + planted)!; crown.position.set(x, y, z); crown.scaling.setAll(scale); crown.setEnabled(true);
    const bark = trunk.clone('region-trunk-' + planted)!; bark.position.set(x, y + 2.4 * scale, z); bark.scaling.setAll(scale); bark.setEnabled(true);
    crown.isPickable = bark.isPickable = false; casters.push(crown, bark); receivers.push(bark);
    new PhysicsAggregate(bark, PhysicsShapeType.CYLINDER, { mass: 0 }, scene);
    cameraSolids.push({ min: new Vector3(x - .4, y, z - .4), max: new Vector3(x + .4, y + 4.8 * scale, z + .4) });
    planted++;
  }
  const rock = roundedBoulder(scene); rock.material = stone; rock.setEnabled(false);
  for (let i = 0; i < 80; i++) {
    const x = 117 - random() * 196, z = -74 - random() * 204;
    if (!clear(x, z, 5)) continue;
    const size = 1.3 + random() * 3.3, y = regionHeight(x, z);
    const boulder = rock.clone('region-boulder-' + i)!; boulder.setEnabled(true); boulder.scaling.set(size, size * 1.1, size);
    boulder.position.set(x, y + size * .15, z); boulder.isPickable = false; casters.push(boulder); receivers.push(boulder);
    new PhysicsAggregate(boulder, PhysicsShapeType.CONVEX_HULL, { mass: 0 }, scene);
    boulder.computeWorldMatrix(true); const b = boulder.getBoundingInfo().boundingBox;
    cameraSolids.push({ min: b.minimumWorld.clone(), max: b.maximumWorld.clone() });
  }
  // Reuse the meadow's slim, curved blades, rather than broad triangular cards.
  const mat=grassMaterial(scene);mat.diffuseColor.set(.82,.82,.82);mat.emissiveColor.set(.10,.12,.07);
  const grass=grassMesh(scene,mat);grass.name='region-grass';applyWind(mat,.43,.065);
  // Load-path loop: write into one preallocated buffer through scratch values instead of allocating per blade.
  const ATTEMPTS = 46000, matrices = new Float32Array(ATTEMPTS * 16);
  const size = new Vector3(), place = new Vector3(), turn = new Quaternion(), blade = new Matrix();
  let count = 0;
  for (let i = 0; i < ATTEMPTS; i++) {
    const x = 118 - random() * 190, z = -64.5 - random() * 216.5;
    if (!clear(x, z, 3.3)) continue;
    const patch=(Math.sin(-x*.10+Math.cos(z*.04)*2)*Math.cos(z*.065)+1)/2;
    if(random()>.28+patch*.72)continue;
    const scale = .85 + random() * 1.1;
    size.setAll(scale); place.set(x, regionHeight(x, z), z);
    Quaternion.RotationYawPitchRollToRef(random() * Math.PI * 2, 0, 0, turn);
    Matrix.ComposeToRef(size, turn, place, blade);
    blade.copyToArray(matrices, count++ * 16);
  }
  grass.thinInstanceSetBuffer('matrix', matrices.slice(0, count * 16), 16); receivers.push(grass);
}

/** Continuous deformation preserves sphere seam positions; welded normals keep the stone rounded. */
function roundedBoulder(scene:Scene):Mesh{
 const mesh=CreateSphere('region-rock-template',{diameter:.8,segments:16},scene);
 const positions=mesh.getVerticesData(VertexBuffer.PositionKind)!;
 for(let i=0;i<positions.length;i+=3){const x=positions[i],y=positions[i+1],z=positions[i+2];
  const f=1+.11*Math.sin(x*8+z*3)*Math.cos(y*7)+.045*Math.sin(z*17+x*9);
  positions[i]=x*f;positions[i+1]=y*f*.73;positions[i+2]=z*f;
 }
 const normals:number[]=[];VertexData.ComputeNormals(positions,mesh.getIndices()!,normals);
 const sums=new Map<string,Vector3>();const keys:string[]=[];
 let orientation=0;
 for(let i=0;i<positions.length;i+=3){const key=[positions[i],positions[i+1],positions[i+2]].map(n=>Math.round(n*1e5)).join(',');keys.push(key);
  const n=new Vector3(normals[i],normals[i+1],normals[i+2]);orientation+=Vector3.Dot(n,Vector3.FromArray(positions,i));
  if(sums.has(key))sums.get(key)!.addInPlace(n);else sums.set(key,n);
 }
 for(const n of sums.values())n.normalize().scaleInPlace(orientation<0?-1:1);
 for(let i=0;i<keys.length;i++)sums.get(keys[i])!.toArray(normals,i*3);
 mesh.setVerticesData(VertexBuffer.PositionKind,positions);mesh.setVerticesData(VertexBuffer.NormalKind,normals);mesh.refreshBoundingInfo();applyStoneUV(mesh);return mesh;
}
