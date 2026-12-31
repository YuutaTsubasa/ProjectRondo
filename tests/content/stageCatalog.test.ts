import {expect,it} from 'vitest';
import {existsSync} from 'node:fs';
import {STAGE_CATALOG,getStageInfo} from '../../src/content/stageCatalog';
import {STAGE_IDS,stageKind} from '../../src/domain/stage/stageIds';
import {OVERWORLD_STAGE_IDS,REGION_PLACES} from '../../src/domain/region/regionLayout';
it('offers exactly one catalog entry for each playable stage, and a world entrance only for the main stage',()=>{
 expect(STAGE_CATALOG.map(s=>s.id).sort()).toEqual([...STAGE_IDS].sort());
 for(const id of STAGE_IDS){expect(getStageInfo(id).kind).toBe(stageKind(id));expect(REGION_PLACES.filter(p=>p.id===id),id).toHaveLength((OVERWORLD_STAGE_IDS as readonly string[]).includes(id)?1:0);}
 expect(()=>getStageInfo('unknown')).toThrow();
});
it('counts palace knights separately from the renewable traversal cores',()=>{
 expect(['palace-1-2','palace-1-3','palace-1-4','palace-1-5'].map(id=>getStageInfo(id).guards)).toEqual([3,4,10,21]);
 expect(['palace-1-2','palace-1-3','palace-1-4','palace-1-5'].map(id=>getStageInfo(id).coins)).toEqual([17,31,29,57]);
});
it('shows every stage by a picture of its own that is really there',()=>{
 const previews=STAGE_CATALOG.map(s=>s.preview);expect(new Set(previews).size).toBe(STAGE_CATALOG.length);
 for(const file of previews)expect(existsSync(`public${file}`),file).toBe(true);
});
it('names the land each stage is in',()=>{
 expect(['course','palace-1-5','course-2-1','course-2-5','palace-2-1','town-1','town-2'].map(id=>getStageInfo(id).place.name)).toEqual(['白色宮殿','白色宮殿','白宮草原','潮音海岸','翠綠聖林','白城幻境','妖精之森']);
});
