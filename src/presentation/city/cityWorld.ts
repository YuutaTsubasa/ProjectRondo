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

/** The greybox's meshes and Havok bodies, shared by the preview and the headless route test. */
export function createCityWorld(scene: Scene): { readonly casters: readonly Mesh[]; readonly receivers: readonly Mesh[] } {
  const geometry = buildCityGeometry();
  const material = (name: string) => {
    const result = new StandardMaterial(name, scene);
    result.diffuseColor = new Color3(.8, .8, .8); result.specularColor = Color3.Black(); result.backFaceCulling = false;
    return result;
  };
  const stone = material('city-greybox'), paint = material('city-greybox-paint');
  paint.zOffset = -2;
  const solid = toMesh(scene, 'city-solid', geometry.solid), ground = toMesh(scene, 'city-terrain', geometry.terrain);
  const streets = toMesh(scene, 'city-streets', geometry.paint), markers = toMesh(scene, 'city-markers', geometry.markers);
  solid.material = ground.material = markers.material = stone; streets.material = paint;
  const collision = toMesh(scene, 'city-collision', geometry.collision);
  collision.isVisible = false;
  collide(scene, collision); collide(scene, ground);
  return { casters: [solid, markers], receivers: [solid, ground, streets] };
}
