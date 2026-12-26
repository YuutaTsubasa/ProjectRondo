import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { BOAT_LENGTH, BOAT_MODEL, DRAFT, STAND } from '../../src/presentation/region/harbourArrival';

/** The boat's points and triangles out of its GLB, whose one node carries no transform. */
function boatMesh() {
  const file = readFileSync(`public${BOAT_MODEL}`), jsonLength = file.readUInt32LE(12), gltf = JSON.parse(file.toString('utf8', 20, 20 + jsonLength)), data = 28 + jsonLength;
  expect(gltf.nodes).toHaveLength(1);
  for (const key of ['translation', 'rotation', 'scale', 'matrix']) expect(gltf.nodes[0][key]).toBeUndefined();
  const [{ attributes, indices }] = gltf.meshes[0].primitives;
  const bytes = (index: number, size: number) => {
    const accessor = gltf.accessors[index], from = data + (gltf.bufferViews[accessor.bufferView].byteOffset ?? 0) + (accessor.byteOffset ?? 0);
    return { accessor, buffer: file.buffer.slice(file.byteOffset + from, file.byteOffset + from + accessor.count * size) };
  };
  const points = bytes(attributes.POSITION, 12), corners = bytes(indices, gltf.accessors[indices].componentType === 5125 ? 4 : 2);
  return { low: points.accessor.min as number[], high: points.accessor.max as number[], at: new Float32Array(points.buffer), corners: corners.accessor.componentType === 5125 ? new Uint32Array(corners.buffer) : new Uint16Array(corners.buffer) };
}

it('stands the knight of the voyage on the deck, neither in it nor over it', () => {
  const { low, high, at, corners } = boatMesh(), scale = BOAT_LENGTH / (high[2] - low[2]), sunk = DRAFT * (high[1] - low[1]);
  /** The highest surface under head height at a place on the boat, metres over the water. The bow is towards -Z. */
  const deck = (right: number, forward: number) => {
    const x = (low[0] + high[0]) / 2 + right / scale, z = (low[2] + high[2]) / 2 - forward / scale;
    let top = -Infinity;
    for (let i = 0; i < corners.length; i += 3) {
      const [a, b, c] = [corners[i] * 3, corners[i + 1] * 3, corners[i + 2] * 3];
      const area = (at[b] - at[a]) * (at[c + 2] - at[a + 2]) - (at[c] - at[a]) * (at[b + 2] - at[a + 2]);
      const v = ((x - at[a]) * (at[c + 2] - at[a + 2]) - (at[c] - at[a]) * (z - at[a + 2])) / area, w = ((at[b] - at[a]) * (z - at[a + 2]) - (x - at[a]) * (at[b + 2] - at[a + 2])) / area;
      if (!(v >= 0 && w >= 0 && v + w <= 1)) continue;
      const y = (at[a + 1] + v * (at[b + 1] - at[a + 1]) + w * (at[c + 1] - at[a + 1]) - low[1] - sunk) * scale;
      if (y < 2.6) top = Math.max(top, y);
    }
    return top;
  };
  // Under both feet and a step round them, and there is nothing over the deck there.
  for (const right of [-.25, 0, .25]) for (const forward of [-.25, 0, .25]) expect(Math.abs(deck(STAND.right + right, STAND.forward + forward) - STAND.up), `${right}, ${forward}`).toBeLessThan(.06);
});
