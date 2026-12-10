// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Scene } from '@babylonjs/core/scene';
import { createSpeedRun } from '../../src/domain/speed/speedRun';
import { SPEED_STAGES } from '../../src/domain/speed/speedStages';
import { loadSpeedGuards } from '../../src/presentation/speed/speedGuards';

vi.mock('@babylonjs/core/Loading/sceneLoader', async original => {
  const real = await original<typeof import('@babylonjs/core/Loading/sceneLoader')>();
  return { ...real, LoadAssetContainerAsync: (url: string, scene: Scene) => real.LoadAssetContainerAsync(readFileSync(`public${url}`), scene, { pluginExtension: '.glb', pluginOptions: { gltf: { skipMaterials: true } } }) };
});

it('keeps guards breathing, flails one that is hit, and stands it up again on a restart', async () => {
  const engine = new NullEngine(), scene = new Scene(engine); scene.useRightHandedSystem = true;
  try {
    const stage = SPEED_STAGES[0], guards = await loadSpeedGuards(scene, stage), run = createSpeedRun(stage), index = stage.targets.findIndex(t => t.kind === 'guard');
    run.s = stage.targets[index].s - 10;
    const bones = scene.getTransformNodeByName(`speedGuard${index}`)!.getDescendants().filter(n => n.name.includes('DEF-')) as TransformNode[];
    const pose = () => bones.flatMap(b => b.rotationQuaternion!.asArray()), apart = (a: number[], b: number[]) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));
    guards.update(run, 0); const first = pose();
    guards.update(run, 0); expect(apart(pose(), first)).toBeLessThan(1e-6);
    guards.update(run, .7); const later = pose(); expect(apart(later, first)).toBeGreaterThan(.001);
    run.downTargets.add(index); guards.update(run, .3); expect(apart(pose(), later)).toBeGreaterThan(.1);
    run.downTargets.clear(); guards.update(run, 0); guards.update(run, 1);
    // A breath takes 2 s, and .7 + .3 + 1 have passed.
    expect(apart(pose(), first)).toBeLessThan(.001);
  } finally { scene.dispose(); engine.dispose(); }
});
