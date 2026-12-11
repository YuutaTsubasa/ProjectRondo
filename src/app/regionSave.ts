import {createRegionProgress,validateRegionProgress,type RegionProgress} from '../domain/region/regionProgress';
import {REGION_SPAWN,REGION_TOWN_EDGE_Z,isRegionPositionSafe,regionHeight} from '../domain/region/regionLayout';
import type {RegionPoint} from '../domain/region/regionObjectives';
export const REGION_SAVE_KEY='rondo.first-region.v1';
export interface RegionSave {readonly progress:RegionProgress;readonly position:RegionPoint}
/** Saves written before the world was turned to match the atlas have no `eastX` and keep east at +X.
 * The version stays 1; an older build reads these saves as empty (no `chapter`, newer discoveries). */
const EAST_X=-1;
/** The replanned city. A position saved in the old town means nothing in it, so those resume at the gate. */
const CITY=2;
interface ReadStorage {getItem(key:string):string|null}
interface WriteStorage {setItem(key:string,value:string):void}
/** One read for both the menu (is there a loadable slot?) and the world (where to resume). */
export function inspectRegionSave(storage?:ReadStorage):RegionSave&{readonly available:boolean}{
 const fallback=()=>({available:false,progress:createRegionProgress(),position:{...REGION_SPAWN}});
 try{
  const text=storage?.getItem(REGION_SAVE_KEY);if(!text)return fallback();
  const raw=JSON.parse(text);if(!raw||raw.version!==1)return fallback();
  const valid=validateRegionProgress(raw.progress);
  const p=raw.position&&raw.eastX!==EAST_X?{...raw.position,x:-raw.position.x}:raw.position;
  const usable=p&&isRegionPositionSafe(p)&&(raw.city===CITY||p.z<REGION_TOWN_EDGE_Z),ground=usable?regionHeight(p.x,p.z,p.y):0;
  const position=usable&&Math.abs(p.y-ground-1.2)<.8?{x:p.x,y:ground+1.3,z:p.z}:{...REGION_SPAWN};
  return {available:valid!==null,progress:valid??createRegionProgress(),position};
 }catch{return fallback();}
}
export function readRegionSave(storage?:ReadStorage):RegionSave{
 const {progress,position}=inspectRegionSave(storage);return {progress,position};
}
export function writeRegionSave(storage:WriteStorage|undefined,save:RegionSave):boolean{
 try{if(!storage)return false;storage.setItem(REGION_SAVE_KEY,JSON.stringify({version:1,eastX:EAST_X,city:CITY,...save}));return true;}catch{return false;}
}
export function regionStorage():Storage|undefined{try{return window.localStorage;}catch{return;}}

/** Detect a usable auto-save without presenting corrupt data as a loadable save. */
export function hasRegionSave(storage?:ReadStorage):boolean{return inspectRegionSave(storage).available;}
/** Preserve the current slot before a new run; don't replace it until the new world saves. */
export function backupRegionSave(storage?:(ReadStorage&WriteStorage)):boolean{
 try{const raw=storage?.getItem(REGION_SAVE_KEY);if(raw)storage!.setItem(REGION_SAVE_KEY+'.backup',raw);return true;}catch{return false;}
}
/** A stored slot that won't load; a continuing entry would otherwise replace it on its first save. */
export function hasUnloadableRegionSave(storage?:ReadStorage):boolean{
 try{return !!storage?.getItem(REGION_SAVE_KEY)&&!inspectRegionSave(storage).available;}catch{return false;}
}
