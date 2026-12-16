import {expect,it} from 'vitest';
import {ACTIVITY_HOSTS,getActivityHost} from '../../src/content/activityHosts';
import {REGION_INTERACTION_PLACES} from '../../src/domain/region/regionLayout';
it("gives the overworld's one stage, the main stage, its 港務官 and no other host",()=>{
 expect(ACTIVITY_HOSTS.map(h=>h.stageId).sort()).toEqual(REGION_INTERACTION_PLACES.filter(p=>p.kind==='expedition').map(p=>p.id).sort());
 expect(ACTIVITY_HOSTS.map(h=>[h.stageId,h.name])).toEqual([['town-1','港務官']]);expect(getActivityHost('signal')).toBeUndefined();
 for(const host of ACTIVITY_HOSTS)expect(host.greeting.length).toBeGreaterThan(8);
});
