import {EMPTY_LETTER_LOG,parseLetterLog,type LetterLog} from '../domain/post/letterRound';
export const POST_SAVE_KEY='rondo.post.v1';
interface ReadStorage {getItem(key:string):string|null}
interface WriteStorage {setItem(key:string,value:string):void}
/** 白石郵政's book of letter rounds and the postage earned. Separate from region progress; a future wallet takes its `pay`. */
export function readLetterLog(storage?:ReadStorage):LetterLog{
 try{return parseLetterLog(JSON.parse(storage?.getItem(POST_SAVE_KEY)??'null'));}catch{return EMPTY_LETTER_LOG;}
}
export function writeLetterLog(storage:WriteStorage|undefined,log:LetterLog):boolean{
 try{if(!storage)return false;storage.setItem(POST_SAVE_KEY,JSON.stringify(log));return true;}catch{return false;}
}
