import {OUTDOOR_SPEED_STAGES,SPEED_STAGES,TOWN_SPEED_STAGES} from '../domain/speed/speedStages';
import {PALACE_STAGES} from '../domain/palace/palaceStages';
import {isStageId,type StageId} from '../domain/stage/stageIds';
export interface StageInfo {readonly id:StageId;readonly kind:'course'|'palace';readonly number:string;readonly title:string;readonly description:string;readonly times:readonly[number,number,number,number];readonly coins:number;readonly guards:number;readonly checkpoints:number;readonly objectives:readonly string[];readonly preview:string;}
export const STAGE_CATALOG:readonly StageInfo[]=[
 ...[...SPEED_STAGES,...OUTDOOR_SPEED_STAGES,...TOWN_SPEED_STAGES].map(s=>({id:s.id,kind:'course' as const,number:s.number,title:s.title,description:s.description,times:s.times,coins:s.coins.length,guards:s.guards,checkpoints:s.checkpoints.length-1,objectives:[s.objective,'收集金幣，補充衝刺能量','衝刺或滑鏟突破騎士守衛'],preview:s.theme==='forest'?'/stages/forest-dream.webp':s.theme==='volcano'?'/stages/volcano-dream.webp':s.theme==='dream'?'/stages/white-city-dream.webp':'/stages/palace-skyway.webp'})),
 // Only stages the world already knows; a new palace stage appears once its id joins STAGE_IDS.
 ...PALACE_STAGES.filter((s):s is typeof s&{id:StageId}=>isStageId(s.id)).map(s=>({id:s.id,kind:'palace' as const,number:s.number,title:s.id==='palace'?'白宮引水道':s.title,description:s.description,times:s.times,coins:s.layout.coins.length,guards:s.layout.guards.filter(g=>g.countsForScore!==false).length,checkpoints:s.layout.checkpoints.length,objectives:[s.theme==='emerald-sanctuary'?'抵達聖林終點':'抵達末端閘門',s.layout.guards.some(g=>g.kind==='azure-core')?'沿蒼藍核心穿越缺口':'運用二段跳與空中盾衝穿越缺口',s.layout.hazards?.length?'避開荊棘並突破騎士守衛':'收集金幣並突破騎士守衛'],preview:'/stages/palace-aqueduct.webp'})),
];
/** What the veil says while a dream loads. */
export const dreamMessage=(id:string):string=>id==='town-2'?'林間的霧，把腳步引進了夢裡…':id==='town-3'?'溫泉的熱氣裡，火山的幻影晃了起來…':'望著海面，白城的幻影浮了上來…';
export function getStageInfo(id:string):StageInfo {const info=STAGE_CATALOG.find(s=>s.id===id);if(!info)throw Error('Unknown stage '+id);return info;}
