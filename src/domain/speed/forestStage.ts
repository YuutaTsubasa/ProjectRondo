import { createSpeedStage, crossing, layOut, sceneStarts, type Act, type Piece } from './speedStage';
import { held, lap, ledge, round, sideSpring } from './townStages';

/**
 * The fairy forest's main stage (docs/design/forest-stage.md), a dream of it as the white city's is of the city: the
 * route comes first and the forest is grown to suit it. Down a path between great trees, side-on through a hollow of
 * mushrooms, over a lake in the mist, up among the tree houses, round the greatest tree and out along its crown.
 */

/**
 * A springy mushroom, 24 m across, on the way to the next one 40 m on: its bounce comes down about 10 m into the next
 * cap, before that one's own spring, whatever the player does with the stick or the boost on the way. Jumping over a
 * spring still leaves an ordinary jump to the next.
 */
export const mushroom = (more: Partial<Piece> = {}): Piece => ({ length: 40, climb: 2, gap: [24, 40], spring: 20, launch: [24, 26], guided: true, ...more });
const sideMushroom = (more: Partial<Piece> = {}): Piece => mushroom({ side: true, ...more });

/** Act one: a wide path between the great trees, over roots and streams and through a village of mushrooms. */
const grove: Piece[] = [
  { length: 110, half: 6, checkpoint: [6, '森之入口'], coins: [[40, 10, 0]] },
  { length: 170, turn: 40, climb: 4, low: [60], high: [125], coins: [[18, 5, 0], [78, 5, 0], [138, 4, 0]] },
  { length: 180, turn: -50, checkpoint: [10, '巨木小徑'], pillars: [[60, -2.6], [105, 2.6], [150, -2.6]], coins: [[48, 4, 2.6], [93, 4, -2.6], [138, 4, 2.6]] },
  { length: 140, guards: [[50, -2], [50, 2]], gate: [90, 'lock'], coins: [[100, 6, 0]] },
  { length: 170, turn: 45, climb: -4, low: [45], high: [115], coins: [[62, 6, 0], [128, 5, 0]] },
  { length: 84, pad: 12, gap: [50, 84] },
  { length: 160, turn: -30, checkpoint: [10, '蘑菇小村'], guards: [[70, -3], [70, 0], [70, 3]], high: [125], coins: [[20, 7, 0]] },
  { length: 150, turn: -30, pillars: [[50, 0, 3], [105, 0, 3]], coins: [[62, 5, 0]] },
  { length: 60, halfAfter: 3, gap: [40, 60], coins: [[10, 4, 0]] },
];

/** Act two: side-on through the hollow, from mushroom to mushroom and up its ledges. */
const hollow: Piece[] = [
  { length: 50, side: true, checkpoint: [4, '蕈之谷'], coins: [[16, 4, 0]] },
  sideMushroom(), sideMushroom(), sideMushroom(),
  { length: 64, side: true, guards: [[24, 0]], gate: [36, 'lock'], coins: [[44, 3, 0]] },
  ledge(), { length: 26, side: true, coins: [[6, 3, 0]] }, ledge(), { length: 50, side: true, checkpoint: [4, '孢子崖'], low: [28] },
  sideSpring(), { length: 40, side: true, coins: [[8, 4, 0]] },
  sideMushroom({ climb: 1 }), sideMushroom({ climb: 1 }), sideMushroom({ climb: 1 }), sideMushroom({ climb: 1 }),
  { length: 60, side: true, coins: [[20, 4, 0]] },
];

/** Act three: down to the lake, over it on crystals, along a jetty, on vines and from one great mushroom to the next. */
const lake: Piece[] = [
  { length: 50, halfAfter: 6, climb: -10, gap: [20, 44] },
  { length: 170, turn: 45, climb: -18, checkpoint: [10, '霧湖'], coins: [[30, 6, 0], [100, 6, 0]] },
  crossing([0, 1.5, -1.5, 1.5, 0]),
  { length: 150, half: 5, turn: 35, checkpoint: [10, '蓮葉棧橋'], guards: [[60, -2], [60, 2]], gate: [100, 'lock'], coins: [[110, 6, 0]] },
  { length: 170, turn: 50, climb: -4, rails: true, spikes: [[70, 0], [125, 4], [125, 0]], coins: [[15, 5, 0], [105, 5, -4]] },
  { length: 170, turn: -40, climb: 2, rails: true, spikes: [[30, -4], [30, 0], [90, 4], [90, -4]], coins: [[5, 5, 4], [70, 5, 0]] },
  { length: 150, turn: -35, rails: true, spikes: [[40, 0], [95, -4], [95, 0]], coins: [[15, 4, 4], [70, 4, 4]] },
  { length: 150, half: 7, turn: 20, checkpoint: [14, '湖心島'], gate: [60, 'drop', 1], high: [105], coins: [[20, 6, 0], [118, 4, 0]] },
  mushroom({ checkpoint: [2, '大蕈傘'] }), mushroom(), mushroom(), mushroom(),
  { length: 160, turn: -40, pillars: [[60, -4.6], [60, 0], [115, 0, 4.6]], gate: [90, 'drop', 2.2], coins: [[30, 4, 4.6]] },
  { length: 60, halfAfter: 3, gap: [40, 60], coins: [[10, 4, 0]] },
];

/** Act four: side-on up through the tree houses. */
const canopy: Piece[] = [
  { length: 50, side: true, checkpoint: [4, '樹屋群'], coins: [[16, 4, 0]] },
  sideSpring(), { length: 34, side: true, coins: [[8, 3, 0]] },
  ledge(), { length: 24, side: true }, ledge(), { length: 74, side: true, checkpoint: [4, '吊橋'], guards: [[22, 0], [32, 0]], gate: [44, 'lock'], coins: [[54, 3, 0]] },
  sideSpring(), { length: 60, side: true, low: [20], coins: [[40, 3, 0]] },
  ledge(), { length: 40, side: true, gate: [22, 'drop', .6] },
  sideSpring(), { length: 44, side: true, coins: [[10, 4, 0]] },
];

/** Act five: three turns round the greatest tree, on shelves of its bark. */
const greatTree: Piece[] = [
  round(30, { checkpoint: [4, '大樹'], coins: [[10, 3, 0]] }),
  ...lap([{ coins: [[8, 3, 0]] }, { gate: [12, 'drop', 1.5] }, { coins: [[6, 3, 0]] }, { ...held, coins: [[6, 3, 0]] }]),
  ...lap([{ checkpoint: [2, '樹腰'], coins: [[8, 3, 0]] }, { high: [12] }, { coins: [[6, 3, 0]] }, held]),
  ...lap([{ checkpoint: [2, '高枝'], coins: [[8, 3, 0]] }, { gate: [12, 'drop', .3] }, { coins: [[6, 3, 0]] }, held]),
  round(30, { coins: [[8, 3, 0]] }),
];

/** Act six: out along a bough of the crown and down its vines, to a garden among the leaves. */
const crown: Piece[] = [
  { length: 50, halfAfter: 7, gap: [30, 50] },
  { length: 170, turn: 30, climb: -12, checkpoint: [10, '樹冠'], low: [55], high: [130], coins: [[14, 6, 0], [76, 6, 0]] },
  { length: 180, turn: 45, climb: -16, rails: true, spikes: [[60, 0], [60, 4], [120, -4], [120, 0]], coins: [[40, 4, -4], [96, 4, 4]] },
  { length: 160, turn: -30, checkpoint: [14, '葉海'], pillars: [[60, -4.6], [60, 4.6], [115, 0, 4.6]], coins: [[36, 8, 0]] },
  { length: 84, pad: 12, gap: [50, 84] },
  { length: 200, checkpoint: [10, '花園'], coins: [[20, 14, 0]] },
];

const acts: readonly Act[] = [['grove', grove], ['hollow', hollow], ['lake', lake], ['canopy', canopy], ['great-tree', greatTree], ['crown', crown]];
const scenes = sceneStarts(acts);

export const FOREST_DREAM = createSpeedStage({
  id: 'town-2', number: 'A2', title: '林夢縱走', subtitle: '妖精之森 · 主關卡', theme: 'forest', scenes,
  // The turns round the greatest tree, which the dressing raises it inside.
  circled: [scenes[4][0], scenes[5][0]],
  description: '走進森林的幻境，跳過蘑菇、滑過霧湖，一路爬上大樹的樹冠。',
  objective: '抵達樹冠花園', tip: '踩上紅蘑菇會彈起來；在空中按攻擊，會直接飛向下一朵。',
  times: [145, 180, 230, 320],
}, layOut(10, acts.flatMap(([, pieces]) => pieces)));
