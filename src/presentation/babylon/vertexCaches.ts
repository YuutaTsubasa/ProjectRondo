import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Geometry } from '@babylonjs/core/Meshes/geometry';
import type { Scene } from '@babylonjs/core/scene';

interface CachedMesh { _internalAbstractMeshDataInfo?: { _positions: unknown } }
interface CachedGeometry { _positions: unknown; _positionsCache: unknown[] }

/**
 * Lets go of Babylon's per-vertex Vector3 copies of mesh positions.
 *
 * Every refreshBoundingInfo (and every clone, which refreshes its bounds) leaves the mesh holding one
 * Vector3 object per vertex, kept only for Babylon's own collision system, which this game does not use
 * (Havok does). Over the region's cloned townsfolk, terrain and dressing they came to over 100 MB of
 * JS heap. Babylon builds them again on demand if anything asks, so dropping them changes nothing else.
 */
export function releaseVertexCaches(meshes: readonly AbstractMesh[], geometries: readonly Geometry[] = []): void {
  for (const mesh of meshes) {
    const info = (mesh as unknown as CachedMesh)._internalAbstractMeshDataInfo;
    if (info) info._positions = null;
  }
  for (const geometry of geometries) {
    const cached = geometry as unknown as CachedGeometry;
    cached._positions = null;
    cached._positionsCache = [];
  }
}

export const releaseSceneVertexCaches = (scene: Scene): void => releaseVertexCaches(scene.meshes, scene.geometries);
