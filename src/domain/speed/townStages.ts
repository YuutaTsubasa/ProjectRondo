import type { StageId } from '../stage/stageIds';
import { createSpeedStage, layOut, springUp, type DreamScene, type Piece, type SpeedStage } from './speedStage';
import { DREAM_ROOMS } from '../puzzle/pushRoom';
import { ROOM_CELL } from '../puzzle/roomWalk';

/**
 * The White City's main stage (docs/design/game-plan.md), entered as a dream from the south pier. It is built from the
 * city's pieces but is not the city: the route comes first and the scenery is laid out to suit it, three acts long.
 * The lower town's streets, then the harbour's piers and breakwater, then side-on up the cliffs and round the tower.
 */
const subtitle = '白色王城 · 主關卡 第一幕';

/** Side-on, a jump across open air up to the next ledge, 2.5 m higher: about 9 m across can be made at any speed. */
const ledge = (more: Partial<Piece> = {}): Piece => ({ length: 9, climb: 2.5, gap: [0, 9], side: true, ...more });
/** Side-on, a spring at the end of the road up to the next one 14 m higher. */
const sideSpring = (more: Partial<Piece> = {}): Piece => ({ ...springUp, side: true, ...more });

/** Round the tower, side-on, it on the left and the camera outside: a steady turn of 2.4° a metre, 24 m out. */
const ROUND = -2.4;
const round = (length: number, more: Partial<Piece> = {}): Piece => ({ length, turn: ROUND * length, steady: true, side: true, ...more });
/**
 * One turn round the tower, 150 m long, rising 14 m: four runs, each up a ledge to the next. The last run is long, so
 * its guard can stand beyond a homing dash from the ledge before it, whose bounce would carry on into the next gap.
 */
const LAP = [24, 24, 24, 42] as const;
const lap = (runs: readonly [Partial<Piece>, Partial<Piece>, Partial<Piece>, Partial<Piece>]): Piece[] => runs.flatMap((run, i) => [
  round(LAP[i], { climb: 1, ...run }), round(9, { climb: 2.5, gap: [0, 9] }),
]);
/**
 * One of the dream's push-block rooms (`DREAM_ROOMS`) laid on the route: the road runs straight into its entrance and
 * on from its exit, and the knight walks it on foot. A checkpoint just past it means a fall further on never sends the
 * knight back through it.
 */
const door = (room: number, label: string, more: Partial<Piece> = {}): Piece => {
  const plan = DREAM_ROOMS[room], deep = plan.rows.length * ROOM_CELL;
  return { length: 34 + deep, room: [14, plan], gap: [14, 14 + deep], checkpoint: [16 + deep, label], coins: [[22 + deep, 3, 0]], ...more };
};

/** The long run's guard, and its gate. */
const held: Partial<Piece> = { guards: [[27, 0]], gate: [33, 'lock'] };

/** Act one: down the lower town's streets, between houses, over the market and side-on across its roofs. */
const streets: Piece[] = [
  { length: 110, half: 6, checkpoint: [6, '幻境入口'], coins: [[40, 10, 0]] },
  { length: 180, turn: 35, climb: -3, low: [60], high: [125], coins: [[18, 5, 0], [78, 5, 0], [138, 5, 0]] },
  { length: 170, turn: -45, checkpoint: [10, '下城街巷'], pillars: [[60, -2.6], [105, 2.6], [150, -2.6]], coins: [[48, 4, 2.6], [93, 4, -2.6], [138, 4, 2.6]] },
  { length: 140, guards: [[50, -2], [50, 2]], gate: [90, 'lock'], coins: [[100, 6, 0]] },
  { length: 160, turn: 40, climb: 4, gate: [50, 'drop', .5], low: [110], coins: [[70, 5, 0]] },
  { length: 84, pad: 12, gap: [50, 84] },
  { length: 150, turn: -30, checkpoint: [10, '市集廣場'], guards: [[70, -3], [70, 0], [70, 3]], high: [120], coins: [[20, 7, 0]] },
  door(0, '水門'),
  { length: 60, halfAfter: 3, gap: [40, 60], coins: [[10, 4, 0]] },
  // Side-on over the market roofs: up two ledges, along past a guard and its gate, and up a spring.
  { length: 50, side: true, checkpoint: [4, '屋頂'], coins: [[20, 4, 0]] },
  ledge(), { length: 26, side: true, coins: [[6, 3, 0]] }, ledge(), { length: 60, side: true, guards: [[16, 0]], gate: [28, 'lock'], coins: [[40, 3, 0]] },
  sideSpring(), { length: 40, side: true, coins: [[8, 4, 0]] },
  { length: 34, side: true, coins: [[10, 3, 0]] },
];

/** Act two: down to the harbour, over the water on crystals, along the piers, on rails and out along the breakwater. */
const harbour: Piece[] = [
  { length: 50, halfAfter: 6, climb: -10, gap: [20, 44] },
  { length: 160, turn: 40, climb: -14, checkpoint: [10, '港灣'], coins: [[30, 6, 0], [100, 6, 0]] },
  { length: 76, gap: [0, 76], crystals: [[14, 0], [31, 1.5], [48, -1.5], [62, 0]] },
  { length: 150, half: 5, turn: -40, checkpoint: [10, '棧橋'], guards: [[60, -2], [60, 2]], gate: [100, 'lock'], coins: [[110, 6, 0]] },
  door(1, '柱廳', { half: 5 }),
  { length: 170, turn: -50, climb: -8, rails: true, spikes: [[70, 0], [125, 4], [125, 0]], coins: [[15, 5, 0], [105, 5, -4]] },
  { length: 170, turn: 45, climb: -6, rails: true, spikes: [[30, -4], [30, 0], [90, 4], [90, -4]], coins: [[5, 5, 4], [70, 5, 0]] },
  { length: 180, half: 7, turn: 30, checkpoint: [14, '防波堤'], gate: [60, 'drop', 1], high: [110], coins: [[20, 6, 0], [125, 6, 0]] },
  { length: 150, turn: -35, gate: [40, 'drop', 2.2], pillars: [[90, -4.6], [90, 0], [125, 4.6]], coins: [[60, 5, 0]] },
  { length: 60, halfAfter: 3, gap: [40, 60], coins: [[10, 4, 0]] },
];

/** Act three: side-on up the cliffs on springs and ledges, then round the tower, up to its top. */
const cliffs: Piece[] = [
  { length: 50, side: true, checkpoint: [4, '崖下'], coins: [[16, 4, 0]] },
  sideSpring(), { length: 30, side: true, coins: [[6, 3, 0]] },
  ledge(), { length: 24, side: true }, ledge(), { length: 70, side: true, checkpoint: [4, '崖角'], guards: [[22, 0], [30, 0]], gate: [40, 'lock'], coins: [[50, 3, 0]] },
  door(2, '側室'),
  sideSpring(), { length: 30, side: true, coins: [[6, 3, 0]] }, ledge(), { length: 40, side: true, low: [22] },
];
const tower: Piece[] = [
  round(30, { checkpoint: [4, '主塔'], coins: [[10, 3, 0]] }),
  ...lap([{ coins: [[8, 3, 0]] }, { gate: [12, 'drop', 1.5] }, { coins: [[6, 3, 0]] }, { ...held, coins: [[6, 3, 0]] }]),
  ...lap([{ checkpoint: [2, '塔身'], coins: [[8, 3, 0]] }, { coins: [[6, 3, 0]] }, { gate: [12, 'drop', .3] }, held]),
  round(30, { coins: [[8, 3, 0]] }),
];
/** Out from the top of the tower onto its crown terrace, and the goal. */
const crown: Piece[] = [
  { length: 50, halfAfter: 7, gap: [30, 50] },
  door(3, '斷廊'),
  { length: 200, turn: 20, checkpoint: [10, '塔頂'], coins: [[20, 12, 0]] },
];

const length = (pieces: readonly Piece[]) => pieces.reduce((sum, p) => sum + p.length, 0);
const acts: readonly (readonly [DreamScene, readonly Piece[]])[] = [['street', streets], ['harbour', harbour], ['cliff', cliffs], ['tower', tower], ['street', crown]];
const scenes = acts.map(([scene], i) => [length(acts.slice(0, i).flatMap(([, p]) => p)), scene] as const);

const dream = createSpeedStage({
  id: 'town-1', number: 'A1', title: '白城縱走', subtitle, theme: 'dream', scenes,
  // The tower's laps, which the dressing raises the tower inside.
  circled: [scenes[3][0], scenes[4][0]],
  description: '走進白城的幻境：穿過下城街巷與市集屋頂，越過港灣的棧橋與防波堤，攀上崖壁，最後繞著主塔一路爬上塔頂。路上有四個推方塊的房間，跑進去就慢下來用走的，推方塊開門再跑出去。',
  objective: '登上主塔', tip: '紅色徽章的柵門要先打倒前面所有守衛才會升起；金色徽章的落閘會定時落下，看準時機滑過去。推方塊的房間：朝方塊一直推就會推動，把方塊推上藍色踏板開門；推錯了就用劍打黃色拉桿重來。',
  // Each room adds the time a knight who has worked it out takes there, and more for one seeing it the first time.
  times: [160, 220, 300, 420],
}, layOut(40, acts.flatMap(([, p]) => p)));

export const TOWN_SPEED_STAGES: readonly (SpeedStage & { readonly id: StageId })[] = [dream];
