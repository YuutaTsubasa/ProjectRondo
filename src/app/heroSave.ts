import {isHero,type Hero} from '../domain/hero';
/** Which knight the saved journey plays as. Kept beside the region save: a save from before the choice is the male knight. */
export const HERO_KEY='rondo.hero.v1';
interface ReadStorage {getItem(key:string):string|null}
interface WriteStorage {setItem(key:string,value:string):void}
export function readHero(storage?:ReadStorage):Hero{
 try{const value=storage?.getItem(HERO_KEY);return isHero(value)?value:'male';}catch{return 'male';}
}
export function writeHero(storage:WriteStorage|undefined,hero:Hero):boolean{
 try{if(!storage)return false;storage.setItem(HERO_KEY,hero);return true;}catch{return false;}
}
