import { describe, expect, it } from 'vitest';
import { EMPTY_MAIL_LOG, OFFICES, deliverParcel, joinNetwork, logParcel, officeAt, parcelPar, parcelsAt, parseMailLog, roadDistance } from '../../../src/domain/post/crossMail';
import { TOWNS } from '../../../src/domain/continent/continent';
import { townHomes, townLots, townWalkGrid } from '../../../src/domain/continent/towns';
import { planLetterRound, seededRandom } from '../../../src/domain/post/letterRound';
import { TOWN_POST_OFFICES } from '../../../src/domain/continent/towns';

describe('mail between towns', () => {
  it('has an office in the White City and one in every town, each served at its own step', () => {
    expect(OFFICES.map(o => o.id)).toEqual(['white-city', ...TOWNS.map(t => t.id)]);
    for (const o of OFFICES) expect(officeAt({ x: o.counter.x, y: o.counter.y + 1.2, z: o.counter.z })?.id).toBe(o.id);
    expect(officeAt({ x: 0, y: 50, z: 0 })).toBeUndefined();
  });

  it('measures every pair of offices by road, the same both ways, and longer than the straight line', () => {
    for (const a of OFFICES) for (const b of OFFICES) {
      const d = roadDistance(a.id, b.id);
      if (a === b) { expect(d).toBe(0); continue; }
      expect(Number.isFinite(d), `${a.id}>${b.id}`).toBe(true);
      expect(d).toBe(roadDistance(b.id, a.id));
      expect(d).toBeGreaterThanOrEqual(Math.round(Math.hypot(a.counter.x - b.counter.x, a.counter.z - b.counter.z)) - 1);
    }
  });

  it('offers parcels only to offices already on the network', () => {
    expect(parcelsAt('white-city', EMPTY_MAIL_LOG.network, seededRandom(1))).toEqual([]);
    const { log, joined } = joinNetwork(EMPTY_MAIL_LOG, 'oasis');
    expect(joined).toBe(true);
    expect(joinNetwork(log, 'oasis').joined).toBe(false);
    const offers = parcelsAt('white-city', log.network, seededRandom(1));
    expect(offers.map(p => p.to)).toEqual(['oasis']);
    expect(offers[0].par).toBe(parcelPar(offers[0].metres));
  });

  it('grades a parcel against par, pays more for a better grade and keeps each route’s best time', () => {
    const [parcel] = parcelsAt('white-city', ['white-city', 'ice-town'], seededRandom(2));
    const fast = deliverParcel(parcel, parcel.par * .9), slow = deliverParcel(parcel, parcel.par * 2);
    expect(fast.grade).toBe('S');
    expect(slow.grade).toBe('C');
    expect(fast.pay).toBeGreaterThan(slow.pay);
    const first = logParcel(EMPTY_MAIL_LOG, slow), second = logParcel(first.log, fast);
    expect(first.record).toBe(false);
    expect(second.record).toBe(true);
    expect(second.log.parcels).toBe(2);
    expect(second.log.pay).toBe(fast.pay + slow.pay);
    expect(parseMailLog(JSON.parse(JSON.stringify(second.log)))).toEqual(second.log);
  });

  it('reads a damaged book as far as it is well formed, always keeping the White City', () => {
    expect(parseMailLog(null)).toEqual(EMPTY_MAIL_LOG);
    const read = parseMailLog({ version: 1, network: ['oasis', 'nowhere'], parcels: -2, pay: 30, best: { 'oasis>white-city': 40, 'x>y': 3, 'oasis>ice-town': -1 } });
    expect(read).toEqual({ version: 1, network: ['white-city', 'oasis'], parcels: 0, pay: 30, best: { 'oasis>white-city': 40 } });
  });
});

describe('letter rounds in the towns', () => {
  it('gives every town enough houses for a round, reachable from its post office', () => {
    for (const town of TOWNS) {
      expect(townLots(town).length, town.name).toBeGreaterThan(30);
      const grid = townWalkGrid(town), office = TOWN_POST_OFFICES[town.id];
      expect(grid.nearest(office.x, office.z, 2), town.name).not.toBeNull();
      const round = planLetterRound({ homes: townHomes(town), grid, addressName: i => `${town.name} ${i + 1} 號` }, office, 5, seededRandom(7), [office]);
      expect(round, town.name).not.toBeNull();
      expect(round!.addresses).toHaveLength(5);
      expect(round!.addresses[0].name).toContain(town.name);
      expect(round!.par).toBeGreaterThan(10);
    }
  });
});
