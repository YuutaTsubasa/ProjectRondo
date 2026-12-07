import type { Scene } from '@babylonjs/core/scene';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { PhysicsAggregate } from '@babylonjs/core/Physics/v2/physicsAggregate';
import { PhysicsShapeType } from '@babylonjs/core/Physics/v2/IPhysicsEnginePlugin';
import { buildCityGeometry, type Triangles } from './cityGeometry';

function toMesh(scene: Scene, name: string, source: Triangles): Mesh {
  const mesh = new Mesh(name, scene), data = new VertexData();
  data.positions = source.positions; data.normals = source.normals; data.colors = source.colors;
  data.indices = Array.from({ length: source.positions.length / 3 }, (_, i) => i);
  data.applyToMesh(mesh);
  mesh.isPickable = false; mesh.freezeWorldMatrix();
  return mesh;
}
const collide = (scene: Scene, mesh: Mesh) => new PhysicsAggregate(mesh, PhysicsShapeType.MESH, { mass: 0, friction: .8 }, scene);

/** The city's meshes and Havok bodies. `preview` adds marker posts and a stand-in field; the region has hosts and the real meadow. */
export function createCityWorld(scene: Scene, preview = true): { readonly casters: readonly Mesh[]; readonly receivers: readonly Mesh[] } {
  const geometry = buildCityGeometry(preview);
  const material = (name: string) => {
    const result = new StandardMaterial(name, scene);
    result.diffuseColor = new Color3(.8, .8, .8); result.specularColor = Color3.Black(); result.backFaceCulling = false;
    // The region's light is tuned for grass and leaves flat shaded walls black.
    if (!preview) { result.diffuseColor.set(.52, .52, .52); result.emissiveColor.set(.46, .48, .53); }
    return result;
  };
  const stone = material('city-greybox'), paint = material('city-greybox-paint');
  paint.zOffset = -2;
  const solid = toMesh(scene, 'city-solid', geometry.solid), ground = toMesh(scene, 'city-terrain', geometry.terrain);
  const streets = toMesh(scene, 'city-streets', geometry.paint);
  solid.material = ground.material = stone; streets.material = paint;
  const collision = toMesh(scene, 'city-collision', geometry.collision);
  collision.isVisible = false;
  collide(scene, collision); collide(scene, ground);
  const casters = [solid];
  if (preview) { const markers = toMesh(scene, 'city-markers', geometry.markers); markers.material = stone; casters.push(markers); }
  return { casters, receivers: [solid, ground, streets] };
}
