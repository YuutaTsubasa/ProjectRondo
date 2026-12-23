// @vitest-environment jsdom
import {afterEach,expect,it} from 'vitest';
import {flushSync,mount,unmount} from 'svelte';
import VolleyballOverlay from '../../src/presentation/region/VolleyballOverlay.svelte';
import type {VolleyState} from '../../src/presentation/region/beachVolleyball';
let app:ReturnType<typeof mount>|undefined;
afterEach(async()=>{if(app)await unmount(app);app=undefined;document.body.innerHTML='';});
it.each([[0,'得分！'],[1,'失分']] as const)('calls a point won by side %i "%s"',(scorer,call)=>{
 const state:VolleyState={score:scorer===0?[1,0]:[0,1],target:11,phase:'point',winner:null,server:0,scorer};
 app=mount(VolleyballOverlay,{target:document.body,props:{state,onRestart:()=>{},onClose:()=>{}}});flushSync();
 expect(document.querySelector('.call')?.textContent).toBe(call);
});
