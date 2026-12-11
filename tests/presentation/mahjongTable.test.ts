// @vitest-environment jsdom
import {readFileSync} from 'node:fs';
import {afterEach,expect,it,vi} from 'vitest';
import {flushSync,mount,unmount} from 'svelte';
import {initSync,LocalGame} from '../../src/vendor/taiwan-mahjong/mahjong_wasm.js';
import MahjongTable from '../../src/presentation/parlor/MahjongTable.svelte';
import {MAHJONG_SETTINGS,type MahjongGame} from '../../src/presentation/parlor/mahjongGame';
import type {MahjongView} from '../../src/domain/town/mahjongTable';

// The real engine, with opponents that answer at once.
initSync({module:readFileSync('src/vendor/taiwan-mahjong/mahjong_wasm_bg.wasm')});
function engine():MahjongGame{
 const game=new LocalGame('悠太翼','yuuta',JSON.stringify({...MAHJONG_SETTINGS,bot_delay_ms:0}));game.start();
 return {view:()=>JSON.parse(game.view()) as MahjongView,act:id=>game.act(JSON.stringify({action_id:id})),tick:()=>game.tick(),restart:()=>game.start(),dispose:()=>game.free()};
}
let app:ReturnType<typeof mount>|undefined;
afterEach(async()=>{if(app)await unmount(app);app=undefined;document.body.innerHTML='';vi.useRealTimers();vi.restoreAllMocks();});
const settle=async(ms=0)=>{await vi.advanceTimersByTimeAsync(ms);flushSync();};
const button=(text:string)=>[...document.querySelectorAll('button')].find(b=>b.textContent?.trim()===text);
async function open(createGame:()=>Promise<MahjongGame>){
 vi.useFakeTimers({toFake:['setTimeout','clearTimeout','setInterval','clearInterval']});
 const onClose=vi.fn(),playCue=vi.fn();
 app=mount(MahjongTable,{target:document.body,props:{onClose,playCue,createGame}});await settle();await settle();
 return {onClose,playCue};
}

it('plays a whole round through the table and can start another',async()=>{
 const {playCue}=await open(async()=>engine());
 let hands=0;
 for(let step=0;step<6000&&!button('再打一圈');step++){
  const next=button('繼續') as HTMLButtonElement|undefined;
  const control=next??document.querySelector<HTMLButtonElement>('.board:not([inert]) [data-first]:not(:disabled)');
  if(next&&!next.disabled)hands++;
  control?.click();await settle(130);
 }
 expect(button('再打一圈')).toBeTruthy();expect(hands).toBeGreaterThanOrEqual(4);
 expect(playCue).toHaveBeenCalledWith('mahjong.tile');
 // The engine names its bots after the Virtual series cast; the parlor never shows them.
 expect(document.body.textContent).not.toContain('電腦');
 button('再打一圈')!.click();await settle();
 expect(document.querySelector('.panel')).toBeNull();expect(document.querySelector('header')?.textContent).toContain('第 1 局');
},60_000);

it('lifts a tile on the first press, plays it on the second, and asks before leaving',async()=>{
 const {onClose}=await open(async()=>engine());
 const tile=()=>document.querySelector<HTMLButtonElement>('.hand-tile:not(:disabled)');
 for(let i=0;i<40&&!(tile()&&!document.querySelector('.move'));i++){document.querySelector<HTMLButtonElement>('.move.pass')?.click();await settle(130);}
 const press=()=>tile()!.dispatchEvent(new MouseEvent('click',{bubbles:true,detail:1})),own=()=>document.querySelectorAll('.river.own .tile').length,before=own();
 press();flushSync();expect(document.querySelector('.hand-tile.lifted')).not.toBeNull();expect(own()).toBe(before);
 press();flushSync();expect(own()).toBe(before+1);
 const escape=()=>{document.querySelector('.mahjong')!.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));flushSync();};
 escape();expect(button('繼續打')).toBeTruthy();expect(onClose).not.toHaveBeenCalled();
 button('離開')!.click();expect(onClose).toHaveBeenCalledOnce();
});

it('offers a way out when the engine cannot load',async()=>{
 vi.spyOn(console,'error').mockImplementation(()=>{});
 const {onClose}=await open(()=>Promise.reject(new Error('offline')));
 expect(document.body.textContent).toContain('牌桌出了問題');button('離開牌桌')!.click();expect(onClose).toHaveBeenCalledOnce();
});
