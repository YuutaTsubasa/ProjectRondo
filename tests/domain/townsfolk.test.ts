import { describe, expect, it } from 'vitest';
import { createWalkGrid } from '../../src/domain/city/cityWalks';
import { createTownsfolk, type Spot } from '../../src/domain/city/townsfolk';

/** A repeatable stand-in for Math.random. */
const seeded = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

describe('townsfolk', () => {
  const grid = createWalkGrid();
  const homes = [{ x: -3, z: 60, yaw: Math.PI, y: grid.heightAt(-3, 60) ?? 0 }, { x: -20, z: 40 }, { x: 0, z: -20 }, { x: -41, z: 90 }];
  const spots: Spot[] = [{ kind: 'seat', approach: [-5, 45], x: -5, z: 44, lift: 0, yaw: 0 }, { kind: 'stall', approach: [-2, -25], x: -2, z: -26, lift: 0, yaw: Math.PI }];

  it('houses two to eight people each', () => {
    const folk = createTownsfolk(grid, homes, spots, seeded(1));
    expect(folk.people).toBeGreaterThanOrEqual(8);
    expect(folk.people).toBeLessThanOrEqual(32);
  });

  it('sends people out, keeps them on walkable ground and brings them home', () => {
    const folk = createTownsfolk(grid, homes, spots, seeded(2));
    folk.warm(300);
    expect(folk.outside()).toBeGreaterThan(0);
    const seen = new Set<number>(), poses = new Set<string>();
    let wentIn = 0;
    for (let t = 0; t < 1800; t++) {
      const before = new Set([...folk.walkers].map(w => w.id));
      folk.update(.5);
      for (const w of folk.walkers) {
        seen.add(w.id); poses.add(w.pose);
        // Only in the doorway, half seen, are they off the street.
        if (w.pose === 'walk' && w.fade === 1) expect(grid.heightAt(w.x, w.z)).not.toBeNull();
      }
      for (const id of before) if (![...folk.walkers].some(w => w.id === id)) wentIn++;
    }
    expect(seen.size).toBeGreaterThan(4);
    expect(wentIn).toBeGreaterThan(4);
    expect(poses).toEqual(new Set(['walk', 'sit', 'stand']));
  });

  it('fades in and out through the door, and sits down and gets up gradually', () => {
    const folk = createTownsfolk(grid, homes, spots, seeded(3));
    const fades = new Set<number>(), seats = new Set<number>();
    const last = new Map<number, { x: number; z: number; fade: number }>();
    for (let t = 0; t < 6000; t++) {
      folk.update(.1);
      for (const w of folk.walkers) {
        fades.add(Math.round(w.fade * 4)); if (w.pose === 'sit') seats.add(Math.round(w.seat * 4));
        // Nobody jumps: a step is at most a fast walk.
        const before = last.get(w.id);
        if (before) expect(Math.hypot(w.x - before.x, w.z - before.z)).toBeLessThan(.2);
        last.set(w.id, { x: w.x, z: w.z, fade: w.fade });
      }
      // Whoever went in was out of sight first.
      for (const [id, { fade }] of last) if (![...folk.walkers].some(w => w.id === id)) { expect(fade).toBeLessThan(.2); last.delete(id); }
    }
    expect(fades).toEqual(new Set([0, 1, 2, 3, 4]));
    expect(seats).toEqual(new Set([0, 1, 2, 3, 4]));
  });

  it('keeps people apart: one to a place, and walkers step round each other', () => {
    // A crowded street: many houses along it, one stall with its two places. Without stepping aside about 1.3% of
    // pairs come within 0.45 m of each other; with it about 0.25%, mostly people of one house at their door.
    const street = Array.from({ length: 12 }, (_, i) => ({ x: -2 + (i % 2) * 4, z: -30 + i * 2 }));
    const stall: Spot[] = [-.8, .8].map(u => ({ kind: 'stall', approach: [u * 1.4, -26.4], x: u, z: -27.5, lift: 0, yaw: Math.PI }));
    const folk = createTownsfolk(grid, street, stall, seeded(4));
    folk.warm(200);
    let close = 0, pairs = 0;
    for (let t = 0; t < 3000; t++) {
      folk.update(.1);
      const out = [...folk.walkers].filter(w => w.fade === 1);
      for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) {
        const a = out[i], b = out[j], d = Math.hypot(a.x - b.x, a.z - b.z);
        // Nobody stands or sits where someone else is.
        if (a.pose !== 'walk' && b.pose !== 'walk') expect(d).toBeGreaterThan(.5);
        pairs++; if (d < .45) close++;
      }
    }
    expect(pairs).toBeGreaterThan(1000);
    expect(close / pairs).toBeLessThan(.004);
  });
});
