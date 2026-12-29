import type { Scene } from '@babylonjs/core/scene';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { drawSign } from '../parlor/parlorSign';
import { createShopFront } from './shopFront';
import { GALLERY_DOOR_GAP, GALLERY_ENTRANCE, GALLERY_FRONT, GALLERY_NAME } from '../../domain/town/gallery';

/** Marks 白石藏品館's door from the street: its signboard on iron arms, and a pair of long blue pennons beside the door. */
export async function createGalleryFrontage(scene: Scene): Promise<{ casters: Mesh[] }> {
  const material = (name: string, hex: string, roughness = .7, metallic = 0) => { const m = new PBRMaterial(`gallery-front-${name}`, scene); m.albedoColor = Color3.FromHexString(hex).toLinearSpace(); m.roughness = roughness; m.metallic = metallic; m.environmentIntensity = .18; return m; };
  const navy = material('navy', '#24436f', .6), brass = material('brass', '#c0984f', .4, .6), iron = material('iron', '#2c3035', .45, .6), white = material('white', '#f4efe2', .8);
  // Built around a wall at local x 0 that faces +x, then turned onto the real one.
  const root = new TransformNode('gallery-front', scene), meshes: Mesh[] = [], facadeX = .25;
  root.position.set(GALLERY_ENTRANCE.x - GALLERY_FRONT.x * GALLERY_DOOR_GAP, GALLERY_ENTRANCE.y, GALLERY_ENTRANCE.z - GALLERY_FRONT.z * GALLERY_DOOR_GAP);
  root.rotation.y = -Math.atan2(GALLERY_FRONT.z, GALLERY_FRONT.x);
  const keep = (mesh: Mesh, m: PBRMaterial) => { mesh.material = m; mesh.isPickable = false; meshes.push(mesh); return mesh; };
  const box = (name: string, x: number, y: number, z: number, w: number, h: number, d: number, m: PBRMaterial) => { const mesh = CreateBox(`gallery-front-${name}`, { width: w, height: h, depth: d }, scene); mesh.position.set(x, y, z); return keep(mesh, m); };
  box('board', facadeX + .75, 3.8, 0, .08, .86, 1.95, navy);
  const face = material('sign', '#ffffff', .75); face.albedoTexture = await drawSign(scene, 'gallery-front-sign', [GALLERY_NAME], 1024, 384);
  for (const side of [-1, 1]) {
    const plane = keep(CreatePlane('gallery-front-sign', { width: 1.8, height: .68, sideOrientation: Mesh.BACKSIDE }, scene), face);
    plane.position.set(facadeX + .75 + side * .045, 3.8, 0); plane.rotation.y = side * Math.PI / 2;
  }
  createShopFront(scene, 'gallery-front', meshes, iron, brass, facadeX).signArms(4.62, .85, .7, 4.23);
  for (const z of [-1.2, 1.2]) {
    box('rod', facadeX + .12, 3.2, z, .24, .04, .04, iron); box('rod-tip', facadeX + .2, 3.2, z, .05, .05, .62, brass);
    box('pennon', facadeX + .2, 2.3, z, .02, 1.75, .5, navy); box('pennon-line', facadeX + .2, 1.5, z, .024, .05, .5, brass); box('pennon-star', facadeX + .2, 2.55, z, .026, .2, .2, white).rotation.x = Math.PI / 4;
  }
  for (const mesh of meshes) { mesh.parent = root; mesh.freezeWorldMatrix(); }
  return { casters: meshes };
}
