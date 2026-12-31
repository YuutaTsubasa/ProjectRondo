import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { createContinentTerrain } from '../../src/presentation/region/continentTerrain';
import { TOWNS } from '../../src/domain/continent/continent';
import { BUTTES } from '../../src/domain/continent/landmarks';
const bodies = vi.hoisted(() => ({ made: 0 }));
vi.mock('@babylonjs/core/Physics/v2/physicsAggregate', () => ({ PhysicsAggregate: class { constructor() { bodies.made++; } dispose() {} } }));

let engine: NullEngine, scene: Scene;
// Every look at the clock is a millisecond later, so a frame's few milliseconds are a few steps.
beforeEach(() => { let t = 0; vi.spyOn(performance, 'now').mockImplementation(() => t++); bodies.made = 0; engine = new NullEngine(); scene = new Scene(engine); });
afterEach(() => { scene.dispose(); engine.dispose(); vi.restoreAllMocks(); });
const tiles = () => scene.meshes.filter(m => m.name.startsWith('continent-ground-'));
const town = TOWNS.find(t => t.id === 'oasis')!, far = TOWNS.find(t => t.id === 'fairy-village')!;

it('has solid ground round the player at once and builds the rest over many frames', () => {
  const land = createContinentTerrain(scene, town), first = tiles().length;
  expect(first).toBeGreaterThan(0); expect(bodies.made - BUTTES.length).toBe(first); expect(first).toBeLessThan(land.chunkCount / 2);
  land.update(town.x, town.z); expect(tiles()).toHaveLength(first);
  let frames = 1;
  while (tiles().length === first && frames < 500) { land.update(town.x, town.z); frames++; }
  expect(tiles()).toHaveLength(first + 1);
  expect(frames).toBeGreaterThan(10);
});
it('finishes the ground a player suddenly stands on in that very frame, half built or not', () => {
  const land = createContinentTerrain(scene, town);
  for (let i = 0; i < 5; i++) land.update(town.x, town.z);
  const made = bodies.made;
  land.update(far.x, far.z);
  expect(bodies.made).toBeGreaterThan(made);
  const under = tiles().some(m => { const b = m.getBoundingInfo().boundingBox; return b.minimumWorld.x <= far.x && b.maximumWorld.x >= far.x && b.minimumWorld.z <= far.z && b.maximumWorld.z >= far.z; });
  expect(under).toBe(true);
});
it('builds each piece once when everything is shown', () => {
  const land = createContinentTerrain(scene, town);
  for (let i = 0; i < 5; i++) land.update(town.x, town.z);
  land.revealAll();
  expect(tiles()).toHaveLength(land.chunkCount); expect(new Set(tiles().map(m => m.name)).size).toBe(land.chunkCount);
}, 30_000);
