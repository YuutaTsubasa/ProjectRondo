import {expect,it} from 'vitest';
import {readRegionSave,writeRegionSave,REGION_SAVE_KEY,hasRegionSave,backupRegionSave,hasUnloadableRegionSave} from '../../src/app/regionSave';
import {createRegionProgress} from '../../src/domain/region/regionProgress';
it('round-trips progress and a supported position',()=>{
 const memory=new Map<string,string>();const storage={getItem:(k:string)=>memory.get(k)??null,setItem:(k:string,v:string)=>{memory.set(k,v);}};
 const save={progress:createRegionProgress(),position:{x:0,y:1.3,z:-90}};
 expect(writeRegionSave(storage,save)).toBe(true);expect(readRegionSave(storage).position.x).toBe(0);expect(readRegionSave(storage).position.z).toBe(-90);
 expect(memory.has(REGION_SAVE_KEY)).toBe(true);
});
it('survives corrupt saves, blocked storage and unsafe positions',()=>{
 const broken={getItem:()=>{throw new Error('blocked');},setItem:()=>{throw new Error('blocked');}};
 expect(readRegionSave(broken).progress).toEqual(createRegionProgress());expect(writeRegionSave(broken,readRegionSave())).toBe(false);
 expect(readRegionSave({getItem:()=>'{bad'}).progress).toEqual(createRegionProgress());
 const raw=JSON.stringify({version:1,progress:createRegionProgress(),position:{x:999,y:5,z:999}});
 expect(readRegionSave({getItem:()=>raw}).position.x).toBe(0);
});

it('does not restore an old airborne or rooftop save inside a building',()=>{
 const raw=JSON.stringify({version:1,progress:createRegionProgress(),position:{x:14,y:20,z:-30}});
 const loaded=readRegionSave({getItem:()=>raw});expect(loaded.position.x).toBe(0);expect(loaded.position.z).toBe(-54);
});

it('rejects corrupted progress as a loadable save and leaves the current slot untouched on backup failure',()=>{
 expect(hasRegionSave({getItem:()=>JSON.stringify({version:1,progress:{version:1,discoveries:['elsewhere'],completedExpeditions:[]}})})).toBe(false);
 const old='existing';let current=old;
 const blocked={getItem:()=>current,setItem:()=>{throw new Error('quota');}};
 expect(backupRegionSave(blocked)).toBe(false);expect(current).toBe(old);
});

it('turns positions saved while east was +X, once, and keeps their progress',()=>{
 const progress=createRegionProgress(),east=JSON.stringify({version:1,progress,position:{x:33,y:1.3,z:-90}});
 let stored:string|null=east;const storage={getItem:()=>stored,setItem:(_:string,value:string)=>{stored=value;}};
 const loaded=readRegionSave(storage);
 expect(loaded.progress).toEqual(progress);expect([loaded.position.x,loaded.position.z]).toEqual([-33,-90]);
 writeRegionSave(storage,loaded);
 expect(readRegionSave(storage)).toEqual(loaded);
});

it('resumes old-town positions at the gate, and new ones on the surface the player stood on',()=>{
 const progress=createRegionProgress(),load=(save:object)=>readRegionSave({getItem:()=>JSON.stringify({version:1,eastX:-1,progress,...save})}).position;
 expect(load({position:{x:10,y:13.2,z:188}})).toEqual({x:0,y:1.3,z:-54});
 expect(load({city:2,position:{x:82,y:37.1,z:163}})).toEqual({x:82,y:37.3,z:163});
 expect(load({city:2,position:{x:40,y:42.6,z:309}}).y).toBeGreaterThan(40);
});

it('flags a stored slot that cannot be loaded so a continuing entry can back it up first',()=>{
 const store=(entries:Record<string,string>)=>({getItem:(key:string)=>entries[key]??null});
 const valid=JSON.stringify({version:1,progress:createRegionProgress(),position:{x:0,y:1.3,z:-35}});
 expect(hasUnloadableRegionSave(store({}))).toBe(false);
 expect(hasUnloadableRegionSave(store({'rondo.first-region.v1':valid}))).toBe(false);
 expect(hasUnloadableRegionSave(store({'rondo.first-region.v1':'{bad'}))).toBe(true);
 expect(hasUnloadableRegionSave(store({'rondo.first-region.v1':JSON.stringify({version:2,progress:createRegionProgress()})}))).toBe(true);
 expect(hasUnloadableRegionSave(store({'rondo.first-region.v1':JSON.stringify({version:1,progress:{version:1,discoveries:'nope'}})}))).toBe(true);
 expect(hasUnloadableRegionSave({getItem:()=>{throw new Error('blocked');}})).toBe(false);
});
