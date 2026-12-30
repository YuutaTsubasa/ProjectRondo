/** Stable ids also keep the original two v1 best-record keys loadable. */
export const CITY_STAGE_IDS=['course','palace','course-2','course-3','course-4','course-5','palace-1-2','palace-1-3','palace-1-4','palace-1-5','town-1'] as const;
/** Out past the south gate: five courses and the five Emerald Sanctuary stages, spread over the meadow and the beach. */
export const OUTDOOR_STAGE_IDS=['course-2-1','course-2-2','course-2-3','course-2-4','course-2-5','palace-2-1','palace-2-2','palace-2-3','palace-2-4','palace-2-5'] as const;
/** The other regions' main stages: the fairy forest's and the volcanic lands'. Not entered from the overworld yet. */
export const REGION_STAGE_IDS=['town-2','town-3'] as const;
export const STAGE_IDS=[...CITY_STAGE_IDS,...OUTDOOR_STAGE_IDS,...REGION_STAGE_IDS] as const;
export type StageId=typeof STAGE_IDS[number];
export type CityStageId=typeof CITY_STAGE_IDS[number];
export type OutdoorStageId=typeof OUTDOOR_STAGE_IDS[number];
export type ExtraStageId=Exclude<StageId,'course'|'palace'>;
export function isStageId(id:string):id is StageId{return (STAGE_IDS as readonly string[]).includes(id);}
/** Stages entered as a dream: the way in and out passes through its veil. */
export const DREAM_STAGE_IDS:readonly StageId[]=['town-1','town-2','town-3'];
export function isDreamStage(id:string):boolean{return (DREAM_STAGE_IDS as readonly string[]).includes(id);}
export function stageKind(id:StageId):'course'|'palace'{return id.startsWith('palace')?'palace':'course';}
