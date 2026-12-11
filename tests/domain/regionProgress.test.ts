import { expect, it } from 'vitest';
import { REGION_VISTAS, completeRegionExpedition, createRegionProgress, discoverRegionSite, validateRegionProgress } from '../../src/domain/region/regionProgress';

it('records each expedition once, in any order', () => {
  const initial = createRegionProgress(), both = completeRegionExpedition(completeRegionExpedition(initial, 'palace'), 'course');
  expect(both.completedExpeditions).toEqual(['palace', 'course']);
  expect(completeRegionExpedition(both, 'course')).toBe(both);
  expect(initial.completedExpeditions).toEqual([]);
});

it('records each known vista once', () => {
  const initial = createRegionProgress();
  expect(discoverRegionSite(initial, 'unknown')).toBe(initial);
  const all = REGION_VISTAS.reduce((progress, id) => discoverRegionSite(progress, id), initial);
  expect(all.discoveries).toEqual(REGION_VISTAS);
  expect(discoverRegionSite(all, 'ridge')).toBe(all);
  expect(validateRegionProgress(JSON.parse(JSON.stringify(all)))).toEqual(all);
});

it.each(['arrival', 'relay-report', 'complete'])('keeps the records of a save from the removed story (%s)', chapter => {
  const records = { version: 1, discoveries: ['ridge'], completedExpeditions: ['course'] };
  expect(validateRegionProgress({ ...records, chapter })).toEqual(records);
});

it.each([
  { version: 2 }, { version: '1' }, { discoveries: null }, { discoveries: ['ridge', 'ridge'] }, { discoveries: ['elsewhere'] },
  { discoveries: [1] }, { completedExpeditions: 'course' }, { completedExpeditions: ['course', 'course'] }, { completedExpeditions: ['tower'] },
])('rejects unsupported save fields %j', fields => {
  expect(validateRegionProgress({ ...createRegionProgress(), ...fields })).toBeNull();
});
it.each([[null], [[]], [true], [42], ['arrival'], [{}]])('rejects %j', value => { expect(validateRegionProgress(value)).toBeNull(); });
