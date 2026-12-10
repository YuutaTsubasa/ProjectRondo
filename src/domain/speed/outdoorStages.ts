import { createSpeedStage, crossing, layOut, springUp, type OutdoorCourseId, type SpeedStage } from './speedStage';

/**
 * The second set of courses, out past the white city's south gate: three over the meadow and its ridge,
 * two along the beach and the sea cliffs. They start gentler than the city's and build to the longest run yet.
 */
const subtitle = '南門郊野 · 高速試煉';

/** A gentle first run over rolling grass: a little of everything, on a wide path. */
const hills = createSpeedStage({
  id: 'course-2-1', number: '2-1', title: '青草丘道', subtitle, theme: 'meadow',
  description: '出了南門，沿著寬闊的草原小路一路起伏。立石、倒木和小溪都不難，先把速度跑起來。',
  objective: '抵達丘道盡頭', tip: '路很寬，看到立石提早換線就好。跳過倒木，從藍色布幔底下滑過去。', times: [52, 66, 84, 112],
}, layOut(40, [
  { length: 140, half: 8, checkpoint: [4, '南門外'], coins: [[60, 12, 0]] },
  { length: 200, turn: 35, climb: 4, pillars: [[60, -4], [120, 4], [170, -4]], coins: [[45, 4, 4], [105, 4, -4], [155, 4, 4]] },
  { length: 170, turn: -30, checkpoint: [10, '石環小徑'], low: [50], high: [110], coins: [[64, 5, 0], [126, 5, 0]] },
  { length: 130, climb: -4, guards: [[50, -3], [50, 0], [50, 3]], coins: [[66, 4, 0]], pad: 90 },
  { length: 64, gap: [0, 34] },
  { length: 90, checkpoint: [10, '小溪對岸'], coins: [[20, 8, 0]] },
  { length: 60, coins: [[10, 7, 0]] }, springUp,
  { length: 180, turn: 40, checkpoint: [10, '丘頂草坪'], pillars: [[70, 0, 4], [130, -4], [130, 4]], coins: [[24, 6, 0], [112, 3, 0]] },
  crossing([0, 1.5, 0], { turn: -15 }),
  { length: 150, turn: -30, checkpoint: [12, '溪谷彼岸'], guards: [[70, -2], [70, 2]], coins: [[20, 6, 0], [90, 6, 0]] },
  { length: 180, turn: 40, climb: -10, rails: true, spikes: [[70, 0], [130, 4], [130, 0]], coins: [[15, 6, 0], [112, 5, -4]] },
  { length: 200, turn: -40, checkpoint: [14, '野花斜坡'], low: [60], high: [130], guards: [[175, -3], [175, 3]], coins: [[75, 6, 0], [145, 4, 0]] },
  { length: 190, turn: 45, climb: -6, pillars: [[50, -4], [95, 4], [145, 0, 4]], coins: [[35, 4, 4], [80, 4, -4], [160, 4, 0]] },
  { length: 150, turn: -20, high: [40], guards: [[100, -3], [100, 0], [100, 3]], coins: [[55, 6, 0]] },
  { length: 230, coins: [[10, 16, 0]] },
]));

/** Lane changes: rings of standing stones, some of them drifting, and narrow plank bridges over the brooks. */
const rings = createSpeedStage({
  id: 'course-2-2', number: '2-2', title: '石環高原', subtitle, theme: 'meadow',
  description: '高原上立著一圈又一圈的白石，有的還會緩緩移動。穿過石環、踩上窄木橋，別讓速度掉下來。',
  objective: '抵達高原石環', tip: '看遠一點的那排立石，金幣會排在空的那一側。窄橋上不用急著換線。', times: [58, 74, 94, 124],
}, layOut(52, [
  { length: 130, checkpoint: [4, '高原入口'], coins: [[60, 10, 0]] },
  { length: 220, turn: 45, climb: 6, pillars: [[40, -3.5], [85, 3.5], [130, -3.5], [175, 3.5]], coins: [[28, 4, 3.5], [73, 4, -3.5], [118, 4, 3.5], [163, 4, -3.5]] },
  { length: 220, turn: -50, checkpoint: [10, '第一石環'], pillars: [[50, -4.6], [50, 4.6], [100, 0], [100, 4.6], [150, -4.6], [150, 0], [195, -4.6], [195, 4.6]], coins: [[35, 5, 0], [88, 4, -4.6], [138, 4, 4.6]] },
  { length: 110, climb: -4, guards: [[40, -3], [40, 0], [40, 3]], coins: [[60, 5, 0]], gap: [90, 110] },
  { length: 200, half: 5, turn: 45, checkpoint: [10, '溪上窄橋'], pillars: [[55, -2.6], [100, 2.6], [145, -2.6]], coins: [[43, 4, 2.8], [88, 4, -2.8], [133, 4, 2.8]], gap: [180, 200] },
  { length: 250, half: 7, turn: -60, climb: 4, checkpoint: [10, '流動立石'], pillars: [[65, 0, 4.6], [130, 0, 4.6], [195, 0, 4.6]], coins: [[25, 5, 0], [85, 5, 0], [150, 5, 0], [212, 5, 0]] },
  { length: 160, low: [50], high: [110], coins: [[64, 5, 0]] },
  { length: 60, coins: [[10, 7, 0]] }, { ...springUp, halfAfter: 6 },
  { length: 150, turn: 50, checkpoint: [10, '石環高台'], guards: [[60, -2], [60, 2]], coins: [[80, 6, 0]] },
  crossing([0, 2, 0, -2], { turn: 15 }),
  { length: 130, half: 7, turn: 25, checkpoint: [12, '東側石環'], climb: -6, guards: [[50, -4], [50, 0], [50, 4], [85, -2], [85, 2]], pad: 90 },
  { length: 64, gap: [0, 34] },
  { length: 70, checkpoint: [10, '牧草緩坡'], coins: [[20, 7, 0]] },
  { length: 170, turn: -45, climb: -10, rails: true, spikes: [[65, 0], [125, -4], [125, 0]], coins: [[15, 5, 0], [110, 5, 4]] },
  { length: 240, half: 7, turn: -40, checkpoint: [14, '最後石環'], pillars: [[70, 0], [115, -4.6], [115, 0], [160, 0, 4.6], [205, -4.6], [205, 4.6]], coins: [[58, 4, 4], [103, 4, 4.6], [192, 5, 0]] },
  { length: 200, coins: [[10, 12, 0]], guards: [[95, -3], [95, 3]] },
]));

/** Climbing: springs up the ridge's terraces to the watchtower, then the whole height again down rails along the crest. */
const ridge = createSpeedStage({
  id: 'course-2-3', number: '2-3', title: '瞭望山脊', subtitle, theme: 'meadow',
  description: '踩著彈簧一層層登上山脊，越過山谷的水晶，在瞭望塔下沿著稜線的滑軌一路衝下來。',
  objective: '從瞭望塔衝下山腳', tip: '彈簧會把你送上一層。滑軌上看到尖刺就往旁邊的軌道跳。', times: [57, 72, 92, 122],
}, layOut(30, [
  { length: 120, checkpoint: [4, '山腳草地'], coins: [[60, 8, 0]] },
  { length: 180, turn: -40, climb: 6, pillars: [[60, 0], [110, -4.6], [110, 4.6]], low: [160], coins: [[30, 4, 0], [92, 5, 0]] },
  { length: 60, coins: [[10, 7, 0]] }, { ...springUp, halfAfter: 6 },
  { length: 190, turn: 50, checkpoint: [10, '第一段坡台'], high: [70], guards: [[115, -3], [115, 0], [115, 3]], low: [160], coins: [[25, 5, 0], [82, 4, 0]] },
  { length: 50, coins: [[6, 6, 0]] }, springUp,
  { length: 170, turn: 45, climb: 4, checkpoint: [10, '山腰樹林'], pillars: [[60, 0, 3.6], [125, 0, 3.6]], coins: [[75, 5, 0], [140, 5, 0]] },
  crossing([0, 2, 0, -2, 0], { turn: -20, climb: 5 }),
  { length: 120, turn: -40, checkpoint: [12, '山谷彼岸'], low: [60], coins: [[20, 5, 0], [72, 5, 0]] }, springUp,
  { length: 160, turn: -30, checkpoint: [10, '瞭望塔下'], low: [45], high: [105], coins: [[58, 5, 0], [117, 5, 0]] },
  { length: 190, turn: -55, climb: -18, rails: true, spikes: [[70, 0], [130, 4], [130, 0]], coins: [[15, 6, 0], [112, 5, -4]] },
  { length: 180, turn: 50, climb: -18, rails: true, spikes: [[20, -4], [20, 0], [80, -4], [80, 4]], coins: [[2, 5, 4], [65, 5, 0]] },
  { length: 240, half: 7, turn: 50, climb: -14, checkpoint: [14, '稜線長坡'], pillars: [[70, 0], [130, -4.6], [130, 4.6], [190, 0, 4.6]], coins: [[30, 5, 4], [112, 6, 0]] },
  { length: 130, climb: -10, guards: [[40, -4], [40, 0], [40, 4], [70, -2], [70, 2]], pad: 90 },
  { length: 60, gap: [0, 34] },
  { length: 180, turn: -30, checkpoint: [8, '山腳牧場'], high: [60], low: [115], coins: [[72, 6, 0], [128, 6, 0]] },
  { length: 160, coins: [[0, 13, 0]] },
]));

/** Crystal crossings over the cove's inlets, between boardwalks along the beach and a rail round the bay. */
const tide = createSpeedStage({
  id: 'course-2-4', number: '2-4', title: '潮音海岸', subtitle, theme: 'coast',
  description: '沿著沙灘的木棧道奔跑，在海灣的水口上方一顆接一顆突進水晶，再順著滑軌繞過整片海灣。',
  objective: '抵達海灣棧橋', tip: '擊中水晶會往上彈，等準星出現再按一次。掉進海裡會回到上一個紀錄點。', times: [52, 66, 86, 116],
}, layOut(22, [
  { length: 130, checkpoint: [4, '沙灘入口'], coins: [[60, 11, 0]] },
  { length: 170, turn: 40, pillars: [[60, 0], [110, -4.6], [110, 4.6]], coins: [[92, 6, 0]] },
  { length: 80, checkpoint: [8, '第一水口'], coins: [[20, 8, 0]] },
  crossing([0, 1.5, -1.5, 0], { turn: 15 }),
  { length: 150, half: 6, checkpoint: [12, '漂流木灘'], turn: -40, guards: [[70, -2], [70, 2]], high: [115], coins: [[20, 7, 0]] },
  { length: 170, turn: -55, climb: -6, rails: true, spikes: [[70, 0], [130, 0], [130, 4]], coins: [[15, 6, 0], [115, 5, -4]] },
  { length: 170, turn: 40, climb: -4, rails: true, spikes: [[20, -4], [20, 4], [80, 0], [80, -4]], coins: [[5, 5, 0], [66, 5, 4]] },
  { length: 130, checkpoint: [14, '海灣棧道'], low: [70], coins: [[25, 5, 0], [84, 6, 0]] },
  crossing([0, 2.5, 4, 2.5, 0, -2.5, 0], { turn: -45, climb: 4 }),
  { length: 110, turn: -20, checkpoint: [12, '礁岩平台'], guards: [[65, -3], [65, 0], [65, 3]], coins: [[78, 5, 0]] }, springUp,
  { length: 170, turn: 50, checkpoint: [10, '岬角小路'], pillars: [[60, 0, 3.6], [120, 0, 3.6]], coins: [[75, 5, 0], [132, 6, 0]] },
  crossing([0, -2.5, 2.5, -2.5, 2.5, -2.5, 0], { turn: 60, climb: -6 }),
  { length: 160, half: 7, turn: 30, checkpoint: [12, '回程沙丘'], climb: -6, low: [50], high: [125], coins: [[65, 6, 0]] },
  { length: 130, pillars: [[50, -4.6], [50, 0]], guards: [[100, -3], [100, 3]], coins: [[38, 5, 4.6]], pad: 120 },
  { length: 64, gap: [0, 34] },
  { length: 190, checkpoint: [10, '棧橋大道'], coins: [[0, 15, 0]] },
]));

/** The finale: everything at once along the sea cliffs, round the headland and down to the lighthouse. */
const cliffs = createSpeedStage({
  id: 'course-2-5', number: '2-5', title: '燈塔斷崖', subtitle, theme: 'coast',
  description: '最長的一段：沿著海邊斷崖繞過岬角，飛越海上的水晶與滑軌，一路奔向燈塔。',
  objective: '抵達海角燈塔', tip: '每一段都能不停下來通過。撞到只會慢下來，繼續跑就好。', times: [66, 82, 104, 136],
}, layOut(36, [
  { length: 120, checkpoint: [4, '斷崖步道'], coins: [[50, 11, 0]] },
  { length: 190, turn: 35, climb: -4, pillars: [[50, 0], [95, 0, 4.6], [145, -4.6], [145, 0]], coins: [[62, 5, 0], [132, 5, 4.6]] },
  { length: 150, checkpoint: [10, '海鳥岩'], low: [40], high: [100], guards: [[135, -3], [135, 0], [135, 3]], coins: [[62, 5, 0]] },
  { length: 84, pad: 12, gap: [50, 84] },
  { length: 60, checkpoint: [10, '斷崖缺口'], coins: [[15, 7, 0]] },
  crossing([0, 2, -2, 2, -2, 0], { turn: 25 }),
  { length: 110, checkpoint: [12, '岬角入口'], low: [70], coins: [[20, 7, 0]] },
  { length: 300, turn: -90, climb: -6, pillars: [[70, -4.6], [70, 0], [130, 4.6], [130, 0], [190, 0, 4.6]], high: [250], coins: [[55, 5, 4.6], [115, 5, -4.6], [205, 6, 0], [262, 5, 0]] },
  { length: 280, turn: -60, climb: -4, checkpoint: [10, '岬角繞行'], low: [60], pillars: [[120, -4.6], [120, 4.6], [180, 0, 4.6]], guards: [[240, -4], [240, 0], [240, 4]], coins: [[72, 6, 0], [132, 6, 0]] },
  { length: 110, turn: 20, checkpoint: [10, '海蝕平台'], coins: [[20, 12, 0]] }, { ...springUp, halfAfter: 6 },
  { length: 130, turn: 40, checkpoint: [10, '崖頂草地'], guards: [[60, -2], [60, 2]], coins: [[72, 6, 0]] },
  { length: 170, turn: 50, climb: -12, rails: true, spikes: [[60, 0], [110, 4], [110, 0], [155, -4], [155, 4]], coins: [[15, 5, 0], [95, 5, -4], [142, 5, 0]] },
  { length: 190, turn: -55, climb: -10, rails: true, spikes: [[40, 0], [40, 4], [90, 0], [90, -4], [135, 4]], coins: [[24, 5, -4], [75, 5, 4]] },
  { length: 130, checkpoint: [14, '海上石台'], high: [70], coins: [[84, 6, 0]] },
  crossing([0, -2.5, 0, 2.5, 0, -2.5, 0], { turn: -40, climb: -2 }),
  { length: 200, half: 7, turn: -30, checkpoint: [12, '燈塔前坡'], pillars: [[70, 0, 4.6], [125, -4.6], [125, 4.6]], guards: [[170, -4], [170, 0], [170, 4]], coins: [[85, 10, 0]] },
  { length: 124, pad: 50, gap: [90, 124] },
  { length: 220, checkpoint: [10, '海角燈塔'], coins: [[20, 17, 0]] },
]));

export const OUTDOOR_SPEED_STAGES: readonly (SpeedStage & { readonly id: OutdoorCourseId })[] = [hills, rings, ridge, tide, cliffs];
