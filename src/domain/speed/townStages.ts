import type { StageId } from '../stage/stageIds';
import { createSpeedStage, layOutPath, type Leg, type SpeedStage, type WayPoint } from './speedStage';

/**
 * The White City's own stage (docs/design/game-plan.md): one route through the real city, mixing dash runs with
 * side-on climbs. This is the first stretch of act 1, a prototype: from the south lighthouse along the harbour,
 * side-on up the north overlook's cliff, down the aqueduct and round the upper town to the palace square.
 */
const subtitle = '白色王城 · 主關卡 第一幕';

/**
 * Side-on, a jump across open air up to the next ledge, which the leg ends at. A jump rises 2.9 m at most; 2.5 m up and
 * about 9 m across can be made at any speed from a jog to a boost.
 */
const ledge = (to: WayPoint): Leg => ({ to, side: true, gap: [0, Infinity] });

const harbour = createSpeedStage({
  id: 'town-1', number: 'A1', title: '白城縱走', subtitle, theme: 'town',
  description: '從南燈塔出發，沿著港口一路衝刺，攀上北眺望台的崖壁，再順著引水橋衝進上城，直抵王宮廣場。',
  objective: '抵達王宮廣場', tip: '崖壁那段會轉成側面視角：看準平台的高度再跳，彈簧會把你送上一層。', times: [21, 27, 35, 46],
}, layOutPath([-131, 34, 2], [
  // The south breakwater, round onto the quay.
  { to: [-124, 14, 2], half: 4, checkpoint: [4, '南燈塔'], coins: [[6, 3, 0]] },
  { to: [-100, -6, 2], coins: [[4, 5, 0]] },
  { to: [-66, -15, 2], coins: [[6, 5, 0]] },
  { to: [-50, -4, 2], checkpoint: [4, '南碼頭'] },
  // North along the harbour quay.
  { to: [-43, 18, 2], coins: [[2, 4, 0]] },
  { to: [-42, 52, 2], low: [18], coins: [[4, 3, 0], [24, 2, 0]] },
  { to: [-42.5, 124, 2], checkpoint: [6, '港口碼頭'], guards: [[30, -2], [30, 2]], high: [52], coins: [[10, 3, 0], [58, 3, 0]] },
  { to: [-51, 166, 2], coins: [[6, 5, 0]] },
  { to: [-63, 192, 2], pad: 10, coins: [[16, 2, 0]] },
  { to: [-81, 222, 2], coins: [[4, 4, 0]] },
  { to: [-94, 250, 2], checkpoint: [12, '崖下'] },
  // Side-on up past the overlook's cliffs: springs and ledges, round the corner, up again. The boost stays off here,
  // so every jump is made at a run; a ledge's top is long enough to land on from one.
  { to: [-96, 264, 2], side: true, coins: [[2, 2, 0]] },
  { to: [-96, 314, 16], side: true, gap: [4, 38], spring: 0, halfAfter: 2.5 },
  { to: [-96, 330, 16], side: true, coins: [[4, 2, 0]] },
  ledge([-96, 338, 18.5]), { to: [-95, 352, 18.5], side: true },
  ledge([-91, 360, 21]), { to: [-79, 366, 21], side: true, checkpoint: [3, '崖角'] },
  { to: [-66, 367, 21], side: true },
  { to: [-16, 367, 35], side: true, gap: [4, 38], spring: 0 },
  { to: [-2, 367, 35], side: true, coins: [[4, 2, 0]] },
  ledge([6, 367, 37.5]), { to: [20, 366, 37.5], side: true },
  { to: [60, 345, 51.5], side: true, gap: [4, 38], spring: 0, halfAfter: 3 },
  // Down onto the aqueduct and along it to the upper town.
  { to: [72, 300, 38.53], checkpoint: [10, '引水橋'], coins: [[16, 6, 0]] },
  { to: [118, 264, 33.32], even: true, low: [20], coins: [[34, 4, 0]] },
  { to: [121.9, 227, 30], even: true, checkpoint: [6, '引水橋頭'], coins: [[10, 4, 0]] },
  // Round the upper town to the palace square, and on up the palace steps.
  { to: [133, 190, 30], guards: [[14, -1.5], [14, 1.5]], coins: [[22, 2, 0]] },
  { to: [128, 148, 30], high: [16], coins: [[24, 3, 0]] },
  { to: [100, 131, 30], coins: [[6, 3, 0]] },
  { to: [84, 128, 30] },
  { to: [82, 133, 30] },
  { to: [82, 150, 36], even: true },
  { to: [82, 154, 36] },
  { to: [62, 160, 36] },
  { to: [44, 166, 36] },
]));

export const TOWN_SPEED_STAGES: readonly (SpeedStage & { readonly id: StageId })[] = [harbour];
