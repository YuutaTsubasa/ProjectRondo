import one from '../../../public/palace/stage-1-1.json';
import two from '../../../public/palace/stage-1-2.json';
import three from '../../../public/palace/stage-1-3.json';
import four from '../../../public/palace/stage-1-4.json';
import five from '../../../public/palace/stage-1-5.json';
import forestOne from '../../../public/palace/stage-2-1.json';
import forestTwo from '../../../public/palace/stage-2-2.json';
import forestThree from '../../../public/palace/stage-2-3.json';
import forestFour from '../../../public/palace/stage-2-4.json';
import forestFive from '../../../public/palace/stage-2-5.json';
import {PALACE_LAYOUT,convertPalaceLayout,type PalaceLayout,type PalaceStageSource} from './palaceLayout';
export type PalaceStageId='palace'|'palace-1-2'|'palace-1-3'|'palace-1-4'|'palace-1-5'
 |'palace-2-1'|'palace-2-2'|'palace-2-3'|'palace-2-4'|'palace-2-5';
/** World 1 is the white palace above the clouds; World 2 the green forest sanctuary. */
export type PalaceTheme='white-palace'|'emerald-sanctuary';
export interface PalaceStage {
 readonly id:PalaceStageId;readonly number:string;readonly title:string;readonly description:string;
 readonly times:readonly [number,number,number,number];readonly layout:PalaceLayout;readonly theme:PalaceTheme;
}
interface StageText {readonly title:string;readonly description:string}
// 1-2..1-5 titles are the pinned source's zhHant subtitles; 1-1 keeps its Rondo name.
const palaceText:readonly StageText[]=[
 {title:'蒼穹迴廊',description:'穿越守衛迴廊，沿引水道抵達末端閘門。'},
 {title:'蒼藍中庭',description:'追擊蒼藍核心，越過中庭的連續斷橋。'},
 {title:'天空露台',description:'沿空中核心攀上露台，選擇高處路線前進。'},
 {title:'拱橋',description:'穿越守衛與拱橋，沿蒼藍光芒躍過高處缺口。'},
 {title:'空中花園',description:'串連宮殿的長程試煉，穿越四座紀錄點抵達花園。'},
];
// 2-2..2-5 follow the source's zhHant subtitles; 2-1 ("Thornwake Steps", 刺醒階梯 there) reads better as 荊棘石階.
const sanctuaryText:readonly StageText[]=[
 {title:'荊棘石階',description:'避開林間的荊棘，搭上第一座升降台穿過森林。'},
 {title:'藤蔓渡台',description:'看準往返渡台的時機，越過一道道荊棘深谷。'},
 {title:'荊棘奔路',description:'沿蒼藍核心飛越荊棘叢，在移動平台間一路疾行。'},
 {title:'樹冠升降',description:'乘升降台攀上樹冠，再沿浮台降回林間地面。'},
 {title:'聖林試煉',description:'串連聖林所有機關的長程試煉，穿越三座紀錄點抵達終點。'},
];
const stage=(source:PalaceStageSource,text:StageText,theme:PalaceTheme,layout=convertPalaceLayout(source)):PalaceStage=>({
 id:source.id==='1-1'?'palace':`palace-${source.id}` as PalaceStageId,number:source.id,title:text.title,description:text.description,
 times:[source.rankTargets.sTime,source.rankTargets.aTime,source.rankTargets.bTime,source.rankTargets.cTime],layout,theme,
});
export const PALACE_STAGES:readonly PalaceStage[]=[
 ...[one,two,three,four,five].map((source,i)=>stage(source,palaceText[i]!,'white-palace',i===0?PALACE_LAYOUT:undefined)),
 ...[forestOne,forestTwo,forestThree,forestFour,forestFive].map((source,i)=>stage(source,sanctuaryText[i]!,'emerald-sanctuary')),
];
export function getPalaceStage(id:string='palace'):PalaceStage {
 const stage=PALACE_STAGES.find(stage=>stage.id===id);
 if(!stage)throw new Error(`Unknown palace stage: ${id}`);
 return stage;
}
