import type { Scene } from '@babylonjs/core/scene';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { landHeight } from '../../domain/continent/continent';
import type { Rgb } from './groundPaint';
import { SEA_Y } from '../../domain/city/cityPlan';

/** Where the meadow's plants grow: the whole meadow, and a little past its edges so nothing stops on a line. */
export const FIELD = { minX: -72, maxX: 236, minZ: -318, maxZ: -64.5 } as const;
export const FIELD_WIDTH = FIELD.maxX - FIELD.minX, FIELD_DEPTH = FIELD.maxZ - FIELD.minZ;
/** How much still grows here, from 1 in the meadow down to 0 at the field's far west and south edges and on the beach. */
export const thinning = (x: number, z: number): number => Math.max(0, Math.min(1, (FIELD.maxX - x) / 40, (z - FIELD.minZ) / 34, landHeight(x, z) - SEA_Y - 1.2));

export interface Sprout { readonly x: number; readonly z: number; readonly yaw: number; readonly scale: number; readonly tint?: Rgb }
const TILE = 44;
/** Sorts small plants into square tiles. */
export function tileSprouts(sprouts: readonly Sprout[]): Sprout[][] {
  const tiles = new Map<string, Sprout[]>();
  for (const s of sprouts) {
    const key = `${Math.floor(s.x / TILE)},${Math.floor(s.z / TILE)}`, tile = tiles.get(key);
    if (tile) tile.push(s); else tiles.set(key, [s]);
  }
  return [...tiles.values()];
}

/**
 * Thin instances of a small plant, a mesh per tile, so what is behind the camera or too far off to make out is
 * not drawn. `reach` is in metres at the ordinary field of view; a telescope sees further in proportion.
 */
export function plantTiles(scene: Scene, source: Mesh, sprouts: readonly Sprout[], reach: number): Mesh[] {
  const size = new Vector3(), at = new Vector3(), turn = new Quaternion(), matrix = new Matrix();
  const meshes = tileSprouts(sprouts).map((tile, i) => {
    const mesh = source.clone(`${source.name}-${i}`, null, true)!;
    // Instance buffers live on the geometry, so each tile needs its own.
    mesh.makeGeometryUnique();
    const matrices = new Float32Array(tile.length * 16), tinted = tile[0].tint !== undefined, tints = new Float32Array(tinted ? tile.length * 4 : 0);
    tile.forEach((s, k) => {
      size.setAll(s.scale); at.set(s.x, landHeight(s.x, s.z), s.z);
      Quaternion.RotationYawPitchRollToRef(s.yaw, 0, 0, turn); Matrix.ComposeToRef(size, turn, at, matrix); matrix.copyToArray(matrices, k * 16);
      if (s.tint) tints.set([...s.tint, 1], k * 4);
    });
    mesh.thinInstanceSetBuffer('matrix', matrices, 16, true);
    if (tinted) mesh.thinInstanceSetBuffer('color', tints, 4, true);
    mesh.thinInstanceRefreshBoundingInfo(false);
    mesh.alwaysSelectAsActiveMesh = false; mesh.isPickable = false;
    return mesh;
  });
  source.dispose();
  const centres = meshes.map(mesh => mesh.getBoundingInfo().boundingSphere.centerWorld.clone());
  scene.onBeforeRenderObservable.add(() => {
    const camera = scene.activeCamera;
    if (!camera) return;
    const far = reach * .8 / camera.fov + TILE * .7, eye = camera.globalPosition;
    for (let i = 0; i < meshes.length; i++) {
      const near = Math.hypot(centres[i].x - eye.x, centres[i].z - eye.z) < far;
      if (meshes[i].isEnabled() !== near) meshes[i].setEnabled(near);
    }
  });
  return meshes;
}
