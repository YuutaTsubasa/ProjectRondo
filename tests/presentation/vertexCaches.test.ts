import { describe, expect, it } from 'vitest';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { releaseSceneVertexCaches } from '../../src/presentation/babylon/vertexCaches';

const cached = (mesh: object) => (mesh as { _internalAbstractMeshDataInfo: { _positions: unknown[] | null } })._internalAbstractMeshDataInfo._positions;

describe('releasing the per-vertex position caches', () => {
  it('drops the Vector3 copies a bounds refresh leaves on a mesh, and keeps its bounds and its vertices', () => {
    const scene = new Scene(new NullEngine());
    const box = CreateBox('box', { size: 2 }, scene);
    box.refreshBoundingInfo();
    expect(cached(box)?.length).toBe(24);
    const before = box.getBoundingInfo().boundingBox.maximum.clone();
    releaseSceneVertexCaches(scene);
    expect(cached(box)).toBeNull();
    expect(box.getBoundingInfo().boundingBox.maximum.equals(before)).toBe(true);
    expect(box.getVerticesData('position')?.length).toBe(72);
    // Babylon builds them again if it ever needs them.
    box.refreshBoundingInfo();
    expect(cached(box)?.length).toBe(24);
    scene.getEngine().dispose();
  });
});
