import {expect,it} from 'vitest';
import {readLetterLog,writeLetterLog,POST_SAVE_KEY} from '../../src/app/postSave';
import {EMPTY_LETTER_LOG} from '../../src/domain/post/letterRound';
it('round-trips the post office book under its own key',()=>{
 const memory=new Map<string,string>();const storage={getItem:(k:string)=>memory.get(k)??null,setItem:(k:string,v:string)=>{memory.set(k,v);}};
 expect(readLetterLog(storage)).toEqual(EMPTY_LETTER_LOG);
 const log={version:1 as const,rounds:2,pay:180,grades:{S:1,A:1,B:0,C:0},bestRatio:1.02};
 expect(writeLetterLog(storage,log)).toBe(true);expect(readLetterLog(storage)).toEqual(log);
 expect([...memory.keys()]).toEqual([POST_SAVE_KEY]);expect(POST_SAVE_KEY).toBe('rondo.post.v1');
});
it('treats missing, corrupt or blocked saves as an empty book',()=>{
 const blocked={getItem:()=>{throw new Error('blocked');},setItem:()=>{throw new Error('blocked');}};
 expect(readLetterLog()).toEqual(EMPTY_LETTER_LOG);expect(readLetterLog(blocked)).toEqual(EMPTY_LETTER_LOG);
 expect(writeLetterLog(blocked,EMPTY_LETTER_LOG)).toBe(false);expect(writeLetterLog(undefined,EMPTY_LETTER_LOG)).toBe(false);
 for(const raw of ['{bad','null','{"version":2,"rounds":4}'])expect(readLetterLog({getItem:()=>raw})).toEqual(EMPTY_LETTER_LOG);
});
