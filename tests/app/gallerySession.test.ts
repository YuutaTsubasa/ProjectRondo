// @vitest-environment jsdom
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {mount,unmount,flushSync} from 'svelte';
import RegionSession from '../../src/app/RegionSession.svelte';
import {REGION_SAVE_KEY} from '../../src/app/regionSave';
import {INSPECTION_SAVE_KEY,readInspectionLog,writeInspectionLog} from '../../src/app/inspectionSave';
import {ROOMS_TO_PASS} from '../../src/domain/minigames/inspection';
import {CELLAR_ARRIVAL,GALLERY_NAME,GALLERY_RETURN,GALLERY_RETURN_FACING,LOBBY_ARRIVAL,LOBBY_FROM_BELOW} from '../../src/domain/town/gallery';
vi.mock('../../src/app/RegionWorld.svelte',async()=>({default:(await import('./RegionWorldFixture.svelte')).default}));
vi.mock('../../src/app/CourseSession.svelte',async()=>({default:(await import('./RegionExpeditionFixture.svelte')).default}));
vi.mock('../../src/app/PalaceSession.svelte',async()=>({default:(await import('./RegionExpeditionFixture.svelte')).default}));
beforeEach(()=>{vi.stubGlobal('matchMedia',()=>({matches:true,addEventListener:()=>{},removeEventListener:()=>{}}));});
let app:ReturnType<typeof mount>|undefined;
afterEach(async()=>{if(app)await unmount(app);app=undefined;document.body.innerHTML='';document.documentElement.removeAttribute('data-gallery-late');localStorage.clear();vi.restoreAllMocks();vi.unstubAllGlobals();});
const settle=async()=>{flushSync();await new Promise(r=>setTimeout(r,0));flushSync();};
const button=(name:string)=>[...document.querySelectorAll('button')].find(b=>b.getAttribute('aria-label')===name||b.textContent?.trim()===name)!;
const press=async(name:string)=>{button(name).click();await settle();};
const key=async(value:string)=>{window.dispatchEvent(new KeyboardEvent('keydown',{key:value,bubbles:true,cancelable:true}));await settle();};
const world=(name:string)=>document.querySelector('[data-world-paused]')!.getAttribute('data-'+name)!;
const put=()=>JSON.parse(world('teleport')).point;
const pips=()=>document.querySelectorAll('.inspection .done').length;
const start=async()=>{app=mount(RegionSession,{target:document.body,props:{onReady:vi.fn(),onFailure:vi.fn(),onExit:vi.fn()}});await settle();};
const descend=async()=>{await start();await press('fixture gallery door');await key('e');await press('fixture gallery desk');await key('e');await press('開始巡檢');};

it('goes in from South Street, talks to the keeper and out by the same door',async()=>{
 await start();const node=document.querySelector('[data-world-paused]');
 await press('fixture gallery door');await key('e');
 expect(document.querySelector('[data-world-paused]')).toBe(node);expect(put()).toEqual(LOBBY_ARRIVAL);
 await press('fixture gallery desk');await key('e');
 expect(document.querySelector(`[role=dialog][aria-label="${GALLERY_NAME}"]`)).not.toBeNull();expect(world('world-paused')).toBe('true');
 await press('先不要');expect(world('inspecting')).toBe('false');
 await press('fixture gallery exit');await key('e');
 expect(JSON.parse(world('teleport'))).toEqual({point:GALLERY_RETURN,facing:GALLERY_RETURN_FACING});
});
it('counts right rooms, goes back to none at a wrong one, and comes up to the desk after the last',async()=>{
 await descend();expect(put()).toEqual(CELLAR_ARRIVAL);expect(world('inspecting')).toBe('true');expect(world('world-paused')).toBe('false');
 expect(document.querySelector('.inspection')?.textContent).toContain('原本的樣子');
 await press('fixture room right');expect(pips()).toBe(0);expect(document.querySelector('.answer')).toBeNull();
 for(let n=1;n<=3;n++){await press('fixture room right');expect(pips()).toBe(n);expect(document.querySelector('.answer')?.textContent).toContain('答對了');}
 await press('fixture room wrong');expect(pips()).toBe(0);expect(document.querySelector('.answer')?.textContent).toContain('從頭再來');
 await press('fixture room right');
 for(let n=0;n<ROOMS_TO_PASS;n++)await press('fixture room right');
 expect(put()).toEqual(LOBBY_FROM_BELOW);expect(world('inspecting')).toBe('false');
 // The front room is drawn before the dialog stops the world.
 expect(document.querySelector('[role=dialog]')).toBeNull();expect(world('world-paused')).toBe('false');
 await vi.waitFor(()=>expect(document.querySelector('[role=dialog][aria-label="巡檢完成"]')).not.toBeNull());
 const log=readInspectionLog(localStorage);expect(log.finished).toBe(1);expect(log.caught.length).toBeGreaterThan(3);
});
it('leaves the gallery early by the stairs or from the pause menu, never saving a place indoors',async()=>{
 await descend();await press('fixture gallery stairs');await key('e');expect(put()).toEqual(LOBBY_FROM_BELOW);expect(world('inspecting')).toBe('false');
 await press('fixture gallery desk');await key('e');await press('開始巡檢');await key('Escape');await press('結束巡檢，回到櫃台');expect(world('inspecting')).toBe('false');
 window.dispatchEvent(new Event('pagehide'));await settle();expect(JSON.parse(localStorage.getItem(REGION_SAVE_KEY)!).position).toEqual(GALLERY_RETURN);
});
it('keeps the stairs shut until the pieces have arrived',async()=>{
 document.documentElement.setAttribute('data-gallery-late','');await descend();
 expect(world('inspecting')).toBe('false');expect(document.body.textContent).toContain('正在搬進來');expect(world('world-paused')).toBe('false');
});
it('keeps its book, and takes an unreadable one as empty',()=>{
 writeInspectionLog(localStorage,{finished:2,caught:['snowman','post-blue']});expect(readInspectionLog(localStorage)).toEqual({finished:2,caught:['snowman','post-blue']});
 for(const bad of ['{','null','{"version":2}','{"version":1,"finished":-1,"caught":[]}','{"version":1,"finished":1,"caught":3}']){localStorage.setItem(INSPECTION_SAVE_KEY,bad);expect(readInspectionLog(localStorage)).toEqual({finished:0,caught:[]});}
 localStorage.setItem(INSPECTION_SAVE_KEY,'{"version":1,"finished":1,"caught":["snowman","snowman","gone"]}');expect(readInspectionLog(localStorage).caught).toEqual(['snowman']);
});
