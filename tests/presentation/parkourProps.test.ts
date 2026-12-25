import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { CITY_PROPS, FOREST_PROPS } from '../../src/presentation/speed/speedScenery';

const receipt = JSON.parse(readFileSync('public/parkour/source-receipt.json', 'utf8')) as { assets: { kind: string; sha256: string; triangles: number }[] };
const glb = (kind: string) => { const bytes = readFileSync(`public/parkour/${kind}.glb`); return { bytes, json: JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12))) as { meshes: { name: string }[]; extensionsRequired?: string[] } }; };

describe('what stands on the parkour roads', () => {
  it('has a packed model for every kind, and none besides', () => {
    expect(receipt.assets.map(a => a.kind).sort()).toEqual([...CITY_PROPS, ...FOREST_PROPS].sort());
  });
  it.each([...CITY_PROPS, ...FOREST_PROPS])('%s is one mesh and its light copy, light enough to stand in dozens, and needs no decoder', kind => {
    const { bytes, json } = glb(kind);
    expect(json.meshes).toHaveLength(2);
    expect(json.extensionsRequired ?? []).toEqual([]);
    expect(bytes.length).toBeLessThan(800_000);
    expect(receipt.assets.find(a => a.kind === kind)!.triangles).toBeLessThanOrEqual(10_000);
  });
  it.each([...CITY_PROPS, ...FOREST_PROPS])('%s is the file its receipt describes', kind => {
    expect(createHash('sha256').update(glb(kind).bytes).digest('hex')).toBe(receipt.assets.find(a => a.kind === kind)!.sha256);
  });
});
