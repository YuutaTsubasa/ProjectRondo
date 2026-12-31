import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { createLandPlants, type LandPlant } from '../../src/presentation/region/landPlants';
import { createContinentTerrain } from '../../src/presentation/region/continentTerrain';
import { TOWNS, nearestRoad } from '../../src/domain/continent/continent';
import { LINE_CLEAR, lineDistance } from '../../src/domain/railway/islandLine';
import { onDesertCourse } from '../../src/domain/minigames/desertBike';
vi.mock('@babylonjs/core/Physics/v2/physicsAggregate', () => ({ PhysicsAggregate: class { dispose() {} } }));

let engine: NullEngine, scene: Scene;
beforeEach(() => { engine = new NullEngine(); scene = new Scene(engine); });
afterEach(() => { scene.dispose(); engine.dispose(); });
const spots = (mesh: Mesh) => mesh.thinInstanceGetWorldMatrices().map(m => m.getTranslation());
const laid = () => scene.meshes.filter(m => (m as Mesh).thinInstanceCount > 0) as Mesh[];
const near = () => laid().filter(m => !m.name.includes('-far-'));

it('shapes every plant soundly, with a far lighter copy for the distance', () => {
  const { small, ...plants } = createLandPlants(scene), count = (m: Mesh) => m.getTotalIndices() / 3;
  for (const plant of Object.values(plants) as LandPlant[]) {
    expect(count(plant.far)).toBeLessThan(count(plant.near) * .62);
    expect(count(plant.near)).toBeLessThan(1200);
    // The two stand as tall and as wide, or a tree would jump as it is reached.
    const [a, b] = [plant.near, plant.far].map(m => m.getBoundingInfo().boundingBox.extendSize);
    expect(Math.abs(a.y - b.y)).toBeLessThan(a.y * .25);
  }
  for (const mesh of [...Object.values(small), ...Object.values(plants).flatMap(p => [p.near, p.far])]) {
    const positions = mesh.getVerticesData('position')!, normals = mesh.getVerticesData('normal')!, last = positions.length / 3;
    expect(positions.every(Number.isFinite)).toBe(true); expect(normals.every(Number.isFinite)).toBe(true);
    expect(mesh.getIndices()!.every(i => i < last)).toBe(true);
    expect(mesh.isVisible).toBe(false);
  }
});
it('plants nothing on the roads, in the towns, on the bikes\' course or under the railway', () => {
  const land = createContinentTerrain(scene, TOWNS[0]); land.revealAll();
  const all = near().flatMap(spots);
  expect(all.length).toBeGreaterThan(3000);
  const bad = all.filter(p => nearestRoad(p.x, p.z).distance < 3.5 || lineDistance(p.x, p.z) < LINE_CLEAR || onDesertCourse(p.x, p.z) || TOWNS.some(t => Math.hypot(p.x - t.x, p.z - t.z) < t.radius));
  expect(bad).toHaveLength(0);
}, 60_000);
it('draws whole trees near by and light ones far off, never both', () => {
  const town = TOWNS.find(t => t.id === 'fairy-village')!, land = createContinentTerrain(scene, town), kinds = () => ({ full: laid().filter(m => m.name.startsWith('continent-broadleaf-') && !m.name.includes('-far-')), light: laid().filter(m => m.name.startsWith('continent-broadleaf-far-')) });
  for (let i = 0; i < 5; i++) land.update(town.x, town.z);
  const { full, light } = kinds();
  expect(full.length).toBeGreaterThan(0); expect(light).toHaveLength(full.length);
  const on = () => full.map(m => m.isEnabled());
  full.forEach((m, i) => expect(light[i].isEnabled()).toBe(!m.isEnabled()));
  expect(on()).toContain(true);
  for (let i = 0; i < 5; i++) land.update(town.x + 500, town.z + 500);
  expect(on()).not.toContain(true); expect(light.some(m => m.isEnabled())).toBe(true);
});
it('puts the same plants in the same places every time', () => {
  const at = () => { const s = new Scene(engine), land = createContinentTerrain(s, TOWNS[0]); void land; const list = (s.meshes as Mesh[]).filter(m => m.thinInstanceCount > 0).map(m => [m.name, m.thinInstanceCount, spots(m)[0].x]); s.dispose(); return list; };
  expect(at()).toEqual(at());
});
