// @vitest-environment jsdom
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {mount,unmount,flushSync} from 'svelte';
import {deviceInput} from '../../src/presentation/input/deviceInput';
import {startInputRuntime} from '../../src/presentation/input/runtime';
import RegionSession from '../../src/app/RegionSession.svelte';
import {REGION_SAVE_KEY} from '../../src/app/regionSave';
import {MINIGAME_SPOTS,spotPoint} from '../../src/domain/minigames/minigame';
import {RESULT_HOLD} from '../../src/domain/minigames/playAgain';
import {regionHeight} from '../../src/domain/region/regionLayout';
vi.mock('../../src/app/RegionWorld.svelte',async()=>({default:(await import('./RegionWorldFixture.svelte')).default}));
vi.mock('../../src/app/CourseSession.svelte',async()=>({default:(await import('./RegionExpeditionFixture.svelte')).default}));
vi.mock('../../src/app/PalaceSession.svelte',async()=>({default:(await import('./RegionExpeditionFixture.svelte')).default}));
beforeEach(()=>{vi.spyOn(HTMLMediaElement.prototype,'play').mockResolvedValue();vi.stubGlobal('matchMedia',()=>({matches:true,addEventListener:()=>{},removeEventListener:()=>{}}));});
let app:ReturnType<typeof mount>|undefined;
const settle=async()=>{flushSync();await new Promise(r=>setTimeout(r,0));flushSync();};
const button=(name:string)=>[...document.querySelectorAll('button')].find(b=>b.getAttribute('aria-label')===name||b.textContent?.trim()===name)!;
const key=(value:string)=>window.dispatchEvent(new KeyboardEvent('keydown',{key:value,bubbles:true,cancelable:true}));
const skip=async()=>{button('SKIP').click();await settle();};
const start=async()=>{app=mount(RegionSession,{target:document.body,props:{onReady:vi.fn(),onFailure:vi.fn(),onExit:vi.fn()}});await settle();};
const move=async(id:string)=>{button('fixture '+id).click();await settle();};
afterEach(async()=>{if(app)await unmount(app);app=undefined;document.body.innerHTML='';document.documentElement.removeAttribute('data-defer-region-ready');localStorage.clear();vi.useRealTimers();vi.restoreAllMocks();vi.unstubAllGlobals();});
it('starts directly in exploration with no mandatory story or tracked quest',async()=>{
 await start();expect(document.querySelector('.overlay')).toBeNull();expect(document.querySelector('[data-world-paused=false]')).not.toBeNull();expect(document.body.textContent).toContain('自由探索白色王城');
});
it('offers no stage but the main one: the old stages are played from EXTRA',async()=>{
 await start();expect([...document.querySelectorAll('button')].map(b=>b.textContent?.trim()).filter(t=>t?.startsWith('fixture ')&&/course|palace/.test(t))).toEqual([]);
});
it('talks to the 港務官 by the south quay, dreams town-1 and wakes where the player stood, with the stage completed',async()=>{
 await start();await move('town-1');expect(button('交談 · 港務官 · 白城縱走')).toBeTruthy();key('e');await settle();expect(document.querySelector('[aria-label="關卡介紹"]')).not.toBeNull();expect(document.querySelector('[aria-label="接待員問候"]')).not.toBeNull();
 button('開始遠征').click();await settle();expect(document.querySelector('[data-expedition]')?.getAttribute('data-expedition')).toBe('town-1');const returnPosition=JSON.parse(localStorage.getItem(REGION_SAVE_KEY)!).position;
 button('fixture clear').click();await settle();button('返回白色王城').click();await settle();
 expect(document.querySelector('.overlay')).toBeNull();expect(document.querySelector('[data-world-paused=false]')).not.toBeNull();
 const saved=JSON.parse(localStorage.getItem(REGION_SAVE_KEY)!);expect(JSON.parse(document.querySelector('[data-spawn]')!.getAttribute('data-spawn')!)).toEqual(returnPosition);
 expect(saved.position).toEqual(returnPosition);expect(saved.progress.completedExpeditions).toEqual(['town-1']);
});
it('loads a save from the removed story into free exploration and keeps its records',async()=>{
 localStorage.setItem(REGION_SAVE_KEY,JSON.stringify({version:1,progress:{version:1,chapter:'relay-report',discoveries:['ridge'],completedExpeditions:['course']},position:{x:0,y:1.3,z:-35}}));await start();expect(document.querySelector('.overlay')).toBeNull();
 window.dispatchEvent(new Event('pagehide'));await settle();expect(JSON.parse(localStorage.getItem(REGION_SAVE_KEY)!).progress).toEqual({version:1,discoveries:['ridge'],completedExpeditions:['course']});
});
it.each([['homecoming','白塔廣場'],['signal','白石環']])('records %s as a vista without opening a dialogue',async(id,name)=>{
 await start();await move(id);expect(document.body.textContent).toContain('發現 '+name+' · 1/5 處風景');key('e');await settle();expect(document.querySelector('.overlay')).toBeNull();
});
it('does not complete an abandoned expedition',async()=>{
 await start();await move('town-1');key('e');await settle();button('開始遠征').click();await settle();button('返回白色王城').click();await settle();expect(JSON.parse(localStorage.getItem(REGION_SAVE_KEY)!).progress.completedExpeditions).toEqual([]);
});
it('returns from a mission map to the same introduction and keeps the world paused',async()=>{
 await start();await move('town-1');key('e');await settle();button('查看關卡地圖').click();await settle();button('關閉區域地圖').click();await settle();expect(document.querySelector('[aria-label="關卡介紹"]')).not.toBeNull();expect(document.querySelector('[data-world-paused=true]')).not.toBeNull();button('稍後再來').click();await settle();expect(document.querySelector('[data-world-paused=false]')).not.toBeNull();
});
it('saves the last safe ground position when leaving in midair',async()=>{
 await start();await move('signal');button('fixture airborne').click();await settle();window.dispatchEvent(new Event('pagehide'));await settle();expect(JSON.parse(localStorage.getItem(REGION_SAVE_KEY)!).position.z).toBe(-118);
});
it('fresh start opens no dialogue and forgets the loaded records',async()=>{
 localStorage.setItem(REGION_SAVE_KEY,JSON.stringify({version:1,progress:{version:1,chapter:'relay',discoveries:['cove'],completedExpeditions:[]},position:{x:0,y:1.3,z:-118}}));
 app=mount(RegionSession,{target:document.body,props:{onReady:vi.fn(),onFailure:vi.fn(),freshStart:true}});await settle();expect(document.querySelector('.overlay')).toBeNull();window.dispatchEvent(new Event('pagehide'));await settle();expect(JSON.parse(localStorage.getItem(REGION_SAVE_KEY)!).progress.discoveries).toEqual([]);
});

it('recovers an expedition loading failure back to the region',async()=>{
 await start();await move('town-1');key('e');await settle();button('開始遠征').click();await settle();button('fixture expedition fail').click();await settle();
 expect(document.body.textContent).toContain('暫時無法抵達');button('返回王城').click();await settle();expect(document.querySelector('[data-world-paused=false]')).not.toBeNull();
});

it('keeps world input suspended throughout the AVG outro and reuses its HUD',async()=>{
 const {PARLOR_SAVE_KEY}=await import('../../src/app/parlorSave');localStorage.setItem(PARLOR_SAVE_KEY,JSON.stringify({version:1,talks:1}));
 await start();await move('parlor door');key('e');await settle();await move('parlor host');key('e');await settle();button('聊天').click();await settle();const hud=document.querySelector('.hud');expect(hud?.classList.contains('subdued')).toBe(true);
 vi.stubGlobal('matchMedia',()=>({matches:false,addEventListener:()=>{},removeEventListener:()=>{}}));vi.useFakeTimers();
 button('SKIP').click();flushSync();
 expect(document.querySelector('.overlay.leaving')).not.toBeNull();expect(document.querySelector('[data-world-paused=true]')).not.toBeNull();
 key('e');key('Escape');vi.advanceTimersByTime(359);flushSync();expect(document.querySelector('[data-world-paused=true]')).not.toBeNull();
 vi.advanceTimersByTime(1);flushSync();expect(document.querySelector('.overlay')).toBeNull();expect(document.querySelector('[data-world-paused=false]')).not.toBeNull();
 expect(document.querySelector('.hud')).toBe(hud);expect(hud?.classList.contains('subdued')).toBe(false);vi.useRealTimers();
});

it('wakes from the dream through its veil after results until the returning world is ready',async()=>{
 await start();await move('town-1');key('e');await settle();button('開始遠征').click();await settle();button('fixture clear').click();await settle();
 document.documentElement.setAttribute('data-defer-region-ready','');
 button('返回白色王城').click();await settle();
 expect(document.querySelector('.dream-veil[aria-label="從幻境裡醒來…"]')).not.toBeNull();
 expect(document.querySelector('[aria-label="載入畫面"]')).toBeNull();
 expect(document.querySelector('[data-world-paused=true]')).not.toBeNull();
 key('e');key('Escape');await settle();expect(document.querySelector('.dream-veil[aria-label="從幻境裡醒來…"]')).not.toBeNull();
 button('fixture world ready').click();await settle();
 expect(document.querySelector('.dream-veil[aria-label="從幻境裡醒來…"]')).toBeNull();expect(document.querySelector('.overlay')).toBeNull();
});

it('keeps the region paused through the mission introduction exit animation',async()=>{
 await start();await move('town-1');key('e');await settle();
 expect(document.querySelector('[aria-label="關卡介紹"]')).not.toBeNull();
 expect(document.body.textContent).toContain('騎士守衛');
 vi.stubGlobal('matchMedia',()=>({matches:false,addEventListener:()=>{},removeEventListener:()=>{}}));vi.useFakeTimers();
 key('Escape');flushSync();
 expect(document.querySelector('.expedition-intro.leaving')).not.toBeNull();
 expect(document.querySelector('[data-world-paused=true]')).not.toBeNull();
 vi.advanceTimersByTime(279);flushSync();expect(document.querySelector('[data-world-paused=true]')).not.toBeNull();
 vi.advanceTimersByTime(1);flushSync();expect(document.querySelector('[data-world-paused=false]')).not.toBeNull();vi.useRealTimers();
});

it('opens and closes the region pause menu with controller Start during free exploration',async()=>{
 vi.stubGlobal('requestAnimationFrame',()=>1);vi.stubGlobal('cancelAnimationFrame',()=>{});
 const stop=startInputRuntime(),owner=deviceInput.registerGameplay(true,true);
 const pad=(start=false)=>({id:'Xbox',index:0,mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:17},(_,i)=>({pressed:start&&i===9,value:start&&i===9?1:0}))});
 try {
  await start();owner.setEnabled(true);
  deviceInput.poll(pad(),0);deviceInput.poll(pad(true),16);await settle();
  expect(document.querySelector('[aria-label="暫停選單"]')).not.toBeNull();
  expect(document.querySelector('[data-world-paused=true]')).not.toBeNull();
  owner.setEnabled(false);deviceInput.poll(pad(),32);deviceInput.poll(pad(true),48);await settle();
  expect(document.querySelector('[aria-label="暫停選單"]')).toBeNull();
  expect(document.querySelector('[data-world-paused=false]')).not.toBeNull();
 } finally {stop();owner.dispose();deviceInput.poll(null,64);deviceInput.claim('keyboard');}
});

it('enters the mahjong parlor, talks to 一目元 and leaves at its door',async()=>{
 const {PARLOR_SAVE_KEY}=await import('../../src/app/parlorSave');
 const {PARLOR_RETURN,PARLOR_ARRIVAL}=await import('../../src/domain/town/mahjongParlor');
 const teleported=()=>JSON.parse(document.querySelector('[data-teleport]')!.getAttribute('data-teleport')!);
 await start();const worldNode=document.querySelector('[data-world-paused]');
 await move('parlor door');expect(button('進入 · 白石台麻館')).toBeTruthy();key('e');await settle();
 // Same world, no reload: a fade and a teleport into the room.
 expect(document.querySelector('[data-world-paused]')).toBe(worldNode);expect(document.querySelector('[aria-label="載入畫面"]')).toBeNull();
 expect(teleported()).toEqual({point:PARLOR_ARRIVAL,facing:{x:0,z:1}});
 expect(JSON.parse(localStorage.getItem(REGION_SAVE_KEY)!).position).toEqual(PARLOR_RETURN);
 // Spawning beside the door offers leaving; the host is across the room.
 expect(button('離開 · 南門街')).toBeTruthy();
 await move('parlor host');expect(button('交談 · 一目元')).toBeTruthy();key('e');await settle();
 expect(document.body.textContent).toContain('一目元');expect(document.querySelector('.chapter h2')?.textContent).toBe('白石台麻館');
 expect(document.querySelector('[data-world-paused=true]')).not.toBeNull();
 await skip();
 [...document.querySelectorAll('button')].find(b=>b.textContent?.includes('你在看哪裡？'))!.click();await settle();await skip();
 expect(button('SKIP')).toBeUndefined();
 expect(JSON.parse(localStorage.getItem(PARLOR_SAVE_KEY)!).talks).toBe(1);
 // The introduction leads to the parlor menu; later visits open it directly.
 const menu=()=>document.querySelector('[role=dialog][aria-label="白石台麻館"]');
 expect(menu()).not.toBeNull();button('先不要').click();await settle();expect(menu()).toBeNull();
 key('e');await settle();button('聊天').click();await settle();expect(document.querySelector('.chapter .titles p')?.textContent).toContain('花牌要分開收');await skip();expect(menu()).toBeNull();
 key('e');await settle();button('打麻將').click();await settle();
 expect(document.querySelector('[aria-label="白石台麻館牌桌"]')).not.toBeNull();expect(document.querySelector('[data-world-paused=true]')).not.toBeNull();
 document.querySelector('.mahjong')!.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));await settle();
 expect(document.querySelector('.mahjong')).toBeNull();expect(document.querySelector('[data-world-paused=false]')).not.toBeNull();
 await move('parlor exit');key('e');await settle();
 expect(document.querySelector('[data-world-paused]')).toBe(worldNode);
 expect(teleported()).toEqual({point:PARLOR_RETURN,facing:{x:0,z:-1}});
 expect(button('進入 · 白石台麻館')).toBeTruthy();
 expect(JSON.parse(localStorage.getItem(REGION_SAVE_KEY)!).position).toEqual(PARLOR_RETURN);
});

it('returns from the parlor to the south gate from the pause menu',async()=>{
 await start();await move('parlor door');key('e');await settle();
 key('Escape');await settle();button('返回王城南門').click();await settle();
 expect(JSON.parse(localStorage.getItem(REGION_SAVE_KEY)!).position.z).toBe(-54);
});

it('NEW GAME forgets the parlor introduction once the new run saves',async()=>{
 const {PARLOR_SAVE_KEY}=await import('../../src/app/parlorSave');
 localStorage.setItem(PARLOR_SAVE_KEY,JSON.stringify({version:1,talks:3}));
 app=mount(RegionSession,{target:document.body,props:{onReady:vi.fn(),onFailure:vi.fn(),freshStart:true}});await settle();
 window.dispatchEvent(new Event('pagehide'));await settle();
 expect(JSON.parse(localStorage.getItem(PARLOR_SAVE_KEY)!).talks).toBe(0);
});

it('never saves a position inside the parlor and resumes a door save facing along it',async()=>{
 await start();await move('parlor door');key('e');await settle();
 await move('parlor host');window.dispatchEvent(new Event('pagehide'));await settle();
 const {PARLOR_RETURN}=await import('../../src/domain/town/mahjongParlor');
 expect(JSON.parse(localStorage.getItem(REGION_SAVE_KEY)!).position).toEqual(PARLOR_RETURN);
 await unmount(app!);app=undefined;document.body.innerHTML='';await start();
 expect(JSON.parse(document.querySelector('[data-spawn-facing]')!.getAttribute('data-spawn-facing')!)).toEqual({x:0,z:-1});
});

it('shows the parlor door, not the far room, on the map while indoors',async()=>{
 await start();await move('parlor door');
 button('開啟區域地圖').click();await settle();const atDoor=document.querySelector('.region-map, [role=dialog]')?.textContent;button('關閉區域地圖').click();await settle();
 key('e');await settle();await move('parlor host');
 button('開啟區域地圖').click();await settle();
 expect(document.querySelector('.region-map, [role=dialog]')?.textContent).toBe(atDoor);
});

it('looks through an overlook telescope without pausing the world, and leaves it with E or Escape',async()=>{
 await start();await move('telescope');expect(button('觀看 · 港口')).toBeTruthy();
 key('e');await settle();const world=()=>document.querySelector('[data-world-paused]')!;
 expect(world().getAttribute('data-telescope')).toBe('0');expect(world().getAttribute('data-world-paused')).toBe('false');
 expect(document.querySelector('[aria-label="望遠鏡"]')).not.toBeNull();expect(document.querySelector('.hud')?.classList.contains('subdued')).toBe(true);
 // The map waits until the player has stepped back.
 key('m');await settle();expect(document.querySelector('[data-region-atlas]')).toBeNull();
 key('e');await settle();expect(world().getAttribute('data-telescope')).toBe('');expect(document.querySelector('[aria-label="望遠鏡"]')).toBeNull();
 key('e');await settle();key('Escape');await settle();expect(world().getAttribute('data-telescope')).toBe('');expect(document.querySelector('[aria-label="暫停選單"]')).toBeNull();
 key('e');await settle();button('離開望遠鏡').click();await settle();expect(world().getAttribute('data-telescope')).toBe('');
 // A hidden tab pauses, and the pause takes the player off the telescope first.
 key('e');await settle();button('fixture hidden').click();await settle();expect(world().getAttribute('data-telescope')).toBe('');expect(document.querySelector('[aria-label="暫停選單"]')).not.toBeNull();
});

it('plays beach volleyball from behind the baseline, leaves it with Escape, and a pause takes the player off the court',async()=>{
 await start();await move('court');expect(button('打排球 · 潮音沙灘')).toBeTruthy();
 const world=()=>document.querySelector('[data-world-paused]')!;
 key('e');await settle();expect(world().getAttribute('data-volleyball')).toBe('true');expect(document.querySelector('[aria-label="沙灘排球"]')).not.toBeNull();
 key('Escape');await settle();expect(world().getAttribute('data-volleyball')).toBe('false');expect(document.querySelector('[aria-label="暫停選單"]')).toBeNull();
 key('e');await settle();button('fixture hidden').click();await settle();
 expect(world().getAttribute('data-volleyball')).toBe('false');expect(document.querySelector('[aria-label="沙灘排球"]')).toBeNull();expect(document.querySelector('[aria-label="暫停選單"]')).not.toBeNull();
});

it('fishes off the end of the jetty, logs each catch, and Escape puts the rod away',async()=>{
 await start();await move('jetty');expect(button('釣魚 · 潮音海灣')).toBeTruthy();
 const world=()=>document.querySelector('[data-world-paused]')!;
 key('e');await settle();expect(world().getAttribute('data-fishing')).toBe('true');expect(document.querySelector('[aria-label="釣魚"]')).not.toBeNull();
 button('fixture catch').click();await settle();
 expect(document.body.textContent).toContain('鱸魚');expect(document.body.textContent).toContain('第一次釣到');
 expect(JSON.parse(localStorage.getItem('rondo.fishing.v1')!)).toEqual({version:1,records:{seabass:{count:1,best:52}}});
 expect(document.querySelector('[aria-label="魚圖鑑"]')!.textContent).toContain('1');
 key('Escape');await settle();expect(world().getAttribute('data-fishing')).toBe('false');expect(document.querySelector('[aria-label="釣魚"]')).toBeNull();expect(document.querySelector('[aria-label="暫停選單"]')).toBeNull();
 key('e');await settle();button('fixture hidden').click();await settle();
 expect(world().getAttribute('data-fishing')).toBe('false');expect(document.querySelector('[aria-label="暫停選單"]')).not.toBeNull();
});

it('takes a letter round from the post office counter, guides door to door and pays on the last letter',async()=>{
 const {POST_SAVE_KEY}=await import('../../src/app/postSave');
 await start();await move('post');expect(button('郵局 · 白石郵政')).toBeTruthy();
 const world=()=>document.querySelector('[data-world-paused]')!,letters=()=>JSON.parse(world().getAttribute('data-letters')!);
 key('e');await settle();expect(document.querySelector('[role=dialog][aria-label="白石郵政櫃台"]')).not.toBeNull();expect(document.body.textContent).toContain('3 封信');
 button('開始送信').click();await settle();
 // The route sheet comes first: every house, numbered, with the world (and so the clock) held until 出發.
 const sheet=()=>document.querySelector<HTMLElement>('.letter-plan');
 expect(sheet()).not.toBeNull();expect(sheet()!.querySelectorAll('li')).toHaveLength(3);expect(sheet()!.querySelectorAll('.stop')).toHaveLength(3);
 expect(world().getAttribute('data-world-paused')).toBe('true');expect(letters()).toHaveLength(3);
 button('出發 · 開始計時').click();await settle();
 expect(sheet()).toBeNull();expect(world().getAttribute('data-world-paused')).toBe('false');expect(letters()).toHaveLength(3);
 // M brings the sheet back mid-round instead of the region map, and M again closes it.
 key('m');await settle();expect(sheet()).not.toBeNull();expect(document.querySelector('.map-screen')).toBeNull();expect(world().getAttribute('data-world-paused')).toBe('true');
 sheet()!.dispatchEvent(new KeyboardEvent('keydown',{key:'m',bubbles:true,cancelable:true}));await settle();expect(sheet()).toBeNull();expect(world().getAttribute('data-world-paused')).toBe('false');
 // The HUD stays up while walking the round, with its own overlay and guidance to a letter.
 expect(document.querySelector('.hud')).not.toBeNull();expect(document.querySelector('.hud')!.closest('[hidden]')).toBeNull();
 expect(document.querySelector('[aria-label="送信進度"]')).not.toBeNull();expect(document.querySelector('[aria-label="剩餘信件 3 封，共 3 封"]')).not.toBeNull();
 expect(document.querySelector('.mission h1')?.textContent).toMatch(/^前往.+ \d+ 號$/);
 for(const left of [2,1]){
  await move('next letter');const deliver=[...document.querySelectorAll('button')].find(b=>b.getAttribute('aria-label')?.startsWith('投遞信件 · '));expect(deliver).toBeTruthy();
  key('e');await settle();expect(letters()).toHaveLength(left);expect(document.body.textContent).toContain(`還有 ${left} 封`);
 }
 await move('next letter');key('e');await settle();
 expect(letters()).toEqual([]);expect(document.querySelector('[aria-label="送信進度"]')).toBeNull();
 const card=document.querySelector('[role=dialog][aria-labelledby]')!;expect(card.textContent).toContain('送信完成');expect(card.textContent).toContain('最短路線');expect(card.textContent).toMatch(/郵資\+\d+/);
 expect(world().getAttribute('data-world-paused')).toBe('true');
 const book=JSON.parse(localStorage.getItem(POST_SAVE_KEY)!);expect(book.rounds).toBe(1);expect(book.pay).toBeGreaterThan(0);
 button('收下郵資').click();await settle();expect(document.body.textContent).not.toContain('送信完成');expect(world().getAttribute('data-world-paused')).toBe('false');
 await move('post');key('e');await settle();expect(document.body.textContent).toContain('已送 1 輪');
});

it('returns the letters on Escape, paying nothing, and keeps them through a pause',async()=>{
 const {POST_SAVE_KEY}=await import('../../src/app/postSave');
 await start();
 const world=()=>document.querySelector('[data-world-paused]')!,letters=()=>JSON.parse(world().getAttribute('data-letters')!);
 const begin=async()=>{await move('post');key('e');await settle();button('開始送信').click();await settle();button('出發 · 開始計時').click();await settle();expect(letters()).toHaveLength(3);};
 // Esc on the route sheet, before setting off, hands the letters back too.
 await move('post');key('e');await settle();button('開始送信').click();await settle();
 document.querySelector('.letter-plan')!.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));await settle();
 expect(document.querySelector('.letter-plan')).toBeNull();expect(letters()).toEqual([]);expect(document.body.textContent).toContain('信件已退回郵局');
 // Enter on the focused 退回信件 is that button's, not a departure.
 await move('post');key('e');await settle();button('開始送信').click();await settle();
 const back=[...document.querySelectorAll<HTMLButtonElement>('.letter-plan button')].find(b=>b.textContent?.includes('退回信件'))!;back.focus();back.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));await settle();
 expect(document.querySelector('.letter-plan')).not.toBeNull();expect(document.querySelector('[aria-label="送信進度"]')).not.toBeNull();expect(document.body.textContent).not.toContain('計時開始');
 back.click();await settle();expect(letters()).toEqual([]);
 await begin();await move('next letter');key('e');await settle();expect(letters()).toHaveLength(2);
 key('Escape');await settle();
 expect(letters()).toEqual([]);expect(document.querySelector('[aria-label="送信進度"]')).toBeNull();expect(document.body.textContent).toContain('信件已退回郵局');
 expect(document.querySelector('[aria-label="暫停選單"]')).toBeNull();expect(localStorage.getItem(POST_SAVE_KEY)).toBeNull();
 await begin();button('fixture hidden').click();await settle();
 expect(letters()).toHaveLength(3);expect(document.querySelector('[aria-label="暫停選單"]')).not.toBeNull();expect(document.querySelector('[aria-label="送信進度"]')).toBeNull();
 // Back at the gate the round is over.
 button('返回王城南門').click();await settle();expect(letters()).toEqual([]);expect(localStorage.getItem(POST_SAVE_KEY)).toBeNull();
});

const phase=()=>document.querySelector('[data-opening]')!.getAttribute('data-opening');
const fresh=async()=>{app=mount(RegionSession,{target:document.body,props:{onReady:vi.fn(),onFailure:vi.fn(),freshStart:true}});await settle();};
const moving=()=>vi.stubGlobal('matchMedia',()=>({matches:false,addEventListener:()=>{},removeEventListener:()=>{}}));
it('plays a new journey from the boat to the free city, and remembers it is over',async()=>{
 const {OPENING_SAVE_KEY}=await import('../../src/app/openingSave'),{LANDING}=await import('../../src/domain/story/opening');
 moving();await fresh();expect(phase()).toBe('voyage');expect(document.querySelector('[aria-label="乘船前往白城"]')).not.toBeNull();
 expect(JSON.parse(document.querySelector('[data-spawn]')!.getAttribute('data-spawn')!)).toEqual({...LANDING});
 key('m');await settle();expect(document.querySelector('[data-world-paused=false]')).not.toBeNull();
 button('fixture arrive').click();await vi.waitFor(()=>{flushSync();expect(phase()).toBe('ashore');},{timeout:2000});
 expect(localStorage.getItem(OPENING_SAVE_KEY)).toBe('started');
 vi.stubGlobal('matchMedia',()=>({matches:true,addEventListener:()=>{},removeEventListener:()=>{}}));
 await move('guide');expect(button('交談 · 接應員')).toBeTruthy();key('e');await settle();expect(document.querySelector('.overlay')).not.toBeNull();expect(document.querySelector('[data-world-paused=true]')).not.toBeNull();
 await skip();expect(phase()).toBe('lessons');expect(document.querySelector('[aria-label="開場教學"]')?.textContent).toContain('跳躍');
 button('fixture practise').click();await settle();expect(phase()).toBe('report');
 key('e');await settle();await skip();expect(phase()).toBe('');expect(localStorage.getItem(OPENING_SAVE_KEY)).toBe('done');
 expect(document.querySelector('[data-world-paused=false]')).not.toBeNull();expect(document.body.textContent).toContain('自由探索白色王城');
});
it('sails past on Escape, and skips the rest from the pause menu',async()=>{
 const {OPENING_SAVE_KEY}=await import('../../src/app/openingSave');
 moving();await fresh();key('Escape');await vi.waitFor(()=>{flushSync();expect(phase()).toBe('ashore');},{timeout:2000});
 vi.stubGlobal('matchMedia',()=>({matches:true,addEventListener:()=>{},removeEventListener:()=>{}}));
 key('Escape');await settle();expect(document.querySelector('.objective')?.textContent).toContain('前往接應員身邊');[...document.querySelectorAll('button')].find(b=>b.textContent?.includes('略過開場教學'))!.click();
 await vi.waitFor(()=>{flushSync();expect(phase()).toBe('');});expect(localStorage.getItem(OPENING_SAVE_KEY)).toBe('done');
});
it('takes an unfinished opening up again on the quay, and leaves older saves alone',async()=>{
 const {OPENING_SAVE_KEY}=await import('../../src/app/openingSave');
 localStorage.setItem(OPENING_SAVE_KEY,'started');await start();expect(phase()).toBe('ashore');
 await unmount(app!);app=undefined;document.body.innerHTML='';localStorage.clear();
 await start();expect(phase()).toBe('');window.dispatchEvent(new Event('pagehide'));expect(localStorage.getItem(OPENING_SAVE_KEY)).toBeNull();
});
it('keeps the opening to the streets: a stage played before it is over has none of it',async()=>{
 const {OPENING_SAVE_KEY}=await import('../../src/app/openingSave');localStorage.setItem(OPENING_SAVE_KEY,'started');
 await start();expect(document.querySelector('[aria-label="開場教學"]')).not.toBeNull();
 await move('town-1');key('e');await settle();button('開始遠征').click();await settle();
 expect(document.querySelector('[data-expedition]')).not.toBeNull();expect(document.querySelector('[aria-label="開場教學"]')).toBeNull();
 button('返回白色王城').click();await settle();expect(phase()).toBe('ashore');
});
it('keeps a town game\'s result up through the last frantic presses, then plays again on Enter or the pad',async()=>{
 let now=1000;vi.spyOn(performance,'now').mockImplementation(()=>now);
 const spot=spotPoint(MINIGAME_SPOTS[0]);localStorage.setItem(REGION_SAVE_KEY,JSON.stringify({version:1,eastX:-1,city:2,progress:{version:1,discoveries:[],completedExpeditions:[]},position:{x:spot.x,y:regionHeight(spot.x,spot.z)+1.3,z:spot.z}}));
 const restarts=()=>document.querySelector('[data-town-restarts]')!.getAttribute('data-town-restarts'),over=async()=>{button('fixture town game over').click();await settle();};
 await start();key('e');await settle();expect(document.querySelector('[data-town-game=fairy-tennis]')).not.toBeNull();
 await over();key('Enter');now+=RESULT_HOLD*1000-50;key('Enter');await settle();expect(restarts()).toBe('0');expect(document.body.textContent).toContain('RESULT');
 now+=100;window.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',repeat:true,bubbles:true,cancelable:true}));await settle();expect(restarts()).toBe('0');
 key('Enter');await settle();expect(restarts()).toBe('1');expect(document.body.textContent).not.toContain('RESULT');
 // The card's own button is a choice, not a stray press.
 await over();button('再玩一次').click();await settle();expect(restarts()).toBe('2');
});
