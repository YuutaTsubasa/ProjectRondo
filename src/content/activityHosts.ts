import type {StageId} from '../domain/stage/stageIds';
export interface ActivityHost {readonly stageId:StageId;readonly name:string;readonly role:string;readonly greeting:string;readonly uniform:'blue'|'teal'}
/** The overworld's stages only (the others are played from EXTRA): hosts are welcome desks, never quest gates. The uniform picks the model: blue is the man, teal the woman. */
export const ACTIVITY_HOSTS:readonly ActivityHost[]=[
 {stageId:'town-1',name:'港務官',role:'南碼頭接待員',greeting:'看著海面發呆，白城的幻影就會浮上來。要不要跑進去，一路登上幻境裡的主塔？',uniform:'blue'},
];
export const getActivityHost=(stageId:string):ActivityHost|undefined=>ACTIVITY_HOSTS.find(host=>host.stageId===stageId);
