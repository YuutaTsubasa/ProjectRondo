import type { StageId } from '../stage/stageIds';

/**
 * A high-speed stage is one centreline, with everything placed by distance along it (`s`, metres), offset to the right of
 * it (`d`) and height above it. Sizes follow the movement in `speedRun.ts`: a running jump covers about 26 m.
 */
/** `turn` is degrees to the right, `climb` metres; both ease in and out over the section. */
export interface Section { readonly length: number; readonly turn?: number; readonly climb?: number }
export interface RoutePoint { readonly x: number; readonly y: number; readonly z: number; readonly heading: number; readonly slope: number }
export interface Road { readonly from: number; readonly to: number; readonly half: number }
export interface Rail { readonly from: number; readonly to: number; readonly d: number }
/** Something to avoid between `lo` and `hi` metres above the route. A `sweep` slides from side to side that far. */
export interface Obstacle { readonly kind: 'pillar' | 'low' | 'high' | 'spike'; readonly s: number; readonly d: number; readonly half: number; readonly lo: number; readonly hi: number; readonly sweep?: number }
/** Guards stand on the road; crystals hang over a gap. Both can be homed on. */
export interface Target { readonly kind: 'guard' | 'crystal'; readonly s: number; readonly d: number; readonly y: number }
/** A spring throws the knight on along the route: `up` and `forward` are the speeds it gives. */
export interface Spring { readonly s: number; readonly half: number; readonly up: number; readonly forward: number }
export interface Pad { readonly s: number; readonly half: number }
export interface Coin { readonly s: number; readonly d: number; readonly y: number }
export interface Checkpoint { readonly s: number; readonly label: string }
export type Move = 'run' | 'boost' | 'dodge' | 'jump' | 'slide' | 'smash' | 'homing' | 'rail';
/** Where a stage is set: the white city's marble causeways, the meadow outside the south gate, or the sea cliffs and beach. */
export type SpeedTheme = 'city' | 'meadow' | 'coast';
/** The courses outside the city, which the world map and the stage list do not place yet. */
export const OUTDOOR_COURSE_IDS = ['course-2-1', 'course-2-2', 'course-2-3', 'course-2-4', 'course-2-5'] as const;
export type OutdoorCourseId = typeof OUTDOOR_COURSE_IDS[number];

export interface SpeedLayout {
  readonly startY: number; readonly sections: readonly Section[];
  readonly roads: readonly Road[]; readonly rails: readonly Rail[]; readonly obstacles: readonly Obstacle[]; readonly targets: readonly Target[];
  readonly springs: readonly Spring[]; readonly pads: readonly Pad[]; readonly coins: readonly Coin[]; readonly checkpoints: readonly Checkpoint[];
}
export interface SpeedStageText {
  readonly id: StageId | OutdoorCourseId; readonly number: string; readonly title: string; readonly subtitle: string;
  readonly description: string; readonly objective: string; readonly tip: string;
  readonly times: readonly [number, number, number, number];
  /** A stretch of the route that goes all the way round a great tower. */
  readonly circled?: readonly [from: number, to: number];
  /** Left out for the white city. */
  readonly theme?: SpeedTheme;
}
export interface SpeedStage extends SpeedStageText, Omit<SpeedLayout, 'startY' | 'sections'> {
  readonly length: number; readonly goal: number; readonly guards: number; readonly theme: SpeedTheme;
  /** One per move, at the place the stage first needs it. */
  readonly hints: readonly { readonly s: number; readonly move: Move }[];
  at(s: number): RoutePoint;
  /** World position of a route coordinate. The world is right-handed, so facing +Z the right-hand side is -X. */
  position(s: number, d: number, y: number): { x: number; y: number; z: number };
  roadAt(s: number): Road | undefined;
  /** Half-width of the road at `s`, or of the next one while crossing a gap. */
  laneHalf(s: number): number;
}

export const pillar = (s: number, d: number, sweep?: number): Obstacle => ({ kind: 'pillar', s, d, half: 1.9, lo: 0, hi: 4, sweep });
/** Jump over it. */
export const low = (s: number, half = 7): Obstacle => ({ kind: 'low', s, d: 0, half, lo: 0, hi: 1 });
/** Slide under it. */
export const high = (s: number, half = 7): Obstacle => ({ kind: 'high', s, d: 0, half, lo: 1.15, hi: 3.1 });
export const spike = (s: number, d: number): Obstacle => ({ kind: 'spike', s, d, half: 1, lo: 0, hi: 1.1 });
export const guard = (s: number, d: number): Target => ({ kind: 'guard', s, d, y: 1 });
export const crystal = (s: number, d: number): Target => ({ kind: 'crystal', s, d, y: 3.4 });
export const coins = (from: number, count: number, d: number, to = d): Coin[] => Array.from({ length: count }, (_, i) => ({ s: from + i * 6, d: d + (to - d) * i / Math.max(1, count - 1), y: 1 }));
export const railSet = (from: number, to: number): Rail[] => [-4, 0, 4].map(d => ({ from, to, d }));
export const spring = (s: number, half: number): Spring => ({ s, half, up: 38, forward: 36 });
export const obstacleOffset = (o: Obstacle, time: number): number => o.d + (o.sweep ? o.sweep * Math.sin(time * 1.5) : 0);

function sampleRoute({ startY, sections }: SpeedLayout): RoutePoint[] {
  const samples: RoutePoint[] = [];
  let x = 0, z = 0, heading = 0, y = startY;
  for (const { length, turn = 0, climb = 0 } of sections) {
    const h0 = heading, y0 = y;
    for (let i = 0; i < length; i++) {
      const t = i / length, ease = t * t * (3 - 2 * t);
      heading = h0 - turn * Math.PI / 180 * ease; y = y0 + climb * ease;
      samples.push({ x, y, z, heading, slope: climb * 6 * t * (1 - t) / length });
      x += Math.sin(heading); z += Math.cos(heading);
    }
    heading = h0 - turn * Math.PI / 180; y = y0 + climb;
  }
  samples.push({ x, y, z, heading, slope: 0 });
  return samples;
}

/** Keeps the id's own type, so a list of city courses is known to hold only stage ids. */
export function createSpeedStage<T extends SpeedStageText>(text: T, layout: SpeedLayout): SpeedStage & Pick<T, 'id'> {
  const samples = sampleRoute(layout), length = samples.length - 1, { roads, rails, obstacles, targets, springs } = layout;
  const at = (s: number): RoutePoint => {
    const on = Math.max(0, Math.min(length, s)), i = Math.min(length - 1, Math.floor(on)), t = on - i, a = samples[i], b = samples[i + 1];
    const mix = (p: number, q: number) => p + (q - p) * t;
    return { x: mix(a.x, b.x), y: mix(a.y, b.y), z: mix(a.z, b.z), heading: mix(a.heading, b.heading), slope: mix(a.slope, b.slope) };
  };
  const first = (move: Move, items: readonly { readonly s: number }[], ahead = 55) => items.length ? [{ move, s: Math.min(...items.map(item => item.s)) - ahead }] : [];
  const gaps = roads.slice(0, -1).filter((r, i) => roads[i + 1].from - r.to < 40 && !springs.some(p => Math.abs(p.s - r.to) < 10)).map(r => ({ s: r.to }));
  return {
    ...text, theme: text.theme ?? 'city', length, goal: length - 70, guards: targets.filter(t => t.kind === 'guard').length,
    roads, rails, obstacles, targets, springs, pads: layout.pads, coins: layout.coins, checkpoints: layout.checkpoints,
    hints: [
      { move: 'run' as const, s: 0 }, { move: 'boost' as const, s: 80 }, ...first('dodge', obstacles.filter(o => o.kind === 'pillar')),
      ...first('jump', [...obstacles.filter(o => o.kind === 'low'), ...gaps]), ...first('slide', obstacles.filter(o => o.kind === 'high')),
      ...first('smash', targets.filter(t => t.kind === 'guard')), ...first('homing', targets.filter(t => t.kind === 'crystal'), 74), ...first('rail', rails.map(r => ({ s: r.from })), 38),
    ].sort((a, b) => a.s - b.s),
    at,
    position(s, d, y) { const p = at(s); return { x: p.x - Math.cos(p.heading) * d, y, z: p.z + Math.sin(p.heading) * d }; },
    roadAt: s => roads.find(r => s >= r.from && s <= r.to),
    laneHalf: s => (roads.find(r => s <= r.to) ?? roads[roads.length - 1]).half,
  };
}

/** A stretch of a stage. Distances inside it are from its own start; a road keeps its half-width until a piece changes it. */
export interface Piece extends Section {
  /** `halfAfter` takes over past this piece's gap: a road only changes width across one. */
  readonly half?: number; readonly halfAfter?: number; readonly gap?: readonly [from: number, to: number];
  /** Rails in place of a road. Neighbouring rail pieces join up. */
  readonly rails?: true;
  readonly pillars?: readonly (readonly [at: number, d: number, sweep?: number])[];
  readonly low?: readonly number[]; readonly high?: readonly number[]; readonly spikes?: readonly (readonly [at: number, d: number])[];
  readonly guards?: readonly (readonly [at: number, d: number])[]; readonly crystals?: readonly (readonly [at: number, d: number])[];
  readonly coins?: readonly (readonly [at: number, count: number, d: number, to?: number])[];
  readonly pad?: number; readonly spring?: number; readonly checkpoint?: readonly [at: number, label: string];
}
/** A chain of crystals over open air, 17 m apart, which one homing dash and its bounce carry between. */
export const crossing = (offsets: readonly number[], section: Omit<Section, 'length'> = {}): Piece => {
  const length = 25 + 17 * (offsets.length - 1);
  return { ...section, length, gap: [0, length], crystals: offsets.map((d, i) => [14 + 17 * i, d] as const) };
};
/** A spring at the end of the road, up to the next one 14 m higher. */
export const springUp: Piece = { length: 50, climb: 14, gap: [4, 38], spring: 0 };

export function layOut(startY: number, pieces: readonly Piece[]): SpeedLayout {
  const roads: Road[] = [], rails: Rail[] = [], obstacles: Obstacle[] = [], targets: Target[] = [], springs: Spring[] = [], pads: Pad[] = [], picked: Coin[] = [], checkpoints: Checkpoint[] = [];
  let start = 0, half = 7, railsFrom: number | null = null;
  const road = (from: number, to: number) => {
    const last = roads.at(-1);
    if (to <= from) return;
    if (last?.to === from && last.half === half) roads[roads.length - 1] = { ...last, to };
    else roads.push({ from, to, half });
  };
  for (const p of pieces) {
    const s = (at: number) => start + at;
    half = p.half ?? half;
    if (p.spring !== undefined) springs.push(spring(s(p.spring), half));
    if (p.rails) railsFrom ??= start;
    else {
      // Rails start under the end of the road before them and stop 14 m short of the next.
      if (railsFrom !== null) { rails.push(...railSet(railsFrom - 4, start - 14)); railsFrom = null; }
      road(start, s(p.gap?.[0] ?? p.length));
      half = p.halfAfter ?? half;
      if (p.gap) road(s(p.gap[1]), s(p.length));
    }
    obstacles.push(
      ...(p.pillars ?? []).map(([at, d, sweep]) => pillar(s(at), d, sweep)), ...(p.low ?? []).map(at => low(s(at), half)),
      ...(p.high ?? []).map(at => high(s(at), half)), ...(p.spikes ?? []).map(([at, d]) => spike(s(at), d)),
    );
    targets.push(...(p.guards ?? []).map(([at, d]) => guard(s(at), d)), ...(p.crystals ?? []).map(([at, d]) => crystal(s(at), d)));
    picked.push(...(p.coins ?? []).flatMap(([at, count, d, to]) => coins(s(at), count, d, to)));
    if (p.pad !== undefined) pads.push({ s: s(p.pad), half });
    if (p.checkpoint) checkpoints.push({ s: s(p.checkpoint[0]), label: p.checkpoint[1] });
    start += p.length;
  }
  return { startY, sections: pieces, roads, rails, obstacles, targets, springs, pads, coins: picked, checkpoints };
}
