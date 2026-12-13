import { CITY_DECKS, CITY_LOTS, CITY_TERRACES, deckHeight, insideOutline, type PlanPoint } from './cityPlan';

/** Where townsfolk can walk: one-metre cells over the city's terraces and solid decks, kept a metre off every edge. */
export interface WalkGrid {
  readonly minX: number; readonly minZ: number; readonly columns: number; readonly rows: number;
  /** Walking height of each cell, NaN where nobody walks. */
  readonly heights: Float32Array;
  /** Height under a point, from its cell; null off the walkable area. */
  heightAt(x: number, z: number): number | null;
  /** The walkable cell nearest a point within `reach` metres, as its middle, or null. */
  nearest(x: number, z: number, reach: number): PlanPoint | null;
  /** A path of plan points from one walkable point to another, straightened where nothing is in the way; null if they are not connected. */
  path(from: PlanPoint, to: PlanPoint): PlanPoint[] | null;
}

/** Cells further apart in height than this are not connected: a step, not a terrace wall. */
const STEP = .6;
const BOUNDS = { minX: -78, maxX: 146, minZ: -64, maxZ: 270 } as const;
/** Furniture and fountains: x, z and radius. */
export type Obstacle = readonly [x: number, z: number, radius: number];

/** Raw walking height at a point: the highest terrace or solid deck there, unless a building stands on it. */
function surface(x: number, z: number, decks: typeof CITY_DECKS): number {
  if (CITY_LOTS.some(lot => insideOutline(x, z, lot.outline))) return NaN;
  let best = NaN;
  for (const t of CITY_TERRACES) if (insideOutline(x, z, t.outline) && !(t.y <= best)) best = t.y;
  for (const deck of decks) { const h = deckHeight(deck, x, z); if (h !== null && !(h <= best)) best = h; }
  return best;
}

export function createWalkGrid(obstacles: readonly Obstacle[] = []): WalkGrid {
  const { minX, minZ } = BOUNDS, columns = BOUNDS.maxX - minX, rows = BOUNDS.maxZ - minZ, size = columns * rows;
  // Bridges and piers stand over other ground; the townsfolk keep to solid stone.
  const decks = CITY_DECKS.filter(deck => deck.kind === 'solid' && !deck.id.endsWith('breakwater'));
  const raw = new Float32Array(size);
  for (let r = 0; r < rows; r++) for (let c = 0; c < columns; c++) raw[r * columns + c] = surface(minX + c + .5, minZ + r + .5, decks);
  for (const [x, z, radius] of obstacles) for (let r = Math.floor(z - radius - minZ); r <= z + radius - minZ; r++) for (let c = Math.floor(x - radius - minX); c <= x + radius - minX; c++) {
    if (r >= 0 && r < rows && c >= 0 && c < columns && Math.hypot(minX + c + .5 - x, minZ + r + .5 - z) < radius + .5) raw[r * columns + c] = NaN;
  }
  return walkGridOver(minX, minZ, columns, rows, raw);
}

/**
 * A walk grid over one-metre cells from `minX`, `minZ`: `raw` is each cell's walking height, row by row, NaN where
 * nobody walks. The city builds it from its terraces and decks, each continental town from its square and houses.
 */
export function walkGridOver(minX: number, minZ: number, columns: number, rows: number, raw: Float32Array): WalkGrid {
  const size = columns * rows;
  // A cell is walked only if every cell round it is at the same level: no one brushes a wall or a parapet.
  const heights = new Float32Array(size).fill(NaN);
  for (let r = 1; r < rows - 1; r++) for (let c = 1; c < columns - 1; c++) {
    const i = r * columns + c, h = raw[i];
    if (Number.isNaN(h)) continue;
    let ok = true;
    for (let dr = -1; dr <= 1 && ok; dr++) for (let dc = -1; dc <= 1 && ok; dc++) { const n = raw[i + dr * columns + dc]; if (!(Math.abs(n - h) <= STEP)) ok = false; }
    if (ok) heights[i] = h;
  }
  const cell = (x: number, z: number) => { const c = Math.floor(x - minX), r = Math.floor(z - minZ); return c < 0 || r < 0 || c >= columns || r >= rows ? -1 : r * columns + c; };
  const walkable = (i: number) => i >= 0 && !Number.isNaN(heights[i]);
  const linked = (a: number, b: number) => walkable(a) && walkable(b) && Math.abs(heights[a] - heights[b]) <= STEP;
  const middle = (i: number): PlanPoint => [minX + i % columns + .5, minZ + Math.floor(i / columns) + .5];
  /** Whether a straight walk between two points stays on linked cells. */
  const clear = ([ax, az]: PlanPoint, [bx, bz]: PlanPoint) => {
    const steps = Math.ceil(Math.hypot(bx - ax, bz - az) / .35);
    for (let k = 1, last = cell(ax, az); k <= steps; k++) {
      const next = cell(ax + (bx - ax) * k / steps, az + (bz - az) * k / steps);
      if (next !== last) { if (!linked(last, next)) return false; last = next; }
    }
    return true;
  };
  const NEIGHBOURS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const;
  const cost = new Float32Array(size), from = new Int32Array(size), closed = new Uint8Array(size);
  return {
    minX, minZ, columns, rows, heights,
    heightAt(x, z) { const i = cell(x, z); return walkable(i) ? heights[i] : null; },
    nearest(x, z, reach) {
      let best = -1, distance = Infinity;
      for (let r = Math.floor(z - reach - minZ); r <= z + reach - minZ; r++) for (let c = Math.floor(x - reach - minX); c <= x + reach - minX; c++) {
        if (r < 0 || c < 0 || r >= rows || c >= columns || !walkable(r * columns + c)) continue;
        const d = Math.hypot(minX + c + .5 - x, minZ + r + .5 - z);
        if (d < distance && d <= reach) { distance = d; best = r * columns + c; }
      }
      return best < 0 ? null : middle(best);
    },
    path(start, goal) {
      const a = cell(...start), b = cell(...goal);
      if (!walkable(a) || !walkable(b)) return null;
      // A* over the cells, with a binary heap of [estimate, cell].
      cost.fill(Infinity); closed.fill(0); from.fill(-1); cost[a] = 0;
      const heap: number[][] = [[0, a]], [gx, gz] = middle(b);
      const push = (item: number[]) => { heap.push(item); for (let i = heap.length - 1; i > 0;) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
      const pop = () => { const top = heap[0], end = heap.pop()!; if (heap.length) { heap[0] = end; for (let i = 0; ;) { const l = i * 2 + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
      while (heap.length) {
        const [, i] = pop();
        if (closed[i]) continue;
        if (i === b) break;
        closed[i] = 1;
        const c = i % columns, r = (i - c) / columns;
        for (const [dc, dr] of NEIGHBOURS) {
          const nc = c + dc, nr = r + dr, n = nr * columns + nc;
          if (nc < 0 || nr < 0 || nc >= columns || nr >= rows || closed[n] || !linked(i, n)) continue;
          // No corner cutting past a blocked cell.
          if (dc && dr && (!linked(i, r * columns + nc) || !linked(i, nr * columns + c))) continue;
          const next = cost[i] + (dc && dr ? Math.SQRT2 : 1);
          if (next < cost[n]) { cost[n] = next; from[n] = i; const [x, z] = middle(n); push([next + Math.hypot(x - gx, z - gz), n]); }
        }
      }
      if (b !== a && from[b] < 0) return null;
      const cells: PlanPoint[] = [];
      for (let i = b; i >= 0; i = i === a ? -1 : from[i]) cells.push(middle(i));
      cells.reverse(); cells[0] = start; cells[cells.length - 1] = goal;
      // Straighten: from each kept point, go as far along as a straight walk allows.
      const kept: PlanPoint[] = [cells[0]];
      for (let i = 0; i < cells.length - 1;) {
        let j = i + 1;
        while (j + 1 < cells.length && clear(cells[i], cells[j + 1])) j++;
        kept.push(cells[j]); i = j;
      }
      return kept;
    },
  };
}
