import { describe, expect, it } from 'vitest';
import {
  COAST, CONTINENT_BOUNDS, CONTINENT_ROADS, LANDS, SHORE_X, coastInside, eastShoreX, TOWNS, continentHeight, continentLocation, inCore, landAt, nearestRoad, onContinent, townGround,
} from '../../src/domain/continent/continent';
import { TOWN_POST_OFFICES, townLots } from '../../src/domain/continent/towns';
import { SIGNPOSTS } from '../../src/domain/continent/signposts';
import { regionPathDistance } from '../../src/domain/region/regionLayout';
import { MEADOW_PASSES, meadowHeight } from '../../src/domain/region/meadow';
import { isRegionPositionSafe, regionHeight, regionLocation } from '../../src/domain/region/regionLayout';
import { cityTerrainHeight } from '../../src/domain/city/cityPlan';

const SEA_Y = -3.5;

describe('the continent beyond the meadow', () => {
  it('meets the meadow and the city without a step at their edges', () => {
    for (let z = -289; z <= -64; z += 5) expect(Math.abs(continentHeight(200.2, z) - meadowHeight(200, z))).toBeLessThan(.25);
    for (let x = -84; x <= 199; x += 5) expect(Math.abs(continentHeight(x, -290.2) - meadowHeight(x, -290))).toBeLessThan(.25);
    for (let z = -60; z <= 389; z += 9) expect(Math.abs(continentHeight(200.2, z) - cityTerrainHeight(200, z))).toBeLessThan(.25);
    for (let x = -140; x <= 199; x += 9) expect(Math.abs(continentHeight(x, 390.2) - cityTerrainHeight(x, 390))).toBeLessThan(.25);
  });

  it('lets the roads out through low passes in the meadow rim', () => {
    expect(meadowHeight(MEADOW_PASSES.west.x, MEADOW_PASSES.west.z)).toBeLessThan(4);
    expect(meadowHeight(MEADOW_PASSES.south.x, MEADOW_PASSES.south.z)).toBeLessThan(4);
    // The rim stands away from the passes.
    expect(meadowHeight(200, -110)).toBeGreaterThan(10);
    expect(meadowHeight(120, -290)).toBeGreaterThan(10);
  });

  it('keeps every road walkable and above the sea', () => {
    for (const road of CONTINENT_ROADS) for (let i = 1; i < road.path.length; i++) {
      const [ax, az] = road.path[i - 1], [bx, bz] = road.path[i], steps = Math.ceil(Math.hypot(bx - ax, bz - az) / 2);
      for (let k = 0; k < steps; k++) {
        const x0 = ax + (bx - ax) * k / steps, z0 = az + (bz - az) * k / steps, x1 = ax + (bx - ax) * (k + 1) / steps, z1 = az + (bz - az) * (k + 1) / steps;
        const h0 = regionHeight(x0, z0), rise = Math.abs(regionHeight(x1, z1) - h0) / Math.hypot(x1 - x0, z1 - z0);
        expect(h0, `${road.name} at ${x0.toFixed(0)},${z0.toFixed(0)}`).toBeGreaterThan(SEA_Y + 1);
        expect(Math.atan(rise) * 180 / Math.PI, `${road.name} at ${x0.toFixed(0)},${z0.toFixed(0)}`).toBeLessThan(24);
      }
    }
  });

  it('reaches every town by road from the meadow', () => {
    // Roads are a graph through shared points; walk it from the meadow's first trail points.
    const key = ([x, z]: readonly [number, number]) => `${x},${z}`, links = new Map<string, Set<string>>();
    for (const { path } of CONTINENT_ROADS) for (let i = 1; i < path.length; i++) {
      for (const [a, b] of [[path[i - 1], path[i]], [path[i], path[i - 1]]]) { if (!links.has(key(a))) links.set(key(a), new Set()); links.get(key(a))!.add(key(b)); }
    }
    const seen = new Set<string>(), queue = CONTINENT_ROADS.map(r => key(r.path[0])).filter(k => { const [x, z] = k.split(',').map(Number); return inCore(x, z); });
    while (queue.length) { const k = queue.pop()!; if (seen.has(k)) continue; seen.add(k); queue.push(...links.get(k) ?? []); }
    for (const town of TOWNS) expect(seen.has(`${town.x},${town.z}`), town.name).toBe(true);
  });

  it('stands each town on level ground above the sea, in its own region', () => {
    for (const town of TOWNS) {
      expect(townGround(town)).toBeGreaterThan(SEA_Y + 3);
      expect(landAt(town.x, town.z).id).toBe(town.land);
      for (let a = 0; a < 6.28; a += .5) for (const r of [0, .5, .85]) {
        const x = town.x + Math.sin(a) * town.radius * r, z = town.z + Math.cos(a) * town.radius * r;
        expect(Math.abs(continentHeight(x, z) - townGround(town)), `${town.name} ${a.toFixed(1)} ${r}`).toBeLessThan(.6);
      }
      expect(continentLocation(town.x, town.z)).toContain(town.name);
    }
  });

  it('gives every town houses that keep clear of each other and the roads, and one post office', () => {
    for (const town of TOWNS) {
      const lots = townLots(town);
      expect(lots.length).toBeGreaterThan(12);
      expect(lots.filter(l => l.kind === 'post')).toHaveLength(1);
      for (const [i, a] of lots.entries()) {
        expect(Math.hypot(a.x - town.x, a.z - town.z)).toBeLessThanOrEqual(town.radius);
        expect(nearestRoad(a.x, a.z).distance, `${town.name} lot ${i}`).toBeGreaterThan(5);
        for (const b of lots.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(8);
      }
      const post = TOWN_POST_OFFICES[town.id];
      expect(post.y).toBe(townGround(town));
    }
  });

  it('runs the east coast down to the sea like the meadow beach, with no mountain wall over it', () => {
    for (const z of [-300, -330, -450, -700, -880, 420, 600]) {
      // Under the sea past the meadow's own shoreline, and nowhere rising again further out.
      for (let x = CONTINENT_BOUNDS.minX; x <= -100; x += 5) expect(continentHeight(x, z), `${x},${z}`).toBeLessThan(-2);
      // South of the meadow, from the shore inland the ground only climbs: no ridge between the beach and
      // the forest.
      if (z > 0) continue;
      let last = -Infinity;
      for (let x = -90; x <= -40; x += 2) { const y = continentHeight(x, z); expect(y, `${x},${z}`).toBeGreaterThanOrEqual(last - .05); last = y; }
    }
  });

  it('puts the sea all round the land, with a coast that wanders in and out', () => {
    // Walking out from the middle of the land in any direction but the city's east, the ground goes under the
    // sea and stays there, well inside the ground that is built.
    const reach: number[] = [];
    for (let degrees = -100; degrees <= 100; degrees += 5) {
      const a = degrees * Math.PI / 180, dx = Math.cos(a), dz = Math.sin(a);
      let r = 0;
      while (continentHeight(COAST.x + dx * r, COAST.z + dz * r) > SEA_Y) r += 5;
      reach.push(r);
      const b = CONTINENT_BOUNDS, x = COAST.x + dx * (r + 60), z = COAST.z + dz * (r + 60);
      expect(x <= b.maxX && z >= b.minZ && z <= b.maxZ, `${degrees}°`).toBe(true);
      for (let out = r + 60; ; out += 10) {
        const ox = COAST.x + dx * out, oz = COAST.z + dz * out;
        if (ox > b.maxX || oz < b.minZ || oz > b.maxZ) break;
        expect(continentHeight(ox, oz), `${degrees}° at ${out} m`).toBeLessThan(SEA_Y - 2);
      }
    }
    // Not a box: the shore's distance from the middle swings by capes and bays, not only by the oval.
    const westward = reach.slice(10, 31); // -50°..50°
    expect(Math.max(...westward) - Math.min(...westward)).toBeGreaterThan(60);
    // The east shore keeps the city's and the meadow's own beach line beside them, and wanders beyond.
    for (let z = -290; z <= 390; z += 10) expect(eastShoreX(z)).toBe(-SHORE_X);
    const north = [], south = [];
    for (let z = 520; z <= 800; z += 10) north.push(eastShoreX(z));
    for (let z = -1000; z <= -420; z += 10) south.push(eastShoreX(z));
    for (const shore of [north, south]) expect(Math.max(...shore) - Math.min(...shore)).toBeGreaterThan(40);
    // The shore lies where coastInside says, give or take the beach.
    for (let degrees = -60; degrees <= 60; degrees += 20) {
      const a = degrees * Math.PI / 180, r = reach[(degrees + 100) / 5];
      expect(Math.abs(coastInside(COAST.x + Math.cos(a) * r, COAST.z + Math.sin(a) * r)), `${degrees}°`).toBeLessThan(40);
    }
  });

  it('names the regions and keeps the sea beyond the coast out of bounds', () => {
    expect(new Set(LANDS.map(l => l.name))).toEqual(new Set(['妖精之森', '火山地區', '冰原地區', '沙漠地區']));
    expect(regionLocation(300, 10, -300)).toMatch(/·/);
    expect(onContinent(0, 0)).toBe(false);
    expect(onContinent(300, 0)).toBe(true);
    const ground = (x: number, z: number) => ({ x, y: regionHeight(x, z) + 1.2, z });
    expect(isRegionPositionSafe(ground(300, -300))).toBe(true);
    expect(isRegionPositionSafe(ground(CONTINENT_BOUNDS.maxX + 50, 0))).toBe(false);
    expect(isRegionPositionSafe(ground(0, CONTINENT_BOUNDS.minZ - 50))).toBe(false);
  });

  it('stands a signpost beside the road wherever the roads part, never on it', () => {
    for (const post of SIGNPOSTS) {
      const road = Math.min(nearestRoad(post.x, post.z).distance, regionPathDistance(post.x, post.z));
      expect(road, `${post.x},${post.z}`).toBeGreaterThan(3.5);
      expect(road, `${post.x},${post.z}`).toBeLessThan(12);
      expect(post.boards.length).toBeGreaterThan(0);
      for (const town of TOWNS) for (const lot of townLots(town)) expect(Math.hypot(lot.x - post.x, lot.z - post.z), `${post.x},${post.z} by a house`).toBeGreaterThan(6);
      for (const board of post.boards) expect(board.toward.every(Number.isFinite)).toBe(true);
    }
  });
});
