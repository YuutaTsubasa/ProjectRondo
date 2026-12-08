import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { STAGE_HOST_MODELS } from '../../src/presentation/region/stageHost';

it.each([['blue', 'stage-host'], ['teal', 'stage-host-teal']] as const)('ships the %s stage host with one skin, a looping idle and a matching receipt', (uniform, file) => {
  const root = new URL('../../public/models/', import.meta.url);
  const bytes = readFileSync(new URL(file + '.glb', root)), receipt = JSON.parse(readFileSync(new URL(file + '.json', root), 'utf8'));
  const sha = createHash('sha256').update(bytes).digest('hex');
  expect(receipt.outputSha256).toBe(sha); expect(STAGE_HOST_MODELS[uniform].url).toBe(`/models/${file}.glb?v=${sha.slice(0, 12)}`);
  const gltf = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)));
  expect(gltf.skins).toHaveLength(1);
  expect(gltf.animations.map((a: { name: string }) => a.name)).toEqual(['idle']);
  expect(gltf.images.every((i: { mimeType: string }) => i.mimeType === 'image/webp')).toBe(true);
  expect(gltf.extensionsRequired).not.toContain('EXT_meshopt_compression');
  expect(bytes.length).toBeLessThan(2_000_000);
});
