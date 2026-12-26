// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { createSpeedRun } from '../../src/domain/speed/speedRun';
import { OUTDOOR_SPEED_STAGES, SPEED_STAGES } from '../../src/domain/speed/speedStages';
import { createFootingMap } from '../../src/domain/region/shoreMap';
import type { TownModel } from '../../src/presentation/city/townModels';
import { createSpeedWorld } from '../../src/presentation/speed/speedWorld';
import { SPEED_PROPS, cityPlace, type SpeedProps } from '../../src/presentation/speed/speedScenery';
import { deviceInput } from '../../src/presentation/input/deviceInput';
import { createSpeedInput } from '../../src/presentation/speed/speedInput';
vi.mock('../../src/presentation/palace/palaceStoneSurface', async original => ({ ...await original<object>(), createStoneTextures: () => ({}), applyStoneUV: () => {} }));

it.each([...SPEED_STAGES, ...OUTDOOR_SPEED_STAGES].map(s => [s.id, s] as const))('builds %s, and hides what the run has taken', (_id, stage) => {
  const engine = new NullEngine(), scene = new Scene(engine); scene.useRightHandedSystem = true;
  try {
    const placed = vi.fn(), model = { place: placed, width: 1.2, depth: 1 } as unknown as TownModel;
    const stand = vi.fn((...at: number[]) => { const mesh = new Mesh('prop', scene); mesh.position.set(at[0], at[1], at[2]); return mesh; });
    const props = Object.fromEntries(SPEED_PROPS[stage.theme].map(kind => [kind, { place: stand, width: 1.2, depth: 1 }])) as unknown as SpeedProps;
    const world = createSpeedWorld(scene, stage, { tower: model, townhouse: model, villa: model, wing: model, props }), run = createSpeedRun(stage);
    for (const mesh of scene.meshes) for (const value of mesh.getBoundingInfo().boundingBox.centerWorld.asArray()) expect(Number.isFinite(value), mesh.name).toBe(true);
    expect(placed).toHaveBeenCalled(); for (const numbers of placed.mock.calls) expect(numbers.every(Number.isFinite)).toBe(true);
    for (const numbers of stand.mock.calls) expect(numbers.every(Number.isFinite)).toBe(true);
    // Every obstacle is built, and stands where the run meets it.
    for (const o of stage.obstacles.filter(o => !o.sweep)) { const p = stage.position(o.s, o.d, stage.at(o.s).y); expect(scene.meshes.some(m => m.name === `speed-${o.kind}` && Math.hypot(m.position.x - p.x, m.position.z - p.z) < .01), `${o.kind} at ${o.s}`).toBe(true); }
    // The city stands well off the route, and the shore map does not have to reach it.
    const route = Array.from({ length: Math.ceil(stage.length / 10) }, (_, i) => stage.at(i * 10)), city = cityPlace(route);
    expect(Math.min(...route.map(p => Math.hypot(p.x - city.x, p.z - city.z)))).toBeGreaterThan(300);
    // The meadow has nothing standing in the sea, and its sea is open water.
    if (stage.theme !== 'meadow') { const shore = createFootingMap(world.footings); expect(Math.max(shore.width, shore.height)).toBeLessThanOrEqual(4096); }
    run.takenCoins.add(0); world.update(run);
    expect(scene.getMeshByName('speedCoin_0')!.isEnabled()).toBe(false); expect(scene.getMeshByName('speedCoin_1')!.isEnabled()).toBe(true);
    const crystal = stage.targets.findIndex(t => t.kind === 'crystal');
    if (crystal >= 0) { expect(scene.getMeshByName('crystal_0')!.isEnabled()).toBe(true); run.downTargets.add(crystal); world.strike(crystal); world.update(run); expect(scene.getMeshByName('crystal_0')!.isEnabled()).toBe(false); }
  } finally { scene.dispose(); engine.dispose(); }
});

it('reads held keys, pad buttons and touch buttons, and nothing while suspended', () => {
  const input = createSpeedInput(), key = (type: string, code: string) => window.dispatchEvent(new KeyboardEvent(type, { code, cancelable: true }));
  const pad = (...pressed: number[]) => ({ id: 'pad', index: 0, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i), value: pressed.includes(i) ? 1 : 0 })) });
  try {
    key('keydown', 'KeyW'); expect(input.read().y).toBe(0);
    input.setEnabled(true); key('keydown', 'KeyW'); key('keydown', 'KeyF'); expect(input.read()).toMatchObject({ y: 1, boost: true, jump: false });
    input.setEnabled(false); input.setEnabled(true); expect(input.read()).toMatchObject({ y: 0, boost: false });
    deviceInput.poll(pad(), 0); deviceInput.poll(pad(), 1); deviceInput.poll(pad(1, 7, 15), 2);
    expect(input.read()).toMatchObject({ x: 1, slide: true, boost: true, jump: false });
    deviceInput.touchHold('boost', true); expect(input.read()).toMatchObject({ boost: true, slide: false });
    deviceInput.touchHold('boost', false); expect(input.read().boost).toBe(false);
  } finally { input.dispose(); deviceInput.claim('keyboard'); }
});
