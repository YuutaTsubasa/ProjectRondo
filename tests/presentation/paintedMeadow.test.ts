import { afterAll, describe, expect, it } from 'vitest';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { FIELD } from '../../src/presentation/region/fieldTiles';
import { createPaintedGrass, groundMap } from '../../src/presentation/region/paintedGrass';
import { BOULDER, PEBBLE, createMeadowStone } from '../../src/presentation/region/meadowStone';
import { createNaturalFoliage } from '../../src/presentation/babylon/naturalFoliage';

const engine = new NullEngine(), scene = new Scene(engine);
afterAll(() => { scene.dispose(); engine.dispose(); });

describe('the map the grass grows from', () => {
  const map = groundMap((x, z) => x * .1 + z * .01, () => [.2, .4, 2], x => x > 0 ? 1 : 0);
  const at = (x: number, z: number) => (z - FIELD.minZ) * map.width + x - FIELD.minX;

  it('covers the whole field, a point a metre', () => {
    expect(map.width).toBeGreaterThan(FIELD.maxX - FIELD.minX); expect(map.height).toBeGreaterThan(FIELD.maxZ - FIELD.minZ);
    expect(map.heights).toHaveLength(map.width * map.height); expect(map.paint).toHaveLength(map.width * map.height * 4);
  });
  it('holds the height, the colour and the growth of each point', () => {
    const i = at(20, -100);
    expect(map.heights[i]).toBeCloseTo(1);
    expect([...map.paint.slice(i * 4, i * 4 + 4)]).toEqual([51, 102, 255, 255]);
    expect(map.paint[at(-20, -100) * 4 + 3]).toBe(0);
  });
  it('lets nothing grow along its rim', () => {
    for (let c = 0; c < map.width; c++) { expect(map.paint[c * 4 + 3]).toBe(0); expect(map.paint[((map.height - 1) * map.width + c) * 4 + 3]).toBe(0); }
  });
  it('makes one near and one far patch, with a small fixed number of tufts between them', () => {
    const grass = createPaintedGrass(scene, map, new Color3(0, .1, .1));
    expect(grass.meshes).toHaveLength(2);
    expect(grass.meshes.reduce((n, m) => n + m.thinInstanceCount, 0)).toBeLessThan(30000);
    expect(() => grass.part(1, 2, 3)).not.toThrow();
  });
});

describe('meadow stones', () => {
  it.each([[11, 1, BOULDER], [51, 1.35, BOULDER], [71, .9, PEBBLE]] as const)('stone %i is a closed, solid shape about a metre across, lit from outside', (seed, squash, detail) => {
    const mesh = createMeadowStone(scene, seed, squash, detail), p = mesh.getVerticesData(VertexBuffer.PositionKind)!, n = mesh.getVerticesData(VertexBuffer.NormalKind)!;
    let widest = 0, top = 0, outward = 0;
    for (let i = 0; i < p.length; i += 3) {
      expect(Number.isFinite(p[i] + p[i + 1] + p[i + 2] + n[i] + n[i + 1] + n[i + 2])).toBe(true);
      widest = Math.max(widest, Math.hypot(p[i], p[i + 2])); top = Math.max(top, p[i + 1]);
      if (p[i] * n[i] + p[i + 1] * n[i + 1] + p[i + 2] * n[i + 2] > 0) outward++;
    }
    expect(widest).toBeGreaterThan(.35); expect(widest).toBeLessThan(.85); expect(top).toBeGreaterThan(.2); expect(top).toBeLessThan(.7);
    expect(outward / (p.length / 3)).toBeGreaterThan(.95);
    // The seam where the texture wraps is closed.
    const row = (detail.round + 1) * 3;
    for (let r = 0; r <= detail.tall; r++) for (let k = 0; k < 3; k++) expect(p[r * row + k]).toBeCloseTo(p[r * row + detail.round * 3 + k], 5);
  });
  it('is the same stone every time', () => {
    const [a, b] = [1, 2].map(() => createMeadowStone(scene, 23, 1.2, PEBBLE).getVerticesData(VertexBuffer.PositionKind));
    expect(a).toEqual(b);
  });
});

it('painted leaves are lit as the round crown they belong to: sunny on top, facing down underneath', () => {
  const mesh = createNaturalFoliage(scene, 'crown', [{ center: [0, 4, 0], radius: [2, 2, 2], sprays: 60 }], 5, true);
  const p = mesh.getVerticesData(VertexBuffer.PositionKind)!, n = mesh.getVerticesData(VertexBuffer.NormalKind)!, c = mesh.getVerticesData(VertexBuffer.ColorKind)!;
  const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length, high: number[] = [], low: number[] = [], bright: number[] = [], dark: number[] = [];
  for (let i = 0; i < p.length / 3; i++) if (p[i * 3 + 1] > 5) { high.push(n[i * 3 + 1]); bright.push(c[i * 4 + 1]); } else if (p[i * 3 + 1] < 3) { low.push(n[i * 3 + 1]); dark.push(c[i * 4 + 1]); }
  expect(mean(high)).toBeGreaterThan(.6); expect(mean(low)).toBeLessThan(0); expect(mean(bright)).toBeGreaterThan(mean(dark) + .1);
});
