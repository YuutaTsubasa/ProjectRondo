import {EMPTY_MINIGAME_LOG,parseMinigameLog,type MinigameLog} from '../domain/minigames/minigame';
export const MINIGAME_SAVE_KEY='rondo.minigames.v1';
interface ReadStorage {getItem(key:string):string|null}
interface WriteStorage {setItem(key:string,value:string):void}
/** Best scores and plays of the towns' games. Separate from region progress, like the post books. */
export function readMinigameLog(storage?:ReadStorage):MinigameLog{
 try{return parseMinigameLog(JSON.parse(storage?.getItem(MINIGAME_SAVE_KEY)??'null'));}catch{return EMPTY_MINIGAME_LOG;}
}
export function writeMinigameLog(storage:WriteStorage|undefined,log:MinigameLog):boolean{
 try{if(!storage)return false;storage.setItem(MINIGAME_SAVE_KEY,JSON.stringify(log));return true;}catch{return false;}
}
