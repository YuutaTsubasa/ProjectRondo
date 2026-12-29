import { createSpeedStage, crossing, layOut, sceneStarts, type Act, type Piece } from './speedStage';
import { mushroom } from './forestStage';
import { held, lap, ledge, round, sideSpring } from './townStages';

/**
 * The volcanic lands' main stage (docs/design/volcano-stage.md), a dream of them as the forest's is of the forest. Down
 * the hot-spring town's street, side-on up terraces of pools from geyser to geyser, along a river of lava, through a cave
 * with the lava coming on behind, up round the crater's spire with it rising below, and out over the rim to an open-air bath.
 */

/** A geyser, which throws the knight to the next terrace as a mushroom does, 2 m higher. */
const geyser = (more: Partial<Piece> = {}): Piece => mushroom({ side: true, ...more });
/** A stronger one, up to a terrace 6 m higher. In the air as long as over the others, so it comes down in the same place. */
const tallGeyser = (more: Partial<Piece> = {}): Piece => mushroom({ side: true, climb: 6, launch: [27.4, 26], ...more });

/** The lava in the cave: a run keeps ahead of it, and two stumbles in a row do not. */
const CHASE = [28, 48] as const;
/** The lava in the crater: slow, since the way up has jumps and gates in it, but close below. */
const RISING = [11, 36] as const;
const chased = (piece: Piece): Piece => ({ ...piece, surge: CHASE });
const rising = (pieces: readonly Piece[]): Piece[] => pieces.map(piece => ({ ...piece, surge: RISING }));

/** Act one: up the hot-spring town's street, between its timber houses. */
const spa: Piece[] = [
  { length: 110, half: 6, checkpoint: [6, '湯街口'], coins: [[40, 10, 0]] },
  { length: 170, turn: -35, climb: 4, low: [60], high: [125], coins: [[18, 5, 0], [78, 5, 0], [138, 4, 0]] },
  { length: 180, turn: 50, climb: 3, checkpoint: [10, '燈籠坡'], pillars: [[60, 2.6], [105, -2.6], [150, 2.6]], coins: [[48, 4, -2.6], [93, 4, 2.6], [138, 4, -2.6]] },
  { length: 140, guards: [[50, -2], [50, 2]], gate: [90, 'lock'], coins: [[100, 6, 0]] },
  { length: 170, turn: -40, high: [45], low: [110], gate: [80, 'drop', .5], coins: [[122, 6, 0]] },
  { length: 84, pad: 12, gap: [50, 84] },
  { length: 160, turn: 35, checkpoint: [10, '大浴場前'], guards: [[70, -3], [70, 0], [70, 3]], high: [125], coins: [[20, 7, 0]] },
  { length: 60, halfAfter: 3, gap: [40, 60], coins: [[10, 4, 0]] },
];

/** Act two: side-on up the pools' pale terraces, thrown from one to the next by geysers. */
const terrace: Piece[] = [
  { length: 50, side: true, checkpoint: [4, '石灰棚'], coins: [[16, 4, 0]] },
  geyser(), geyser(), geyser(),
  { length: 64, side: true, guards: [[24, 0]], gate: [36, 'lock'], coins: [[44, 3, 0]] },
  ledge(), { length: 26, side: true, coins: [[6, 3, 0]] }, ledge(), { length: 60, side: true, low: [24] }, ledge(),
  { length: 50, side: true, checkpoint: [4, '大間歇泉'], coins: [[16, 4, 0]] },
  tallGeyser(), tallGeyser(), tallGeyser(), tallGeyser(),
  { length: 60, side: true, coins: [[20, 4, 0]] },
];

/** Act three: down to the river of lava, over it on crystals and from geyser to geyser, and along it on a mine's rails. */
const river: Piece[] = [
  { length: 50, halfAfter: 6, climb: -10, gap: [20, 44] },
  { length: 180, turn: -50, climb: -24, checkpoint: [10, '熔岩河'], pillars: [[70, 0, 3], [130, 0, 3]], coins: [[24, 6, 0], [84, 5, 0], [144, 5, 0]] },
  crossing([0, -1.5, 1.5, -1.5, 1.5, 0]),
  { length: 150, half: 5, turn: -30, checkpoint: [10, '黑石渡'], guards: [[60, -2], [60, 2]], gate: [100, 'lock'], coins: [[110, 6, 0]] },
  mushroom(), mushroom(), mushroom(),
  { length: 60, checkpoint: [6, '礦車道'], coins: [[20, 5, 0]] },
  { length: 170, turn: 50, climb: -6, rails: true, spikes: [[70, 0], [125, -4], [125, 0]], coins: [[15, 5, 0], [105, 5, 4]] },
  { length: 180, turn: 45, climb: 8, rails: true, spikes: [[40, 4], [40, 0], [100, -4], [100, 4]], coins: [[10, 5, -4], [70, 5, 0]] },
  { length: 150, half: 7, turn: -30, checkpoint: [14, '採石場'], gate: [60, 'drop', 1], high: [105], coins: [[20, 6, 0], [118, 4, 0]] },
  { length: 84, pad: 12, gap: [50, 84] },
];

/** The chase through the cave. */
const chase: Piece[] = [
  { length: 170, turn: 35, climb: 3, low: [70], pillars: [[130, -4.6], [130, 4.6]], coins: [[20, 6, 0], [84, 6, 0], [142, 4, 0]] },
  { length: 170, turn: -60, climb: 4, high: [50], pillars: [[105, 0], [150, -4.6], [150, 0]], coins: [[66, 4, 4], [112, 8, 4.4]] },
  { length: 84, pad: 12, gap: [50, 84] },
  { length: 180, turn: 45, climb: 3, checkpoint: [10, '洞中天光'], gate: [70, 'drop', 1.2], low: [125], coins: [[22, 6, 0], [138, 6, 0]] },
  { length: 170, turn: -40, climb: 4, pillars: [[55, -4.6, 2], [110, 4.6, 2]], high: [145], coins: [[30, 5, 3], [80, 5, -3]] },
  { length: 60, halfAfter: 3, gap: [40, 60], coins: [[10, 4, 0]] },
];
/** Act four: through the cave the lava once ran through, and runs through again behind the knight. */
const cave: Piece[] = [
  { length: 60, checkpoint: [8, '熔岩洞'], coins: [[24, 5, 0]] },
  ...chase.map(chased),
];

/** Act five: side-on up the crater's wall and three turns round its spire, the lava coming up below. */
const crater: Piece[] = [
  { length: 50, side: true, checkpoint: [4, '火口'], coins: [[16, 4, 0]] },
  sideSpring(), { length: 40, side: true, coins: [[8, 4, 0]] },
  ledge(), { length: 24, side: true }, ledge(), { length: 74, side: true, guards: [[22, 0], [32, 0]], gate: [44, 'lock'], coins: [[54, 3, 0]] },
  round(30, { checkpoint: [4, '火口尖塔'], coins: [[10, 3, 0]] }),
  ...rising([
    ...lap([{ coins: [[8, 3, 0]] }, { gate: [12, 'drop', 1.5] }, { coins: [[6, 3, 0]] }, { ...held, coins: [[6, 3, 0]] }]),
    ...lap([{ checkpoint: [2, '赤壁'], coins: [[8, 3, 0]] }, { high: [12] }, { coins: [[6, 3, 0]] }, held]),
    ...lap([{ checkpoint: [2, '火口緣'], coins: [[8, 3, 0]] }, { gate: [12, 'drop', .3] }, { coins: [[6, 3, 0]] }, held]),
  ]),
  round(30, { coins: [[8, 3, 0]] }),
];

/** Act six: out over the rim and down the outer slope in the evening light, to an open-air bath over the sea of cloud. */
const rim: Piece[] = [
  { length: 50, halfAfter: 7, gap: [30, 50] },
  { length: 170, turn: 30, climb: -12, checkpoint: [10, '外輪山'], low: [55], high: [130], coins: [[14, 6, 0], [76, 6, 0]] },
  { length: 180, turn: 40, climb: -16, rails: true, spikes: [[60, 0], [60, -4], [120, 4], [120, 0]], coins: [[40, 4, 4], [96, 4, -4]] },
  { length: 160, turn: -30, checkpoint: [14, '芒草坡'], pillars: [[60, -4.6], [60, 4.6], [115, 0, 4.6]], coins: [[36, 8, 0]] },
  { length: 84, pad: 12, gap: [50, 84] },
  { length: 200, checkpoint: [10, '天空之湯'], coins: [[20, 14, 0]] },
];

const acts: readonly Act[] = [['spa', spa], ['terrace', terrace], ['river', river], ['cave', cave], ['crater', crater], ['rim', rim]];
const scenes = sceneStarts(acts);
/** The turns round the spire begin after the crater's wall. */
const climb = scenes[4][0] + crater.slice(0, crater.findIndex(p => p.steady)).reduce((sum, p) => sum + p.length, 0);

export const VOLCANO_DREAM = createSpeedStage({
  id: 'town-3', number: 'A3', title: '湯火縱走', subtitle: '火山地區 · 主關卡', theme: 'volcano', scenes,
  circled: [climb, scenes[5][0]],
  description: '從溫泉街跑進火山的幻境，乘著間歇泉往上，在熔岩追上來之前衝出火口。',
  objective: '抵達天空之湯', tip: '熔岩從後面湧來時別回頭；被追上會回到上一個紀錄點。',
  times: [150, 185, 235, 330],
}, layOut(10, acts.flatMap(([, pieces]) => pieces)));
