import { expect, it } from 'vitest';
import { REGION_EXPEDITIONS, REGION_VISTAS, completeRegionExpedition, completedRegionExpeditions, createRegionProgress, discoverRegionSite, isRegionExpedition, regionExpeditionDone, validateRegionProgress } from '../../src/domain/region/regionProgress';

it('records the main stage once, beside the skyway and aqueduct an older save finished', () => {
  expect(REGION_EXPEDITIONS).toEqual(['town-1']);
  expect(['town-1', 'course', 'palace', 'course-2'].filter(isRegionExpedition)).toEqual(['town-1']);
  const initial = createRegionProgress(), done = completeRegionExpedition(initial, 'town-1');
  expect(done.completedExpeditions).toEqual(['town-1']);
  expect(completeRegionExpedition(done, 'town-1')).toBe(done);
  expect(initial.completedExpeditions).toEqual([]);
  const older = validateRegionProgress({ version: 1, discoveries: [], completedExpeditions: ['course', 'palace'] })!;
  expect(completedRegionExpeditions(older)).toBe(0);
  expect(regionExpeditionDone(older, 'course')).toBe(true);
  const both = completeRegionExpedition(older, 'town-1');
  expect(both.completedExpeditions).toEqual(['course', 'palace', 'town-1']);
  expect(completedRegionExpeditions(both)).toBe(1);
  expect(validateRegionProgress(JSON.parse(JSON.stringify(both)))).toEqual(both);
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
  { discoveries: [1] }, { completedExpeditions: 'course' }, { completedExpeditions: ['course', 'course'] }, { completedExpeditions: ['tower'] }, { completedExpeditions: ['course-2'] }, { completedExpeditions: ['town-1', 'town-1'] },
])('rejects unsupported save fields %j', fields => {
  expect(validateRegionProgress({ ...createRegionProgress(), ...fields })).toBeNull();
});
it.each([[null], [[]], [true], [42], ['arrival'], [{}]])('rejects %j', value => { expect(validateRegionProgress(value)).toBeNull(); });
