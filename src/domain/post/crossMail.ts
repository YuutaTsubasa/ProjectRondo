import { CONTINENT_ROADS, TOWNS, type TownId } from '../continent/continent';
import { TOWN_POST_OFFICES } from '../continent/towns';
import { POST_OFFICE, POST_OFFICE_NAME } from './postOffice';
import type { RegionPoint } from '../region/regionObjectives';

/**
 * Mail between towns. Every town has a post office; the first time the knight calls at one, its counter joins the
 * network, and from then on any office on it has parcels for the others. A parcel is carried by road at the dash:
 * the clock runs from the counter it was taken at to the counter it is for, graded against the road distance.
 */
export type OfficeId = 'white-city' | TownId;
export interface Office { readonly id: OfficeId; readonly name: string; readonly town: string; readonly counter: { readonly x: number; readonly y: number; readonly z: number } }

export const OFFICES: readonly Office[] = [
  { id: 'white-city', name: POST_OFFICE_NAME, town: '白色王城', counter: POST_OFFICE },
  ...TOWNS.map(t => ({ id: t.id, name: `${t.name}郵局`, town: t.name, counter: TOWN_POST_OFFICES[t.id] })),
];
export const officeById = (id: OfficeId): Office => OFFICES.find(o => o.id === id)!;

/** The counter is served within this many metres of its step, at its own level. */
const COUNTER_REACH = 2.4, COUNTER_HEIGHT_REACH = 1.6, CAPSULE_LIFT = 1.2;
/** The office whose counter the knight stands at, if any. */
export function officeAt(position: RegionPoint): Office | undefined {
  return OFFICES.find(o => Math.hypot(position.x - o.counter.x, position.z - o.counter.z) <= COUNTER_REACH && Math.abs(position.y - CAPSULE_LIFT - o.counter.y) <= COUNTER_HEIGHT_REACH);
}

/**
 * How far it is by road between two offices, in metres. The roads are a graph through shared points; an office
 * joins it at the nearest point of its own town, and the White City's at the meadow's two trail heads, with the
 * walk out through the city counted as a straight line made a third longer.
 */
export function roadDistance(from: OfficeId, to: OfficeId): number {
  if (from === to) return 0;
  const key = ([x, z]: readonly [number, number]) => `${x},${z}`, links = new Map<string, Map<string, number>>();
  const link = (a: string, b: string, d: number) => {
    for (const [p, q] of [[a, b], [b, a]]) { if (!links.has(p)) links.set(p, new Map()); const known = links.get(p)!.get(q); if (known === undefined || d < known) links.get(p)!.set(q, d); }
  };
  for (const { path } of CONTINENT_ROADS) for (let i = 1; i < path.length; i++) link(key(path[i - 1]), key(path[i]), Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
  const CITY_WALK = 1.35;
  for (const office of OFFICES) {
    const node = `office:${office.id}`;
    if (office.id === 'white-city') {
      for (const { path } of CONTINENT_ROADS.slice(0, 2)) link(node, key(path[0]), Math.hypot(path[0][0] - office.counter.x, path[0][1] - office.counter.z) * CITY_WALK);
    } else {
      const town = TOWNS.find(t => t.id === office.id)!;
      link(node, key([town.x, town.z]), Math.hypot(town.x - office.counter.x, town.z - office.counter.z));
    }
  }
  // Dijkstra over a graph of a few dozen points.
  const distance = new Map<string, number>([[`office:${from}`, 0]]), done = new Set<string>();
  for (;;) {
    let next: string | undefined, best = Infinity;
    for (const [node, d] of distance) if (!done.has(node) && d < best) { best = d; next = node; }
    if (next === undefined) return Infinity;
    if (next === `office:${to}`) return Math.round(best);
    done.add(next);
    for (const [other, d] of links.get(next) ?? []) if (best + d < (distance.get(other) ?? Infinity)) distance.set(other, best + d);
  }
}

/** The dash's top speed, metres a second (MovementConstants.dashSpeed); par allows for bends and the odd stop. */
export const PARCEL_SPEED = 24;
const PAR_SLACK = 1.3, PAR_EXTRA = 12;
export const parcelPar = (metres: number) => Math.round(metres / PARCEL_SPEED * PAR_SLACK + PAR_EXTRA);
export type ParcelGrade = 'S' | 'A' | 'B' | 'C';
const GRADES: readonly (readonly [ParcelGrade, number])[] = [['S', 1], ['A', 1.2], ['B', 1.5]];
export const parcelGrade = (seconds: number, par: number): ParcelGrade => GRADES.find(([, limit]) => seconds <= par * limit)?.[0] ?? 'C';
const GRADE_PAY: Record<ParcelGrade, number> = { S: 1.5, A: 1.25, B: 1, C: .8 };
/** Postage for a parcel: a fee and a rate per hundred metres of road, times the grade's share. */
export const parcelPay = (metres: number, grade: ParcelGrade) => Math.round((40 + metres / 100 * 12) * GRADE_PAY[grade]);

/** What a parcel says on its label: who it is for and from where. */
const SENDERS: readonly string[] = ['老裁縫', '麵包師傅', '鐵匠學徒', '花店姊妹', '圖書館員', '旅店老闆', '牧羊少年', '鐘樓守衛', '藥草婆婆', '吟遊詩人'];
const GOODS: readonly string[] = ['一封長信', '一盒點心', '新做的手套', '一包種子', '一本借來的書', '修好的懷錶', '一瓶果醬', '一卷樂譜'];

export interface Parcel {
  readonly from: OfficeId; readonly to: OfficeId;
  readonly sender: string; readonly goods: string;
  readonly metres: number; readonly par: number;
}
/** A parcel for every other office already on the network, picked with `random` for what it is. */
export function parcelsAt(from: OfficeId, network: readonly OfficeId[], random: () => number): Parcel[] {
  return OFFICES.filter(o => o.id !== from && network.includes(o.id)).map(o => {
    const metres = roadDistance(from, o.id);
    return { from, to: o.id, sender: SENDERS[Math.floor(random() * SENDERS.length)], goods: GOODS[Math.floor(random() * GOODS.length)], metres, par: parcelPar(metres) };
  });
}
export interface ParcelResult { readonly parcel: Parcel; readonly seconds: number; readonly grade: ParcelGrade; readonly pay: number }
export function deliverParcel(parcel: Parcel, seconds: number): ParcelResult {
  const grade = parcelGrade(seconds, parcel.par);
  return { parcel, seconds, grade, pay: parcelPay(parcel.metres, grade) };
}

/** The network and the mail book: offices joined, parcels carried, postage earned, and each route's best time. */
export interface MailLog {
  readonly version: 1;
  readonly network: readonly OfficeId[];
  readonly parcels: number;
  readonly pay: number;
  /** Fastest seconds per route, keyed `from>to`. */
  readonly best: Readonly<Record<string, number>>;
}
/** The White City's office is on the network from the start: it is where the post began. */
export const EMPTY_MAIL_LOG: MailLog = { version: 1, network: ['white-city'], parcels: 0, pay: 0, best: {} };
export const routeKey = (from: OfficeId, to: OfficeId) => `${from}>${to}`;
/** Calling at an office joins it to the network; the result says whether it was new. */
export function joinNetwork(log: MailLog, id: OfficeId): { log: MailLog; joined: boolean } {
  if (log.network.includes(id)) return { log, joined: false };
  return { log: { ...log, network: OFFICES.map(o => o.id).filter(o => o === id || log.network.includes(o)) }, joined: true };
}
export function logParcel(log: MailLog, result: ParcelResult): { log: MailLog; record: boolean } {
  const key = routeKey(result.parcel.from, result.parcel.to), previous = log.best[key], record = previous === undefined || result.seconds < previous;
  return { log: { ...log, parcels: log.parcels + 1, pay: log.pay + result.pay, best: record ? { ...log.best, [key]: result.seconds } : log.best }, record: record && previous !== undefined };
}
const IDS = new Set<string>(OFFICES.map(o => o.id));
/** Reads a stored book, keeping what is well formed. */
export function parseMailLog(value: unknown): MailLog {
  if (!value || typeof value !== 'object' || (value as { version?: unknown }).version !== 1) return EMPTY_MAIL_LOG;
  const raw = value as Partial<Record<keyof MailLog, unknown>>;
  const network = Array.isArray(raw.network) ? OFFICES.map(o => o.id).filter(id => id === 'white-city' || (raw.network as unknown[]).includes(id)) : EMPTY_MAIL_LOG.network;
  const count = (v: unknown) => Number.isInteger(v) && (v as number) >= 0 ? v as number : 0;
  const best: Record<string, number> = {};
  if (raw.best && typeof raw.best === 'object') for (const [k, v] of Object.entries(raw.best as Record<string, unknown>)) {
    const [a, b] = k.split('>');
    if (IDS.has(a) && IDS.has(b) && typeof v === 'number' && Number.isFinite(v) && v > 0) best[k] = v;
  }
  return { version: 1, network, parcels: count(raw.parcels), pay: count(raw.pay), best };
}
