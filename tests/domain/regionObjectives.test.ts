import {expect,it} from 'vitest';
import {nearbyRegionPlace} from '../../src/domain/region/regionObjectives';
it('only offers nearby supported interaction',()=>{
 const places=[{id:'signal',x:0,z:0},{id:'ridge',x:10,z:0}];
 expect(nearbyRegionPlace({x:1,y:1.2,z:0},places,()=>0)?.id).toBe('signal');
 expect(nearbyRegionPlace({x:1,y:8,z:0},places,()=>0)).toBeUndefined();
 expect(nearbyRegionPlace({x:5,y:1.2,z:0},places,()=>0)).toBeUndefined();
 expect(nearbyRegionPlace({x:NaN,y:1.2,z:0},places,()=>0)).toBeUndefined();
});
