export const OPENING_SAVE_KEY='rondo.opening.v1';
/** Whether the journey's opening is still to be played through. A save from before there was one has no record: it is past it. */
export type OpeningRecord='started'|'done';
interface ReadStorage {getItem(key:string):string|null}
interface WriteStorage {setItem(key:string,value:string):void}
export function readOpening(storage?:ReadStorage):OpeningRecord{
 try{return storage?.getItem(OPENING_SAVE_KEY)==='started'?'started':'done';}catch{return 'done';}
}
export function writeOpening(storage:WriteStorage|undefined,record:OpeningRecord):boolean{
 try{if(!storage)return false;storage.setItem(OPENING_SAVE_KEY,record);return true;}catch{return false;}
}
