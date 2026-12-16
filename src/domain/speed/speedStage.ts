import type { StageId } from '../stage/stageIds';

/**
 * A high-speed stage is one centreline, with everything placed by distance along it (`s`, metres), offset to the right of
 * it (`d`) and height above it. Sizes follow the movement in `speedRun.ts`: a running jump covers about 26 m.
 */
/**
 * `turn` is degrees to the right, `climb` metres; both ease in and out over the section. A `steady` section turns at
 * an even rate instead, so a run of them draws one true circle (as round a tower).
 */
export interface Section { readonly length: number; readonly turn?: number; readonly climb?: number; readonly steady?: true }
export interface RoutePoint { readonly x: number; readonly y: number; readonly z: number; readonly heading: number; readonly slope: number }
export interface Road { readonly from: number; readonly to: number; readonly half: number }
export interface Rail { readonly from: number; readonly to: number; readonly d: number }
/** Something to avoid between `lo` and `hi` metres above the route. A `sweep` slides from side to side that far. */
export interface Obstacle { readonly kind: 'pillar' | 'low' | 'high' | 'spike'; readonly s: number; readonly d: number; readonly half: number; readonly lo: number; readonly hi: number; readonly sweep?: number }
/** Guards stand on the road; crystals hang over a gap; bells hang over the road before a bell gate. All can be homed on. */
export interface Target { readonly kind: 'guard' | 'crystal' | 'bell'; readonly s: number; readonly d: number; readonly y: number }
/** A spring throws the knight on along the route: `up` and `forward` are the speeds it gives. */
export interface Spring { readonly s: number; readonly half: number; readonly up: number; readonly forward: number }
export interface Pad { readonly s: number; readonly half: number }
/**
 * A portcullis across the road. A `lock` gate stays down until every guard it names is beaten; a `drop` gate falls and
 * rises on a clock (`GATE`), `phase` seconds into it at the start. A drop gate never comes lower than `GATE.low`, so
 * a slide always goes under it at full speed: it asks for the slide, never for a wait.
 *
 * The two puzzles are gates too. A `bell` gate stays down until every bell it names (in `guards`) is rung; one that is
 * waited at for `BELL_WAIT` seconds rings its bells by itself, so a missed bell costs time and never the run. A `wave`
 * gate keeps a drop gate's clock but shuts to the road: a row of them rises one after another (`WAVE_SPEED`), and the
 * knight who sets off as the first rises runs through them all, while one who does not waits at each.
 */
export interface Gate { readonly kind: 'lock' | 'drop' | 'bell' | 'wave'; readonly s: number; readonly half: number; readonly guards: readonly number[]; readonly phase: number }
/** A drop gate's clock, seconds: up, falling, down, rising. `top` and `low` are the heights of its bars' foot, up and down. */
export const GATE = { up: 1.9, fall: .45, down: 1.5, rise: .65, top: 4.2, low: 1.05 } as const;
const GATE_PERIOD = GATE.up + GATE.fall + GATE.down + GATE.rise;
/** Seconds held at a closed bell gate before its bells ring by themselves. */
export const BELL_WAIT = 3;
/** Metres a second the opening runs along a row of wave gates: a little under a full boost, so a boost keeps up with it. */
export const WAVE_SPEED = 60;
/** How high the foot of the gate's bars is at `time`, metres above the road. */
export function gateFoot(gate: Gate, time: number, down: ReadonlySet<number>): number {
  if (gate.kind === 'lock' || gate.kind === 'bell') return gate.guards.every(i => down.has(i)) ? GATE.top : 0;
  const low = gate.kind === 'wave' ? 0 : GATE.low;
  let t = ((time + gate.phase) % GATE_PERIOD + GATE_PERIOD) % GATE_PERIOD;
  if (t < GATE.up) return GATE.top;
  if ((t -= GATE.up) < GATE.fall) return GATE.top - (GATE.top - low) * t / GATE.fall;
  if ((t -= GATE.fall) < GATE.down) return low;
  return low + (GATE.top - low) * (t - GATE.down) / GATE.rise;
}
export interface Coin { readonly s: number; readonly d: number; readonly y: number }
export interface Checkpoint { readonly s: number; readonly label: string }
export type Move = 'run' | 'boost' | 'dodge' | 'jump' | 'slide' | 'smash' | 'homing' | 'rail' | 'lock' | 'drop' | 'bell' | 'wave';
/**
 * Where a stage is set: the white city's marble causeways, the meadow outside the south gate, the sea cliffs and beach,
 * or a dream of the white city (`dream`): its streets, harbour, cliffs and tower, laid out along the route.
 */
export type SpeedTheme = 'city' | 'meadow' | 'coast' | 'dream';
/** What a dream stage shows from a distance along its route on: streets lined with houses, a harbour, cliffs, a tower. */
export type DreamScene = 'street' | 'harbour' | 'cliff' | 'tower';
/** A stretch played side-on: the camera stands to the right of the route and the knight keeps to its centre line. */
export interface Side { readonly from: number; readonly to: number }
/** The courses outside the city, which the world map and the stage list do not place yet. */
export const OUTDOOR_COURSE_IDS = ['course-2-1', 'course-2-2', 'course-2-3', 'course-2-4', 'course-2-5'] as const;
export type OutdoorCourseId = typeof OUTDOOR_COURSE_IDS[number];

export interface SpeedLayout {
  readonly startY: number; readonly sections: readonly Section[];
  readonly roads: readonly Road[]; readonly rails: readonly Rail[]; readonly obstacles: readonly Obstacle[]; readonly targets: readonly Target[];
  readonly springs: readonly Spring[]; readonly pads: readonly Pad[]; readonly coins: readonly Coin[]; readonly checkpoints: readonly Checkpoint[];
  readonly sides?: readonly Side[];
  readonly gates?: readonly Gate[];
  /** The route every metre, when it is drawn through given points rather than built from `sections`. */
  readonly samples?: readonly RoutePoint[];
}
export interface SpeedStageText {
  readonly id: StageId | OutdoorCourseId; readonly number: string; readonly title: string; readonly subtitle: string;
  readonly description: string; readonly objective: string; readonly tip: string;
  readonly times: readonly [number, number, number, number];
  /** A stretch of the route that goes all the way round a great tower. */
  readonly circled?: readonly [from: number, to: number];
  /** Left out for the white city. */
  readonly theme?: SpeedTheme;
  /** In a dream, where each of its scenes begins, in order along the route. */
  readonly scenes?: readonly (readonly [from: number, scene: DreamScene])[];
}
export interface SpeedStage extends SpeedStageText, Omit<SpeedLayout, 'startY' | 'sections' | 'samples' | 'sides' | 'gates'> {
  readonly length: number; readonly goal: number; readonly guards: number; readonly theme: SpeedTheme;
  readonly sides: readonly Side[]; readonly gates: readonly Gate[];
  /** Whether `s` is in a side-on stretch. */
  side(s: number): boolean;
  /** One per move, at the place the stage first needs it. */
  readonly hints: readonly { readonly s: number; readonly move: Move }[];
  at(s: number): RoutePoint;
  /** World position of a route coordinate. The world is right-handed, so facing +Z the right-hand side is -X. */
  position(s: number, d: number, y: number): { x: number; y: number; z: number };
  roadAt(s: number): Road | undefined;
  /** Half-width of the road at `s`, or of the next one while crossing a gap. */
  laneHalf(s: number): number;
  /**
   * The highest ground at or below `ceiling` at a world point, besides the route's own roads: in the real city, its
   * streets, terraces and decks, which a fall into a gap lands on. Null where there is none, as over the sea.
   */
  floor(x: number, z: number, ceiling: number): number | null;
  /**
   * A road of the route under the point (s, d), between heights `top` and `bottom`, on another part of the route:
   * where a fall from one turn of a climb lands on the turn below. The highest such place, or null.
   */
  roadBelow(s: number, d: number, top: number, bottom: number): { readonly s: number; readonly d: number } | null;
}
/** Ground the route passes over, for `SpeedStage.floor`. */
export type Floor = (x: number, z: number, ceiling: number) => number | null;

export const pillar = (s: number, d: number, sweep?: number): Obstacle => ({ kind: 'pillar', s, d, half: 1.9, lo: 0, hi: 4, sweep });
/** Jump over it. */
export const low = (s: number, half = 7): Obstacle => ({ kind: 'low', s, d: 0, half, lo: 0, hi: 1 });
/** Slide under it. */
export const high = (s: number, half = 7): Obstacle => ({ kind: 'high', s, d: 0, half, lo: 1.15, hi: 3.1 });
export const spike = (s: number, d: number): Obstacle => ({ kind: 'spike', s, d, half: 1, lo: 0, hi: 1.1 });
export const guard = (s: number, d: number): Target => ({ kind: 'guard', s, d, y: 1 });
export const crystal = (s: number, d: number): Target => ({ kind: 'crystal', s, d, y: 3.4 });
export const bell = (s: number, d: number, y: number): Target => ({ kind: 'bell', s, d, y });
export const coins = (from: number, count: number, d: number, to = d): Coin[] => Array.from({ length: count }, (_, i) => ({ s: from + i * 6, d: d + (to - d) * i / Math.max(1, count - 1), y: 1 }));
export const railSet = (from: number, to: number): Rail[] => [-4, 0, 4].map(d => ({ from, to, d }));
export const spring = (s: number, half: number): Spring => ({ s, half, up: 38, forward: 36 });
export const obstacleOffset = (o: Obstacle, time: number): number => o.d + (o.sweep ? o.sweep * Math.sin(time * 1.5) : 0);

function sampleRoute({ startY, sections }: SpeedLayout): RoutePoint[] {
  const samples: RoutePoint[] = [];
  let x = 0, z = 0, heading = 0, y = startY;
  for (const { length, turn = 0, climb = 0, steady } of sections) {
    const h0 = heading, y0 = y;
    for (let i = 0; i < length; i++) {
      const t = i / length, ease = t * t * (3 - 2 * t);
      heading = h0 - turn * Math.PI / 180 * (steady ? t : ease); y = y0 + climb * ease;
      samples.push({ x, y, z, heading, slope: climb * 6 * t * (1 - t) / length });
      x += Math.sin(heading); z += Math.cos(heading);
    }
    heading = h0 - turn * Math.PI / 180; y = y0 + climb;
  }
  samples.push({ x, y, z, heading, slope: 0 });
  return samples;
}

/** Keeps the id's own type, so a list of city courses is known to hold only stage ids. */
export function createSpeedStage<T extends SpeedStageText>(text: T, layout: SpeedLayout, floor: Floor = () => null): SpeedStage & Pick<T, 'id'> {
  const samples = layout.samples ?? sampleRoute(layout), length = samples.length - 1, { roads, rails, obstacles, targets, springs } = layout, sides = layout.sides ?? [], gates = layout.gates ?? [];
  const at = (s: number): RoutePoint => {
    const on = Math.max(0, Math.min(length, s)), i = Math.min(length - 1, Math.floor(on)), t = on - i, a = samples[i], b = samples[i + 1];
    const mix = (p: number, q: number) => p + (q - p) * t;
    return { x: mix(a.x, b.x), y: mix(a.y, b.y), z: mix(a.z, b.z), heading: mix(a.heading, b.heading), slope: mix(a.slope, b.slope) };
  };
  const first = (move: Move, items: readonly { readonly s: number }[], ahead = 55) => items.length ? [{ move, s: Math.min(...items.map(item => item.s)) - ahead }] : [];
  const roadAt = (s: number) => roads.find(r => s >= r.from && s <= r.to);
  // Every metre of road, by 8 m square, for finding the road under a point.
  const cells = new Map<string, number[]>(), cell = (x: number, z: number) => `${Math.floor(x / 8)},${Math.floor(z / 8)}`;
  for (let s = 0; s <= length; s++) if (roadAt(s)) { const p = at(s), key = cell(p.x, p.z); (cells.get(key) ?? cells.set(key, []).get(key)!).push(s); }
  const gaps = roads.slice(0, -1).filter((r, i) => roads[i + 1].from - r.to < 40 && !springs.some(p => Math.abs(p.s - r.to) < 10)).map(r => ({ s: r.to }));
  return {
    ...text, theme: text.theme ?? 'city', length, goal: length - 70, guards: targets.filter(t => t.kind === 'guard').length,
    roads, rails, obstacles, targets, springs, pads: layout.pads, coins: layout.coins, checkpoints: layout.checkpoints, sides, gates,
    side: s => sides.some(p => s >= p.from && s <= p.to),
    hints: [
      { move: 'run' as const, s: 0 }, { move: 'boost' as const, s: 80 }, ...first('dodge', obstacles.filter(o => o.kind === 'pillar')),
      ...first('jump', [...obstacles.filter(o => o.kind === 'low'), ...gaps]), ...first('slide', obstacles.filter(o => o.kind === 'high')),
      ...first('smash', targets.filter(t => t.kind === 'guard')), ...first('homing', targets.filter(t => t.kind === 'crystal'), 74), ...first('rail', rails.map(r => ({ s: r.from })), 38),
      ...first('lock', gates.filter(g => g.kind === 'lock'), 90), ...first('drop', gates.filter(g => g.kind === 'drop'), 70),
      ...first('wave', gates.filter(g => g.kind === 'wave'), 90), ...first('bell', targets.filter(t => t.kind === 'bell'), 50),
    ].sort((a, b) => a.s - b.s),
    at,
    position, roadAt, floor,
    laneHalf: s => (roads.find(r => s <= r.to) ?? roads[roads.length - 1]).half,
    roadBelow(s, d, top, bottom) {
      const { x, z } = position(s, d, 0);
      let best: { s: number; d: number } | null = null, height = -Infinity;
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const k of cells.get(cell(x + i * 8, z + j * 8)) ?? []) {
        if (Math.abs(k - s) < 4) continue;
        const p = at(k), dx = x - p.x, dz = z - p.z, along = dx * Math.sin(p.heading) + dz * Math.cos(p.heading);
        if (Math.abs(along) > .75) continue;
        const there = k + along, road = roadAt(there), y = at(there).y, side = -dx * Math.cos(p.heading) + dz * Math.sin(p.heading);
        if (!road || Math.abs(side) > road.half || y > top || y < bottom || y <= height) continue;
        best = { s: there, d: side }; height = y;
      }
      return best;
    },
  };
  function position(s: number, d: number, y: number) { const p = at(s); return { x: p.x - Math.cos(p.heading) * d, y, z: p.z + Math.sin(p.heading) * d }; }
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
  /** The spring's speeds, up and on, where it is not the usual one that lifts 14 m. */
  readonly launch?: readonly [up: number, forward: number];
  /** Played side-on; see `Side`. */
  readonly side?: true;
  /** Bells over the road, `y` metres up, for this piece's bell gate. */
  readonly bells?: readonly (readonly [at: number, d: number, y: number])[];
  /** A gate at `at`: a `lock` gate waits for this piece's guards, a `bell` gate for its bells. */
  readonly gate?: readonly [at: number, kind: 'lock' | 'drop' | 'bell', phase?: number];
  /** A row of `count` wave gates from `at`, `spacing` apart, the first `phase` seconds into its clock. */
  readonly wave?: readonly [at: number, count: number, spacing: number, phase: number];
}
/** A chain of crystals over open air, 17 m apart, which one homing dash and its bounce carry between. */
export const crossing = (offsets: readonly number[], section: Omit<Section, 'length'> = {}): Piece => {
  const length = 25 + 17 * (offsets.length - 1);
  return { ...section, length, gap: [0, length], crystals: offsets.map((d, i) => [14 + 17 * i, d] as const) };
};
/** A spring at the end of the road, up to the next one 14 m higher. */
export const springUp: Piece = { length: 50, climb: 14, gap: [4, 38], spring: 0 };

export function layOut(startY: number, pieces: readonly Piece[]): SpeedLayout {
  const roads: Road[] = [], rails: Rail[] = [], obstacles: Obstacle[] = [], targets: Target[] = [], springs: Spring[] = [], pads: Pad[] = [], picked: Coin[] = [], checkpoints: Checkpoint[] = [], sides: Side[] = [], gates: Gate[] = [];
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
    if (p.spring !== undefined) springs.push(p.launch ? { s: s(p.spring), half, up: p.launch[0], forward: p.launch[1] } : spring(s(p.spring), half));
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
    const first = targets.length;
    targets.push(...(p.guards ?? []).map(([at, d]) => guard(s(at), d)), ...(p.crystals ?? []).map(([at, d]) => crystal(s(at), d)));
    const rung = targets.length;
    targets.push(...(p.bells ?? []).map(([at, d, y]) => bell(s(at), d, y)));
    if (p.gate) {
      const [at, kind, phase = 0] = p.gate, named = kind === 'lock' ? p.guards ?? [] : kind === 'bell' ? p.bells ?? [] : [];
      gates.push({ kind, s: s(at), half, phase, guards: named.map((_, i) => (kind === 'lock' ? first : rung) + i) });
    }
    if (p.wave) {
      const [at, count, spacing, phase] = p.wave;
      for (let i = 0; i < count; i++) gates.push({ kind: 'wave', s: s(at + i * spacing), half, phase: phase - i * spacing / WAVE_SPEED, guards: [] });
    }
    picked.push(...(p.coins ?? []).flatMap(([at, count, d, to]) => coins(s(at), count, d, to)));
    if (p.pad !== undefined) pads.push({ s: s(p.pad), half });
    if (p.checkpoint) checkpoints.push({ s: s(p.checkpoint[0]), label: p.checkpoint[1] });
    if (p.side) {
      const last = sides.at(-1);
      if (last?.to === start) sides[sides.length - 1] = { ...last, to: start + p.length };
      else sides.push({ from: start, to: start + p.length });
    }
    start += p.length;
  }
  return { startY, sections: pieces, roads, rails, obstacles, targets, springs, pads, coins: picked, checkpoints, sides, gates };
}

/** A point in the world, metres: east is -X, north is +Z. */
export type WayPoint = readonly [x: number, z: number, y: number];
/** A piece of a route drawn through points: it runs from the point before it to `to`, and its length is measured. */
export type Leg = Omit<Piece, 'length' | 'turn' | 'climb'> & {
  readonly to: WayPoint;
  /** Height changes at an even rate, as on a ramp the city already has, instead of easing in and out. */
  readonly even?: true;
};

/** Centripetal Catmull-Rom between b and c, so the route passes through every point without looping at tight corners. */
function curve(a: WayPoint, b: WayPoint, c: WayPoint, d: WayPoint, u: number): readonly [number, number] {
  const knot = (p: WayPoint, q: WayPoint) => Math.max(1e-6, Math.sqrt(Math.hypot(q[0] - p[0], q[1] - p[1])));
  const t1 = knot(a, b), t2 = t1 + knot(b, c), t3 = t2 + knot(c, d), t = t1 + (t2 - t1) * u;
  const lerp = (p: readonly number[], q: readonly number[], from: number, to: number) => [0, 1].map(i => (p[i] * (to - t) + q[i] * (t - from)) / (to - from));
  const a1 = lerp(a, b, 0, t1), a2 = lerp(b, c, t1, t2), a3 = lerp(c, d, t2, t3);
  const b1 = lerp(a1, a2, 0, t2), b2 = lerp(a2, a3, t1, t3), p = lerp(b1, b2, t1, t2);
  return [p[0], p[1]];
}

/**
 * Lays a route out through points in the world, for a stage set in a real place. Each leg is one piece: its things
 * are placed from the start of the leg, as in `layOut`. Height eases from point to point, so a leg between two points
 * at the same height is level all the way.
 */
export function layOutPath(start: WayPoint, legs: readonly Leg[]): SpeedLayout {
  const points = [start, ...legs.map(l => l.to)], samples: RoutePoint[] = [], lengths: number[] = [];
  const at = (i: number) => points[Math.max(0, Math.min(points.length - 1, i))];
  const end = (i: number, j: number): WayPoint => [2 * at(i)[0] - at(j)[0], 2 * at(i)[1] - at(j)[1], at(i)[2]];
  let heading = 0;
  legs.forEach((leg, i) => {
    const a = i === 0 ? end(0, 1) : at(i - 1), b = at(i), c = at(i + 1), d = i + 2 < points.length ? at(i + 2) : end(i + 1, i);
    // A fine table of the curve, then one sample a metre along it.
    const fine = Math.max(64, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) * 8)), table: { x: number; z: number; run: number }[] = [];
    for (let k = 0, run = 0; k <= fine; k++) {
      const [x, z] = curve(a, b, c, d, k / fine), last = table.at(-1);
      if (last) run += Math.hypot(x - last.x, z - last.z);
      table.push({ x, z, run });
    }
    const total = table.at(-1)!.run, length = Math.max(1, Math.round(total)), climb = c[2] - b[2];
    lengths.push(length);
    for (let k = 0, j = 0; k < length; k++) {
      const want = k / length * total;
      while (j < fine - 1 && table[j + 1].run < want) j++;
      const p = table[j], q = table[j + 1], f = (want - p.run) / Math.max(1e-9, q.run - p.run), t = k / length;
      // Unwrapped, so blending neighbouring samples never swings the long way round.
      let next = Math.atan2(q.x - p.x, q.z - p.z);
      while (next - heading > Math.PI) next -= Math.PI * 2;
      while (next - heading < -Math.PI) next += Math.PI * 2;
      heading = next;
      const rise = leg.even ? t : t * t * (3 - 2 * t), slope = leg.even ? climb / length : climb * 6 * t * (1 - t) / length;
      samples.push({ x: p.x + (q.x - p.x) * f, y: b[2] + climb * rise, z: p.z + (q.z - p.z) * f, heading, slope });
    }
  });
  const last = points.at(-1)!;
  samples.push({ x: last[0], y: last[2], z: last[1], heading, slope: 0 });
  const laid = layOut(start[2], legs.map(({ to: _, even: __, ...leg }, i) => ({ ...leg, length: lengths[i] })));
  return { ...laid, samples };
}
