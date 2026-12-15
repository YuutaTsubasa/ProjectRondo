import { describe, expect, it } from 'vitest';
import { insideCity } from '../../../src/domain/city/cityPlan';

describe('insideCity', () => {
  it('finds the hillside under the upper town, a building and the main tower', () => {
    expect(insideCity(82, 20, 165)).toBe(true);
    expect(insideCity(120, 34, 120)).toBe(true);
    expect(insideCity(82, 70, 190)).toBe(true);
  });
  it('leaves open air clear: over the harbour, over the upper town and above the tower\'s top', () => {
    expect(insideCity(-90, 5, 100)).toBe(false);
    expect(insideCity(82, 40, 165)).toBe(false);
    expect(insideCity(82, 100, 190)).toBe(false);
  });
});
