import {expect,it} from 'vitest';
import {ACTIVITY_HOSTS,getActivityHost} from '../../src/content/activityHosts';
import {REGION_INTERACTION_PLACES} from '../../src/domain/region/regionLayout';
it('gives every existing stage exactly one named host with a greeting',()=>{
 expect(ACTIVITY_HOSTS.map(h=>h.stageId).sort()).toEqual(REGION_INTERACTION_PLACES.filter(p=>p.kind==='expedition').map(p=>p.id).sort());
 expect(new Set(ACTIVITY_HOSTS.map(h=>h.name)).size).toBe(20);expect(getActivityHost('signal')).toBeUndefined();
 for(const host of ACTIVITY_HOSTS)expect(host.greeting.length).toBeGreaterThan(8);
});
