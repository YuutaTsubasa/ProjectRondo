import {EMPTY_MAIL_LOG,parseMailLog,type MailLog} from '../domain/post/crossMail';
export const MAIL_SAVE_KEY='rondo.mail.v1';
interface ReadStorage {getItem(key:string):string|null}
interface WriteStorage {setItem(key:string,value:string):void}
/** The post network between towns: offices joined, parcels carried and postage. Separate from region progress, like the letter book. */
export function readMailLog(storage?:ReadStorage):MailLog{
 try{return parseMailLog(JSON.parse(storage?.getItem(MAIL_SAVE_KEY)??'null'));}catch{return EMPTY_MAIL_LOG;}
}
export function writeMailLog(storage:WriteStorage|undefined,log:MailLog):boolean{
 try{if(!storage)return false;storage.setItem(MAIL_SAVE_KEY,JSON.stringify(log));return true;}catch{return false;}
}
