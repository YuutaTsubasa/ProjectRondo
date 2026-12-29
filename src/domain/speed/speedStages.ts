import { OUTDOOR_SPEED_STAGES } from './outdoorStages';
import { FOREST_DREAM } from './forestStage';
import { VOLCANO_DREAM } from './volcanoStage';
import { CITY_DREAM } from './townStages';
import type { StageId } from '../stage/stageIds';
import { coins, createSpeedStage, crossing, crystal, guard, high, layOut, low, pillar, railSet, spike, spring, springUp, type SpeedStage } from './speedStage';

const subtitle = '白色王城 · 高速試煉';

/** The route the user played and approved as a greybox on 2026-12-08, so its numbers are kept as they were. */
const skyway = createSpeedStage({
  id: 'course', number: '01', title: '白宮天廊', subtitle, description: '從前庭一路衝過白宮天廊，用上衝刺、滑鏟、追蹤突進與滑軌，直達海上白塔。',
  objective: '抵達海上白塔', tip: '金幣會補充衝刺能量。能量夠就衝，放開就會馬上慢下來。', times: [56, 70, 90, 120],
}, {
  startY: 70,
  sections: [
    { length: 120 }, { length: 180, turn: 50, climb: -4 }, // start, first bend
    { length: 220, turn: -35 }, // pillars
    { length: 60 }, { length: 200, turn: -40, climb: 4 }, // beams
    { length: 130, climb: -10 }, // guards and pad, downhill
    { length: 150 }, // gap
    { length: 50, climb: 14 }, // spring
    { length: 130, turn: 45 }, { length: 120 }, // upper road, crystal crossing
    { length: 120, turn: 30 }, // far side
    { length: 170, turn: 60, climb: -16 }, { length: 170, turn: -50, climb: -20 }, // rails
    { length: 90 }, { length: 200, turn: -70, climb: -12 }, { length: 200, turn: 60, climb: -6 }, { length: 230 }, // last dash
  ],
  roads: [
    { from: 0, to: 925, half: 7 }, { from: 947, to: 1064, half: 5 }, { from: 1098, to: 1240, half: 6 },
    { from: 1350, to: 1482, half: 6 }, { from: 1826, to: 2190, half: 7 }, { from: 2224, to: 2540, half: 7 },
  ],
  rails: railSet(1478, 1812),
  obstacles: [
    pillar(320, 0), pillar(365, -4.6), pillar(365, 0), pillar(410, 4.6), pillar(410, 0), pillar(465, 0, 4.6),
    low(555), high(620), low(690), high(745),
    spike(1545, 0), spike(1605, -4), spike(1605, 0), spike(1665, 4), spike(1665, 0), spike(1725, -4), spike(1725, 4),
    pillar(1915, -3.5), pillar(1965, 3.5), low(2030), high(2095), pillar(2275, 0, 4.6),
  ],
  targets: [
    guard(815, -3), guard(815, 0), guard(815, 3), guard(850, -2), guard(850, 2),
    crystal(1254, 0), crystal(1271, 1.5), crystal(1288, -1.5), crystal(1305, 1.5), crystal(1322, -1.5), crystal(1339, 0),
    guard(1425, -2), guard(1425, 2), guard(2340, -4), guard(2340, 0), guard(2340, 4),
  ],
  springs: [spring(1060, 5)],
  pads: [{ s: 885, half: 2.5 }, { s: 2150, half: 7 }],
  coins: [
    ...coins(90, 12, 0), ...coins(200, 12, -3, 3), ...coins(345, 4, 4.6), ...coins(392, 4, -4.6), ...coins(490, 8, 0), ...coins(640, 6, 0), ...coins(765, 6, 0),
    ...coins(960, 10, 0), ...coins(1130, 14, 0), ...coins(1365, 8, 0), ...coins(1490, 7, 0), ...coins(1590, 5, 4), ...coins(1650, 5, -4), ...coins(1712, 5, 0),
    ...coins(1840, 10, 0), ...coins(1985, 6, 0), ...coins(2050, 6, 0), ...coins(2230, 5, 0), ...coins(2300, 5, 0), ...coins(2360, 10, 0),
  ],
  checkpoints: [
    { s: 4, label: '白石前庭' }, { s: 280, label: '列柱大道' }, { s: 520, label: '橫梁長廊' }, { s: 775, label: '衛兵坡道' }, { s: 955, label: '躍臺' },
    { s: 1110, label: '上層天橋' }, { s: 1360, label: '水晶彼岸' }, { s: 1845, label: '海上長橋' }, { s: 2232, label: '白塔大道' },
  ],
});

/** Changing lanes: pillars all the way, then on a narrow bridge, then moving. */
const colonnade = createSpeedStage({
  id: 'course-2', number: '02', title: '白柱迴廊', subtitle, description: '石柱一排接一排，有的還會左右移動。看準空隙換線，別讓速度掉下來。',
  objective: '抵達迴廊鐘台', tip: '先看遠一點的那排柱子，金幣會排在空的那一側。', times: [56, 70, 90, 120],
}, layOut(64, [
  { length: 130, checkpoint: [4, '白柱前庭'], coins: [[70, 10, 0]] },
  { length: 220, turn: -45, climb: -4, pillars: [[40, -3.5], [85, 3.5], [130, -3.5], [175, 3.5]], coins: [[28, 4, 3.5], [73, 4, -3.5], [118, 4, 3.5], [163, 4, -3.5]] },
  { length: 220, turn: 60, checkpoint: [10, '雙柱拱門'], pillars: [[50, -4.6], [50, 4.6], [100, 0], [100, 4.6], [150, -4.6], [150, 0], [195, -4.6], [195, 4.6]], coins: [[35, 5, 0], [88, 4, -4.6], [138, 4, 4.6]] },
  { length: 110, climb: -4, guards: [[40, -3], [40, 0], [40, 3]], coins: [[60, 5, 0]], gap: [90, 110] },
  { length: 200, half: 5, turn: -50, checkpoint: [10, '交錯窄橋'], pillars: [[55, -2.6], [100, 2.6], [145, -2.6]], coins: [[43, 4, 2.8], [88, 4, -2.8], [133, 4, 2.8]], gap: [180, 200] },
  { length: 250, half: 7, turn: 70, climb: -6, checkpoint: [10, '流動石柱'], pillars: [[65, 0, 4.6], [130, 0, 4.6], [195, 0, 4.6]], coins: [[25, 5, 0], [85, 5, 0], [150, 5, 0], [212, 5, 0]] },
  { length: 160, low: [50], high: [110], coins: [[64, 5, 0]] },
  { length: 130, climb: -8, checkpoint: [10, '衛兵下坡'], guards: [[50, -2], [50, 2], [85, -4], [85, 0], [85, 4]], pad: 90 },
  { length: 64, halfAfter: 6, gap: [0, 34] },
  { length: 90, checkpoint: [10, '東翼露臺'], coins: [[20, 8, 0]] },
  { length: 170, turn: -55, climb: -8, rails: true, spikes: [[65, 0], [125, -4], [125, 0]], coins: [[15, 5, 0], [110, 5, 4]] },
  { length: 180, turn: 45, climb: -8, rails: true, spikes: [[15, 4], [15, 0], [75, -4], [75, 4]], coins: [[0, 5, -4], [60, 5, 0]] },
  { length: 240, half: 7, turn: 40, checkpoint: [14, '最後列柱'], pillars: [[70, 0], [115, -4.6], [115, 0], [160, 0, 4.6], [205, -4.6], [205, 4.6]], coins: [[58, 4, 4], [103, 4, 4.6], [192, 5, 0]] },
  { length: 200, coins: [[10, 12, 0]], guards: [[95, -3], [95, 3]] },
]));

/** Climbing: springs and steps up to the top, then the whole height again as one long descent. */
const terraces = createSpeedStage({
  id: 'course-3', number: '03', title: '晨光階庭', subtitle, description: '踩著彈簧一層層登上階庭，到了最高處再一口氣衝下長坡。',
  objective: '從最高處衝到海濱終點', tip: '彈簧會把你送到上一層。下坡時衝刺最划算。', times: [58, 72, 92, 122],
}, layOut(18, [
  { length: 120, checkpoint: [4, '晨光前庭'], coins: [[60, 8, 0]] },
  { length: 180, turn: 45, climb: 6, low: [60, 100, 140], coins: [[72, 3, 0], [112, 3, 0]] },
  { length: 60, coins: [[10, 7, 0]] }, { ...springUp, halfAfter: 6 },
  { length: 190, turn: -60, checkpoint: [10, '第一階庭'], high: [70], guards: [[115, -3], [115, 0], [115, 3]], low: [160], coins: [[25, 5, 0], [82, 4, 0]] },
  { length: 50, coins: [[6, 6, 0]] }, springUp,
  { length: 170, turn: -50, climb: 4, checkpoint: [10, '高架花台'], pillars: [[60, -3.6], [100, 3.6], [140, -3.6]], coins: [[48, 4, 3.4], [88, 4, -3.4], [128, 4, 3.4]] },
  crossing([0, 2, 0, -2, 0], { turn: 20, climb: 5 }),
  { length: 120, turn: 40, checkpoint: [12, '雲上休臺'], low: [60], coins: [[20, 5, 0], [72, 5, 0]] }, springUp,
  { length: 160, turn: 40, checkpoint: [10, '晨光上庭'], low: [45], high: [105], coins: [[58, 5, 0], [117, 5, 0]] },
  { length: 190, turn: 55, climb: -18, rails: true, spikes: [[70, 0], [130, 4], [130, 0]], coins: [[15, 6, 0], [112, 5, -4]] },
  { length: 180, turn: -60, climb: -18, rails: true, spikes: [[20, -4], [20, 0], [80, -4], [80, 4]], coins: [[2, 5, 4], [65, 5, 0]] },
  { length: 240, half: 7, turn: -60, climb: -14, checkpoint: [14, '長坡'], pillars: [[70, 0], [130, -4.6], [130, 4.6], [190, 0, 4.6]], coins: [[30, 5, 4], [112, 6, 0]] },
  { length: 130, climb: -10, guards: [[40, -4], [40, 0], [40, 4], [70, -2], [70, 2]], pad: 90 },
  { length: 60, gap: [0, 34] },
  { length: 180, turn: 30, checkpoint: [8, '海濱大道'], high: [60], low: [115], coins: [[72, 6, 0], [128, 6, 0]] },
  { length: 160, coins: [[0, 13, 0]] },
]));

/** Three crystal crossings, each longer and more bent than the last, with rails between them. */
const starway = createSpeedStage({
  id: 'course-4', number: '04', title: '水晶星廊', subtitle, description: '三段越來越長的水晶星橋，中間用滑軌相連，在空中一顆接一顆突進。',
  objective: '抵達星冠終台', tip: '擊中水晶會往上彈，等準星出現再按一次，不用急。', times: [56, 70, 92, 122],
}, layOut(80, [
  { length: 130, checkpoint: [4, '星廊前庭'], coins: [[60, 11, 0]] },
  { length: 170, turn: -40, pillars: [[60, 0], [110, -4.6], [110, 4.6]], coins: [[92, 6, 0]] },
  { length: 80, checkpoint: [8, '西行出發台'], coins: [[20, 8, 0]] },
  crossing([0, 1.5, -1.5, 0], { turn: -15 }),
  { length: 150, half: 6, checkpoint: [12, '西翼星台'], turn: 40, guards: [[70, -2], [70, 2]], high: [115], coins: [[20, 7, 0]] },
  { length: 170, turn: 60, climb: -12, rails: true, spikes: [[70, 0], [130, 0], [130, 4]], coins: [[15, 6, 0], [115, 5, -4]] },
  { length: 170, turn: -45, climb: -10, rails: true, spikes: [[20, -4], [20, 4], [80, 0], [80, -4]], coins: [[5, 5, 0], [66, 5, 4]] },
  { length: 130, checkpoint: [14, '星光中庭'], low: [70], coins: [[25, 5, 0], [84, 6, 0]] },
  crossing([0, 2.5, 4, 2.5, 0, -2.5, 0], { turn: 50, climb: 4 }),
  { length: 110, turn: 25, checkpoint: [12, '東翼星台'], guards: [[65, -3], [65, 0], [65, 3]], coins: [[78, 5, 0]] }, springUp,
  { length: 170, turn: -50, checkpoint: [10, '回光露臺'], pillars: [[60, 0, 3.6], [120, 0, 3.6]], coins: [[75, 5, 0], [132, 6, 0]] },
  crossing([0, -2.5, 2.5, -2.5, 2.5, -2.5, 2.5, 0, 0], { turn: -70, climb: -6 }),
  { length: 160, turn: -30, checkpoint: [12, '星冠坡道'], climb: -8, low: [50], high: [125], coins: [[65, 6, 0]] },
  { length: 160, turn: 50, climb: -12, rails: true, spikes: [[60, -4], [60, 0], [110, 4], [110, 0]], coins: [[45, 5, 4], [96, 5, -4]] },
  { length: 130, half: 7, checkpoint: [14, '終台前橋'], pillars: [[70, -4.6], [70, 0]], coins: [[58, 5, 4.6]] },
  { length: 170, coins: [[0, 14, 0]] },
]));

/** Everything at once, with a full turn down around the crown tower in the middle. */
const crown = createSpeedStage({
  id: 'course-5', number: '05', title: '王冠巡禮', subtitle, description: '最長的一關：繞著王冠塔盤旋而下，把學過的動作全部串在一起。',
  objective: '抵達王冠終庭', tip: '每一段都能不停下來通過。撞到只會慢下來，繼續跑就好。', times: [68, 84, 108, 140], circled: [824, 1484],
}, layOut(96, [
  { length: 120, checkpoint: [4, '巡禮起點'], coins: [[50, 11, 0]] },
  { length: 190, turn: -35, climb: -4, pillars: [[50, 0], [95, 0, 4.6], [145, -4.6], [145, 0]], coins: [[62, 5, 0], [132, 5, 4.6]] },
  { length: 150, checkpoint: [10, '銀翼哨台'], low: [40], high: [100], guards: [[135, -3], [135, 0], [135, 3]], coins: [[62, 5, 0]] },
  { length: 84, pad: 12, gap: [50, 84] },
  { length: 60, checkpoint: [10, '東冠露臺'], coins: [[15, 7, 0]] },
  crossing([0, 2, -2, 2, -2, 0], { turn: -25 }),
  { length: 110, checkpoint: [12, '王冠塔門'], low: [70], coins: [[20, 7, 0]] },
  // The full turn round the tower, 24 m down.
  { length: 330, turn: 180, climb: -12, pillars: [[70, -4.6], [70, 0], [130, 4.6], [130, 0], [190, 0, 4.6]], high: [250], guards: [[300, -3], [300, 3]], coins: [[55, 5, 4.6], [115, 5, -4.6], [205, 6, 0], [262, 5, 0]] },
  { length: 330, turn: 180, climb: -12, checkpoint: [10, '王冠迴旋'], low: [60], pillars: [[120, -4.6], [120, 4.6], [180, 0, 4.6]], high: [235], guards: [[290, -4], [290, 0], [290, 4]], coins: [[72, 6, 0], [132, 6, 0], [248, 5, 0]] },
  { length: 110, turn: -20, climb: -4, checkpoint: [10, '巡禮中庭'], coins: [[20, 12, 0]] }, { ...springUp, halfAfter: 6 },
  { length: 130, turn: -40, checkpoint: [10, '西冠露臺'], guards: [[60, -2], [60, 2]], coins: [[72, 6, 0]] },
  { length: 170, turn: -50, climb: -14, rails: true, spikes: [[60, 0], [110, 4], [110, 0], [155, -4], [155, 4]], coins: [[15, 5, 0], [95, 5, -4], [142, 5, 0]] },
  { length: 190, turn: 60, climb: -14, rails: true, spikes: [[40, 0], [40, 4], [90, 0], [90, -4], [135, 4]], coins: [[24, 5, -4], [75, 5, 4]] },
  { length: 130, checkpoint: [14, '星橋前臺'], high: [70], coins: [[84, 6, 0]] },
  crossing([0, -2.5, 0, 2.5, 0, -2.5, 0], { turn: 40, climb: -6 }),
  { length: 200, half: 7, turn: 30, climb: -6, checkpoint: [12, '王冠大道'], pillars: [[70, 0, 4.6], [125, -4.6], [125, 4.6]], guards: [[170, -4], [170, 0], [170, 4]], coins: [[85, 10, 0]] },
  { length: 124, pad: 50, gap: [90, 124] },
  { length: 220, checkpoint: [10, '王冠終庭'], coins: [[20, 17, 0]] },
]));

export const SPEED_STAGES: readonly (SpeedStage & { readonly id: StageId })[] = [skyway, colonnade, terraces, starway, crown];
/** Each region's main stage. */
export const TOWN_SPEED_STAGES: readonly (SpeedStage & { readonly id: StageId })[] = [CITY_DREAM, FOREST_DREAM, VOLCANO_DREAM];
export { OUTDOOR_SPEED_STAGES };
/** Finds a course in the city or outside it. */
export function getSpeedStage(id = 'course'): SpeedStage {
  const stage = [...SPEED_STAGES, ...OUTDOOR_SPEED_STAGES, ...TOWN_SPEED_STAGES].find(s => s.id === id);
  if (!stage) throw new Error(`Unknown stage ${id}`);
  return stage;
}
