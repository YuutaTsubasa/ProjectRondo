import type { StageId } from '../stage/stageIds';
import { SEA_Y, citySurfaceHeight } from '../city/cityPlan';
import { createSpeedStage, layOutPath, type Floor, type Leg, type SpeedStage, type WayPoint } from './speedStage';

/**
 * The White City's own stage (docs/design/game-plan.md): one route through the real city, mixing dash runs with
 * side-on climbs and gates. This is the first stretch of act 1, a prototype: from the south lighthouse through the lower
 * town and over the harbour, side-on up the north overlook's cliff, along the aqueduct and through the upper town, and
 * side-on up round the main tower.
 */
const subtitle = '白色王城 · 主關卡 第一幕';

/**
 * Side-on, a jump across open air up to the next ledge, which the leg ends at. A jump rises 2.9 m at most; 2.5 m up and
 * about 9 m across can be made at any speed from a jog to a boost.
 */
const ledge = (to: WayPoint): Leg => ({ to, side: true, gap: [0, Infinity] });

/**
 * Round the main tower, 13 m out from its centre, at height `y`: `deg` on from where the climb starts, a little west of
 * the tower's south side, where the spring onto the roof comes down already heading that way round.
 */
const around = (deg: number, y: number): WayPoint => {
  const a = (deg + 190) * Math.PI / 180;
  return [82 + 13 * Math.sin(a), 190 + 13 * Math.cos(a), y];
};
const climb = (deg: number, y: number, leg: Omit<Leg, 'to'> = {}): Leg => ({ ...leg, to: around(deg, y), side: true });

/** The city's streets, terraces and decks hold the knight wherever it leaves the route. The sea does not. */
const cityFloor: Floor = (x, z, ceiling) => {
  const y = citySurfaceHeight(x, z, ceiling);
  return y !== null && y > SEA_Y + .5 ? y : null;
};

const harbour = createSpeedStage({
  id: 'town-1', number: 'A1', title: '白城縱走', subtitle, theme: 'town',
  description: '從南燈塔出發，穿過下城街道、跳過港灣，攀上北眺望台的崖壁，順著引水橋衝進上城，最後繞著主塔一路爬上塔頂。',
  objective: '登上主塔', tip: '紅色徽章的柵門要先打倒前面所有守衛才會升起；金色徽章的落閘會定時落下，看準時機穿過去。', times: [44, 54, 66, 86],
}, layOutPath([-131, 34, 2], [
  // The south breakwater, round onto the quay.
  { to: [-124, 14, 2], half: 3, checkpoint: [4, '南燈塔'], coins: [[6, 3, 0]] },
  { to: [-100, -6, 2], coins: [[4, 5, 0]] },
  { to: [-66, -15, 2], gate: [20, 'drop', .5], coins: [[26, 2, 0]] },
  { to: [-50, -4, 2], checkpoint: [4, '南碼頭'] },
  // Along the south quay and up the south street into the lower town, then down the quay steps again.
  { to: [-28, -5, 2], guards: [[8, -1], [16, 1]], coins: [[2, 2, 0]] },
  { to: [-15, -5.5, 2], low: [6] },
  // A wide turn onto the street's own line, joining it a little way up as it climbs; two points on the line keep the
  // road straight along it from there.
  { to: [-7, -3.8, 2], coins: [[2, 2, 0]] },
  { to: [-4.23, 1.5, 2.53] },
  { to: [-4.6, 3.5, 2.95], even: true },
  { to: [-7.35, 18, 6], even: true, coins: [[4, 3, 0]] },
  { to: [-7.75, 20, 6] },
  { to: [-12, 30, 6], checkpoint: [4, '下城'] },
  { to: [-21, 43, 6], high: [8], coins: [[12, 2, 0]] },
  // Off the lower town's edge and down onto the harbour quay in one leap.
  { to: [-26, 48, 6] },
  { to: [-40, 60, 2], gap: [0, Infinity] },
  // North along the harbour quay, through the harbour master's gate.
  { to: [-43, 72, 2], coins: [[4, 2, 0]] },
  { to: [-42.5, 124, 2], checkpoint: [4, '港口碼頭'], guards: [[18, -1], [38, 1]], gate: [49, 'lock'] },
  // Out over the harbour on crystals, onto rails, and back along the north breakwater.
  { to: [-46, 140, 2], coins: [[4, 3, 0]] },
  { to: [-62, 150, 2] },
  { to: [-112, 150, 2], gap: [0, Infinity], crystals: [[14, 0], [31, 0], [48, 0]], halfAfter: 3 },
  { to: [-122, 160, 2], checkpoint: [8, '港灣'] },
  { to: [-128, 186, 4], rails: true },
  { to: [-114, 200, 4], rails: true },
  // Off the rails over the end of the north breakwater, and on north over the water to the foot of the cliffs.
  { to: [-106, 216, 2], gate: [8, 'drop', 2.2] },
  { to: [-100, 232, 2], gate: [8, 'drop', 0], coins: [[12, 2, 0]] },
  { to: [-94, 250, 2], checkpoint: [8, '崖下'] },
  // Side-on up past the overlook's cliffs: springs and ledges, round the corner, up again. The boost stays off here,
  // so every jump is made at a run; a ledge's top is long enough to land on from one.
  { to: [-96, 264, 2], side: true, coins: [[2, 2, 0]] },
  { to: [-96, 314, 16], side: true, gap: [4, 38], spring: 0, halfAfter: 2.5 },
  { to: [-96, 330, 16], side: true, coins: [[4, 2, 0]] },
  ledge([-96, 338, 18.5]), { to: [-95, 352, 18.5], side: true },
  ledge([-91, 360, 21]), { to: [-79, 366, 21], side: true, checkpoint: [3, '崖角'] },
  { to: [-50, 367, 21], side: true, guards: [[8, 0], [16, 0]], gate: [24, 'lock'] },
  { to: [-2, 367, 35], side: true, gap: [4, 38], spring: 0 },
  { to: [8, 367, 35], side: true, coins: [[4, 2, 0]] },
  ledge([16, 367, 37.5]), { to: [30, 366, 37.5], side: true },
  { to: [68, 343, 51.5], side: true, gap: [4, 38], spring: 0, halfAfter: 3 },
  // Down onto the aqueduct and along it to the upper town.
  { to: [72, 300, 38.53], checkpoint: [10, '引水橋'], coins: [[16, 6, 0]] },
  { to: [118, 264, 33.32], even: true, gate: [26, 'drop', 1], low: [44], coins: [[34, 2, 0], [50, 2, 0]] },
  { to: [121.9, 227, 30], even: true, checkpoint: [6, '引水橋頭'], coins: [[10, 4, 0]] },
  // Round the upper town, past its garrison, and a great spring over the palace front onto its roof.
  { to: [133, 190, 30], guards: [[6, -1], [18, 1], [30, 0]], gate: [36, 'lock'] },
  { to: [128, 148, 30], high: [12], gate: [28, 'drop', 3], coins: [[20, 2, 0], [34, 2, 0]] },
  { to: [110, 141, 30], checkpoint: [4, '王宮前'], coins: [[8, 2, 0]] },
  // Thrown high: 29.5 m up, clear of the front wall and down on a deck laid over the palace roof, whose slates reach 57 m.
  { to: [86, 165, 59.5], gap: [3, Infinity], spring: 0, launch: [50, 22], halfAfter: 2.5 },
  // Side-on, up round the main tower to the top of its shaft.
  { to: around(0, 59.5), coins: [[6, 2, 0]] },
  climb(45, 61.5, { even: true, coins: [[2, 2, 0]] }), climb(90, 63.5, { even: true }),
  climb(150, 63.5, { gate: [6, 'drop', 1.5], checkpoint: [1, '主塔'] }), climb(190, 63.5, { guards: [[4, 0]] }),
  climb(230, 66.0, { gap: [0, Infinity] }), climb(295, 66.0, { coins: [[4, 2, 0]] }),
  climb(335, 68.5, { gap: [0, Infinity] }), climb(400, 68.5),
  climb(440, 71.0, { gap: [0, Infinity] }), climb(505, 71.0, { coins: [[4, 2, 0]] }),
  climb(588, 77.0, { gap: [2, 14], spring: 0, launch: [30, 14] }),
  // Guards far enough past the spring that no homing dash from it reaches them, and a run-up after their gate.
  climb(650, 77.0), climb(760, 77.0, { guards: [[10, 0], [16, 0]], gate: [21, 'lock'] }), climb(800, 77.0),
  climb(840, 79.5, { gap: [0, Infinity] }), climb(900, 79.5, { coins: [[4, 2, 0]] }),
  climb(960, 82.1, { even: true }), climb(1040, 82.1), climb(1100, 82.1),
  climb(1140, 84.6, { gap: [0, Infinity] }), climb(1440, 91.1, { even: true }),
]), cityFloor);

export const TOWN_SPEED_STAGES: readonly (SpeedStage & { readonly id: StageId })[] = [harbour];
