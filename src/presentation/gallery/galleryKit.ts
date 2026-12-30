import type { Scene } from '@babylonjs/core/scene';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { PhysicsAggregate } from '@babylonjs/core/Physics/v2/physicsAggregate';
import { PhysicsShapeType } from '@babylonjs/core/Physics/v2/IPhysicsEnginePlugin';
import type { TownModel } from '../city/townModels';

type Ctx = CanvasRenderingContext2D;
type Point = readonly [number, number, number];

/** What 白石藏品館 is built of: warm white plaster, a blue dado, gilded mouldings and a floor of pale marble. */
export function createGalleryMaterials(scene: Scene) {
  const make = (name: string, hex: string, roughness = .8, metallic = 0) => {
    const m = new PBRMaterial(`gallery-${name}`, scene);
    m.albedoColor = Color3.FromHexString(hex).toLinearSpace(); m.roughness = roughness; m.metallic = metallic; m.environmentIntensity = .25;
    return m;
  };
  const glow = (name: string, hex: string, intensity: number) => { const m = make(name, hex); m.emissiveColor = Color3.FromHexString(hex).toLinearSpace().scale(intensity); m.disableLighting = true; return m; };
  const marble = make('marble', '#ffffff', .42);
  marble.albedoTexture = marbleTexture(scene); marble.albedoColor = new Color3(.52, .52, .52); // right under the skylights
  return {
    make, glow, marble,
    plaster: make('plaster', '#f1ebdd', .92), trim: make('trim', '#fbf7ec', .7), dado: make('dado', '#3f6699', .7), dadoDark: make('dado-panel', '#33557f', .75),
    gold: make('gold', '#c9a25a', .42, .45), wood: make('wood', '#6b4a30', .55), plinth: make('plinth', '#e6dfce', .7),
    carpet: make('carpet', '#2d5590', .95), carpetEdge: make('carpet-edge', '#a87f3c', .9),
    light: glow('light', '#fff6df', 1.15), day: glow('day', '#dff1fb', 1.05),
  };
}
export type GalleryMaterials = ReturnType<typeof createGalleryMaterials>;

/** Two-tone marble in half-metre squares, with a soft vein; four squares to the tile, so it repeats every metre. */
function marbleTexture(scene: Scene): DynamicTexture {
  const S = 512, texture = new DynamicTexture('gallery-marble', { width: S, height: S }, scene, true), ctx = texture.getContext() as unknown as Ctx | null;
  texture.anisotropicFilteringLevel = 8; texture.wrapU = texture.wrapV = Texture.WRAP_ADDRESSMODE;
  if (!ctx) return texture;
  const half = S / 2;
  for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) {
    ctx.save(); ctx.beginPath(); ctx.rect(x * half, y * half, half, half); ctx.clip();
    ctx.fillStyle = (x + y) % 2 ? '#c3cfdd' : '#f2ecde'; ctx.fillRect(x * half, y * half, half, half);
    ctx.strokeStyle = (x + y) % 2 ? 'rgba(255,255,255,.35)' : 'rgba(150,140,120,.22)';
    for (let k = 0; k < 4; k++) {
      ctx.lineWidth = 1 + k % 2 * 2; ctx.beginPath();
      const y0 = y * half + (k + .3) * half / 4; ctx.moveTo(x * half - 5, y0);
      ctx.bezierCurveTo(x * half + half * .3, y0 + 40 - k * 25, x * half + half * .6, y0 - 45 + k * 22, x * half + half + 5, y0 + 18); ctx.stroke();
    }
    ctx.restore();
  }
  ctx.strokeStyle = 'rgba(120,115,105,.5)'; ctx.lineWidth = 2;
  for (const at of [0, half, S]) { ctx.beginPath(); ctx.moveTo(at, 0); ctx.lineTo(at, S); ctx.moveTo(0, at); ctx.lineTo(S, at); ctx.stroke(); }
  texture.update(true);
  return texture;
}

/** A canvas painted once. Outside a browser (the tests) there is no canvas, and it stays blank. */
export function painted(scene: Scene, name: string, width: number, height: number, paint: (ctx: Ctx) => void): DynamicTexture {
  const texture = new DynamicTexture(`gallery-${name}`, { width, height }, scene, true), ctx = texture.getContext() as unknown as Ctx | null;
  texture.anisotropicFilteringLevel = 8;
  if (ctx) { paint(ctx); texture.update(true); }
  texture.hasAlpha = true;
  return texture;
}
/** One of the gallery's image files; `flip` as for any picture, but not for one laid out for a glTF model. */
export const picture = (scene: Scene, file: string, flip = true): Texture => new Texture(`/gallery/${file}.webp`, scene, false, flip);

/** Builds one room, in its own metres round `origin`. */
export function createRoomBuilder(scene: Scene, name: string, origin: Point, materials: GalleryMaterials) {
  const root = new TransformNode(name, scene);
  root.position.set(...origin); root.computeWorldMatrix(true);
  const meshes: Mesh[] = [];
  const add = <T extends Mesh>(mesh: T, material: PBRMaterial): T => { mesh.parent = root; mesh.material = material; mesh.isPickable = false; meshes.push(mesh); return mesh; };
  const box = (id: string, [x, y, z]: Point, [w, h, d]: Point, material: PBRMaterial, yaw = 0) => {
    const mesh = CreateBox(`${name}-${id}`, { width: w, height: h, depth: d }, scene);
    mesh.position.set(x, y, z); mesh.rotation.y = yaw;
    return add(mesh, material);
  };
  return {
    root, meshes, add, box,
    /** Marble over a rectangle of floor; its squares follow the room's own metres. */
    floor(x0: number, x1: number, z0: number, z1: number) {
      const mesh = new Mesh(`${name}-floor`, scene), data = new VertexData();
      data.positions = [x0, 0, z0, x1, 0, z0, x1, 0, z1, x0, 0, z1]; data.normals = [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0];
      data.uvs = [x0, z0, x1, z0, x1, z1, x0, z1]; data.indices = [0, 1, 2, 0, 2, 3];
      data.applyToMesh(mesh);
      return add(mesh, materials.marble);
    },
    /** A picture plane facing `yaw` (0 is +z), read the right way round. */
    face(id: string, [x, y, z]: Point, width: number, height: number, yaw: number, texture: BaseTexture, glow = .3) {
      const mesh = CreatePlane(`${name}-${id}`, { width, height, sideOrientation: Mesh.BACKSIDE }, scene), material = materials.make(id, '#ffffff', .8);
      material.albedoTexture = texture; material.emissiveTexture = texture; material.emissiveColor = new Color3(glow, glow, glow);
      if (texture.hasAlpha) { material.useAlphaFromAlbedoTexture = true; material.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHATEST; material.alphaCutOff = .5; }
      mesh.position.set(x, y, z); mesh.rotation.y = yaw;
      return add(mesh, material);
    },
    /** Something the player and the camera cannot pass. */
    solid([x, y, z]: Point, [w, h, d]: Point) {
      const mesh = CreateBox(`${name}-solid`, { width: w, height: h, depth: d }, scene);
      mesh.position.set(x + origin[0], y + origin[1], z + origin[2]); mesh.isVisible = mesh.isPickable = false; mesh.computeWorldMatrix(true);
      new PhysicsAggregate(mesh, PhysicsShapeType.BOX, { mass: 0, friction: .8 }, scene);
    },
    /** A stand for something on show, `w` by `d` and `h` tall. */
    plinth(x: number, z: number, w: number, d: number, h: number) {
      box('plinth-foot', [x, .06, z], [w + .16, .12, d + .16], materials.plinth); box('plinth', [x, h / 2, z], [w, h - .08, d], materials.plinth);
      box('plinth-band', [x, h - .1, z], [w + .03, .035, d + .03], materials.gold); box('plinth-top', [x, h - .035, z], [w + .12, .07, d + .12], materials.trim);
      this.solid([x, h / 2, z], [w + .12, h, d + .12]);
    },
    /** A gilt frame on a wall, its opening `width` by `height`, facing `yaw`. */
    frame([x, y, z]: Point, width: number, height: number, yaw: number) {
      const right: readonly [number, number] = [Math.cos(yaw), -Math.sin(yaw)], out: readonly [number, number] = [Math.sin(yaw), Math.cos(yaw)], t = .11;
      const bar = (along: number, up: number, w: number, h: number, depth: number, material: PBRMaterial, off: number) =>
        box('frame', [x + right[0] * along + out[0] * off, y + up, z + right[1] * along + out[1] * off], [w, h, depth], material, yaw);
      for (const side of [-1, 1]) { bar(side * (width + t) / 2, 0, t, height + 2 * t, .09, materials.gold, .045); bar(0, side * (height + t) / 2, width, t, .09, materials.gold, .045); }
      bar(0, -height / 2 - .3, Math.min(.6, width * .4), .12, .02, materials.gold, .015);
    },
    /** Joins the plain pieces by material; the ones in `keep` stay on their own. */
    merge(keep: ReadonlySet<Mesh>): Mesh[] {
      const groups = new Map<PBRMaterial, Mesh[]>(), done: Mesh[] = [];
      for (const mesh of meshes) if (keep.has(mesh)) done.push(mesh); else { const m = mesh.material as PBRMaterial; groups.set(m, [...groups.get(m) ?? [], mesh]); }
      for (const [material, group] of groups) {
        const mesh = Mesh.MergeMeshes(group, true, true, undefined, false, false)!;
        mesh.name = `${name}-${material.name}`; mesh.isPickable = false; mesh.setParent(root); mesh.freezeWorldMatrix(); done.push(mesh);
      }
      return done;
    },
  };
}
export type RoomBuilder = ReturnType<typeof createRoomBuilder>;

/**
 * A copy of one of the city's models to stand indoors. It shares the model's shape and textures, but not its
 * material: outdoors that is tuned for the sun.
 */
export function exhibit(scene: Scene, room: RoomBuilder, model: TownModel, [x, y, z]: Point, tall: number, yaw: number): Mesh {
  const source = model.mesh.material as PBRMaterial, name = `gallery-${model.mesh.name}`;
  let material = scene.getMaterialByName(name) as PBRMaterial | null;
  if (!material) {
    material = new PBRMaterial(name, scene);
    material.albedoColor = source.albedoColor; material.albedoTexture = source.albedoTexture; material.bumpTexture = source.bumpTexture; material.metallicTexture = source.metallicTexture;
    material.useRoughnessFromMetallicTextureAlpha = source.useRoughnessFromMetallicTextureAlpha; material.useRoughnessFromMetallicTextureGreen = source.useRoughnessFromMetallicTextureGreen; material.useMetallnessFromMetallicTextureBlue = source.useMetallnessFromMetallicTextureBlue;
    material.metallic = source.metallic; material.roughness = source.roughness; material.useAlphaFromAlbedoTexture = source.useAlphaFromAlbedoTexture; material.transparencyMode = source.transparencyMode; material.alphaCutOff = source.alphaCutOff;
    material.invertNormalMapX = source.invertNormalMapX; material.invertNormalMapY = source.invertNormalMapY; material.sideOrientation = source.sideOrientation; material.backFaceCulling = false;
    material.environmentIntensity = .35; material.specularIntensity = .35;
  }
  const copy = model.mesh.clone(`gallery-${model.mesh.name.replace('town-model-', '')}`, room.root, true);
  copy.material = material; copy.isVisible = true; copy.isPickable = false;
  copy.position.set(x, y, z); copy.rotation.y = yaw; copy.scaling.setAll(tall);
  return copy;
}
export const roomPoint = (room: RoomBuilder, x: number, y: number, z: number) => new Vector3(x, y, z).addInPlace(room.root.position);
