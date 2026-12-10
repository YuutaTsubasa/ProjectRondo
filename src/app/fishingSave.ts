import {EMPTY_FISHING_LOG,parseFishingLog,type FishingLog} from '../domain/fishing/fishing';
export const FISHING_SAVE_KEY='rondo.fishing.v1';
interface ReadStorage {getItem(key:string):string|null}
interface WriteStorage {setItem(key:string,value:string):void}
/** What has been caught off the jetty. Separate from chapter progress, which it never changes. */
export function readFishingLog(storage?:ReadStorage):FishingLog{
 try{return parseFishingLog(JSON.parse(storage?.getItem(FISHING_SAVE_KEY)??'null'));}catch{return EMPTY_FISHING_LOG;}
}
export function writeFishingLog(storage:WriteStorage|undefined,log:FishingLog):boolean{
 try{if(!storage)return false;storage.setItem(FISHING_SAVE_KEY,JSON.stringify(log));return true;}catch{return false;}
}
