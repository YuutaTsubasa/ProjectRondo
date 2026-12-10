// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { createPalaceScenery } from '../../src/presentation/palace/palaceScenery';
import { getPalaceStage } from '../../src/domain/palace/palaceStages';
import { palaceMovingPlatformAt, palaceHazardRise } from '../../src/domain/palace/palaceLayout';
import { createPalaceRun } from '../../src/domain/palace/palaceRun';
import type { Shadows } from '../../src/presentation/babylon/shadows';

const shadows = { cast() {}, receive() {} } as unknown as Shadows;
const build = (id: string) => {
  const engine = new NullEngine(), scene = new Scene(engine), stage = getPalaceStage(id);
  const scenery = createPalaceScenery(scene, shadows, stage.layout, stage.theme);
  return { engine, scene, stage, scenery };
};

it('grows a forest instead of the palace district, from code alone', () => {
  const { engine, scene } = build('palace-2-1');
  try {
    expect(scene.meshes.some(m => /palaceDistantBlock|palaceLoggia|palaceBridge/.test(m.name))).toBe(false);
    expect(scene.meshes.some(m => /^sanctuaryWood/.test(m.name))).toBe(true);
    expect(scene.meshes.some(m => /^sanctuaryRuin/.test(m.name))).toBe(true);
    expect(scene.textures.some(t => /\.(webp|png|jpg)/.test(t.name))).toBe(false);
    expect(scene.materials.some(m => m.name === 'palaceLimestone')).toBe(false);
    expect(scene.materials.some(m => m.name === 'sanctuaryGrass')).toBe(true);
    expect(scene.meshes.length).toBeLessThan(320);
  } finally { scene.dispose(); engine.dispose(); }
});

it.each(['palace-2-1', 'palace-2-4'])('keeps %s grass tops on the collision surfaces', id => {
  const { engine, scene, stage } = build(id);
  try {
    for (const [i, platform] of stage.layout.platforms.entries()) {
      const mesh = scene.getMeshByName('palaceWalkable' + i)!;
      expect(mesh.material!.name).toBe('sanctuaryGrass');
      mesh.computeWorldMatrix(true);
      const box = mesh.getBoundingInfo().boundingBox;
      expect(box.maximumWorld.y).toBeCloseTo(platform.y, 4);
      expect(box.minimumWorld.x).toBeCloseTo(platform.x, 4);
      expect(box.maximumWorld.x).toBeCloseTo(platform.x + platform.width, 4);
    }
  } finally { scene.dispose(); engine.dispose(); }
});

it('moves each platform with the run clock, matching its collision box', () => {
  const { engine, scene, stage, scenery } = build('palace-2-2');
  try {
    const run = createPalaceRun(stage.layout);
    for (const elapsed of [0, .7, 1.9, 13.3]) {
      run.elapsed = elapsed; scenery.update(run, 40);
      for (const [i, m] of stage.layout.movingPlatforms!.entries()) {
        const top = scene.getMeshByName('palaceMovingWalkable' + i)!, at = palaceMovingPlatformAt(m, elapsed);
        top.computeWorldMatrix(true);
        const box = top.getBoundingInfo().boundingBox;
        expect(box.maximumWorld.y).toBeCloseTo(at.y, 4);
        expect(box.minimumWorld.x).toBeCloseTo(at.x, 4);
        expect(box.maximumWorld.x).toBeCloseTo(at.x + at.width, 4);
      }
    }
  } finally { scene.dispose(); engine.dispose(); }
});

it('draws every thorn bed where it hurts, no taller than it reaches', () => {
  const { engine, scene, stage } = build('palace-2-5');
  try {
    for (const [i, h] of stage.layout.hazards!.entries()) {
      const meshes = scene.meshes.filter(m => m.name.startsWith(`palaceThorns${i}:`));
      expect(meshes.length).toBeGreaterThan(0);
      for (const mesh of meshes) {
        mesh.computeWorldMatrix(true);
        const box = mesh.getBoundingInfo().boundingBox;
        expect(box.minimumWorld.x).toBeGreaterThan(h.x - h.width / 2 - .6);
        expect(box.maximumWorld.x).toBeLessThan(h.x + h.width / 2 + .6);
        expect(box.maximumWorld.y).toBeLessThan(h.y + palaceHazardRise(h) + .1);
      }
    }
  } finally { scene.dispose(); engine.dispose(); }
});
