<script lang="ts">
 import {onDestroy,onMount} from 'svelte';
 import {BOARD,NO_INPUT,type MinigameId,type MinigameInput,type MinigameResult,type MinigameRules,type MinigameSpot} from '../../domain/minigames/minigame';
 import {fairyTennis} from '../../domain/minigames/fairyTennis';
 import {hotSpringInn} from '../../domain/minigames/hotSpringInn';
 import {snowballFight} from '../../domain/minigames/snowballFight';
 import {desertBike} from '../../domain/minigames/desertBike';
 import {DRAW} from './drawMinigames';
 import {inputStatus} from '../input/deviceInput';
 import {regionModal} from '../region/regionModal';

 /**
  * A continental town's game on a board of its own, over the paused world. Keyboard, pad, mouse and touch all
  * play; the result goes back to the session to be logged.
  */
 let {spot,best,onFinish,onClose}:{spot:MinigameSpot;best:number|undefined;onFinish:(result:MinigameResult)=>{record:boolean};onClose:()=>void}=$props();
 const RULES:Record<MinigameId,MinigameRules<unknown>>={'fairy-tennis':fairyTennis,'hot-spring-inn':hotSpringInn,'snowball-fight':snowballFight,'desert-bike':desertBike} as Record<MinigameId,MinigameRules<unknown>>;
 const HELP:Record<MinigameId,{keys:string;touch:string}>={
  'fairy-tennis':{keys:'←→↑↓／WASD 移動　空白鍵／J 揮拍（球進到圓圈內時）',touch:'點球場揮拍，往點的方向跑'},
  'hot-spring-inn':{keys:'←→ 選浴池　空白鍵／J 帶客人入浴　↑／K 加柴升溫',touch:'點浴池選擇，再點一次帶客人入浴；點「加柴」升溫'},
  'snowball-fight':{keys:'←→ 瞄準　空白鍵／J 丟雪球　按住 ↓／K 蹲下躲雪球',touch:'點哪裡丟哪裡；按住「蹲下」躲雪球'},
  'desert-bike':{keys:'←→ 換車道　按住 ↓／K 煞車　油門自動',touch:'點畫面左半／右半換車道'},
 };
 const rules=$derived(RULES[spot.id]);
 const titleId=$props.id();
 let canvas=$state<HTMLCanvasElement>();
 let game:unknown=null,seed=Date.now();
 let hud=$state({score:'',status:''}),result=$state<MinigameResult|null>(null),record=$state(false);
 const keys=new Set<string>();let pressed={action:false,alt:false},pointer:MinigameInput['pointer']|undefined,pointerHeld=false;
 let touch={left:false,right:false,down:false,alt:false};
 let frame=0,last=0,padWas={action:false,alt:false};
 function start(){seed++;game=rules.create(seed);result=null;record=false;hud=rules.hud(game);}
 function readPad(){
  const pad=[...(navigator.getGamepads?.()??[])].find(Boolean);
  if(!pad)return {left:false,right:false,up:false,down:false,action:false,alt:false};
  const ax=pad.axes[0]??0,ay=pad.axes[1]??0,b=(i:number)=>!!pad.buttons[i]?.pressed;
  return {left:ax<-.4||b(14),right:ax>.4||b(15),up:ay<-.4||b(12),down:ay>.4||b(13),action:b(0),alt:b(2)||b(1)};
 }
 function loop(now:number){
  frame=requestAnimationFrame(loop);
  const dt=Math.min(.05,last?(now-last)/1000:0);last=now;
  if(!game||!canvas)return;
  if(!result){
   const pad=readPad(),k=(...names:string[])=>names.some(n=>keys.has(n));
   const input:MinigameInput={
    left:k('arrowleft','a')||pad.left||touch.left,right:k('arrowright','d')||pad.right||touch.right,up:k('arrowup','w')||pad.up,down:k('arrowdown','s')||pad.down||touch.down,
    action:k(' ','j','e','enter')||pad.action,actionPressed:pressed.action||(pad.action&&!padWas.action),
    alt:k('k','f','shift')||pad.alt||touch.alt,altPressed:pressed.alt||(pad.alt&&!padWas.alt),
    pointer,
   };
   padWas={action:pad.action,alt:pad.alt};pressed={action:false,alt:false};
   if(pointer){pointer={...pointer,pressed:false};}
   game=rules.step(game,input,dt);hud=rules.hud(game);
   const done=rules.result(game);
   if(done){result=done;record=onFinish(done).record;}
  }
  const c=canvas.getContext('2d');if(!c)return;
  c.setTransform(canvas.width/BOARD.width,0,0,canvas.height/BOARD.height,0,0);
  DRAW[spot.id](c,game as never);
 }
 function key(event:KeyboardEvent,down:boolean){
  event.stopPropagation();
  const name=event.key.toLowerCase();
  if(down&&name==='escape'){event.preventDefault();onClose();return;}
  if(result&&down&&(name==='enter'||name===' ')&&!(event.target instanceof HTMLButtonElement)){event.preventDefault();start();return;}
  if(['arrowleft','arrowright','arrowup','arrowdown',' ','tab'].includes(name)&&name!=='tab')event.preventDefault();
  if(down){if(!keys.has(name)&&!event.repeat){if([' ','j','e','enter'].includes(name))pressed.action=true;if(['k','f','shift'].includes(name))pressed.alt=true;}keys.add(name);}else keys.delete(name);
 }
 function boardPoint(event:PointerEvent){const r=canvas!.getBoundingClientRect();return {x:(event.clientX-r.left)/r.width*BOARD.width,y:(event.clientY-r.top)/r.height*BOARD.height};}
 function pointerDown(event:PointerEvent){pointerHeld=true;pointer={...boardPoint(event),pressed:true};}
 function pointerMove(event:PointerEvent){if(event.pointerType==='mouse'||pointerHeld)pointer={...boardPoint(event),pressed:pointer?.pressed??false};}
 function pointerUp(){pointerHeld=false;}
 const hold=(name:keyof typeof touch,on:boolean)=>(event:PointerEvent)=>{event.preventDefault();touch={...touch,[name]:on};if(on&&name==='alt')pressed.alt=true;};
 onMount(()=>{start();frame=requestAnimationFrame(loop);const up=(e:KeyboardEvent)=>keys.delete(e.key.toLowerCase());window.addEventListener('keyup',up);window.addEventListener('blur',()=>keys.clear());return()=>window.removeEventListener('keyup',up);});
 onDestroy(()=>cancelAnimationFrame(frame));
 const touchDevice=$derived($inputStatus.device==='touch');
</script>
<div class="minigame" role="dialog" aria-modal="true" aria-labelledby={titleId} tabindex="-1" use:regionModal onkeydown={e=>key(e,true)} onkeyup={e=>key(e,false)}>
 <section class="cabinet">
  <header>
   <div><p class="eyebrow">{spot.english}</p><h2 id={titleId}>{spot.name}</h2></div>
   <p class="score" aria-live="polite"><b>{hud.score}</b><small>{hud.status}</small></p>
   <button class="close" onclick={onClose} aria-label="離開">✕</button>
  </header>
  <div class="board">
   <canvas bind:this={canvas} tabindex="0" data-game-entry width={BOARD.width*2} height={BOARD.height*2} onpointerdown={pointerDown} onpointermove={pointerMove} onpointerup={pointerUp} onpointerleave={pointerUp} aria-label={`${spot.name}遊戲畫面`}></canvas>
   {#if result}
    <div class="result">
     <p class="grade"><small>評價</small><b>{result.grade}</b></p>
     <p class="line">{result.line}</p>
     <p class="points">得分 {result.score}{#if record}　<em>最佳紀錄！</em>{:else if best!==undefined}　<small>最佳 {Math.max(best,result.score)}</small>{/if}</p>
     <div class="actions"><button data-game-entry onclick={start}>再玩一次</button><button onclick={onClose}>離開</button></div>
    </div>
   {/if}
  </div>
  {#if touchDevice}
   <div class="pads">
    <button onpointerdown={hold('left',true)} onpointerup={hold('left',false)} onpointerleave={hold('left',false)}>←</button>
    <button onpointerdown={hold('right',true)} onpointerup={hold('right',false)} onpointerleave={hold('right',false)}>→</button>
    <button onpointerdown={hold('down',true)} onpointerup={hold('down',false)} onpointerleave={hold('down',false)}>{spot.id==='snowball-fight'?'蹲下':spot.id==='desert-bike'?'煞車':'↓'}</button>
    {#if spot.id==='hot-spring-inn'}<button onpointerdown={hold('alt',true)} onpointerup={hold('alt',false)}>加柴</button>{/if}
   </div>
   <p class="help">{HELP[spot.id].touch}</p>
  {:else if $inputStatus.device==='gamepad'}
   <p class="help">左搖桿／十字鍵 移動　{$inputStatus.family==='playstation'?'✕':'A'} 主要動作　{$inputStatus.family==='playstation'?'□':'X'} 次要動作</p>
  {:else}
   <p class="help">{HELP[spot.id].keys}　Esc 離開</p>
  {/if}
 </section>
</div>
<style>
 .minigame{position:fixed;inset:0;display:grid;place-items:center;background:#06142bb0;font-family:var(--font-body);color:#fffdf4;z-index:20}
 .cabinet{width:min(92vw,960px);padding:14px 18px 12px;background:linear-gradient(#173d74f5,#0f2b55f5);border:1px solid #f2c64a;border-left:4px solid #f2c64a;box-shadow:0 12px 40px #04142b80}
 header{display:flex;align-items:center;gap:16px;margin-bottom:10px}
 header>div{flex:1}
 .eyebrow{margin:0;font-size:11px;letter-spacing:3px;color:#f8e3a4}
 h2{margin:2px 0 0;font-size:24px;letter-spacing:4px}
 .score{margin:0;display:flex;flex-direction:column;align-items:flex-end}
 .score b{font-size:26px;font-variant-numeric:tabular-nums;color:#ffe48a}
 .score small{font-size:13px;color:#d7e3f3}
 .close{background:none;border:1px solid #f2c64a88;color:#fffdf4;width:34px;height:34px;font-size:16px;cursor:pointer}
 .board{position:relative;aspect-ratio:16/9}
 canvas{display:block;width:100%;height:100%;touch-action:none;border:1px solid #f2c64a55;background:#0b2246}
 .result{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;background:#06142bcc}
 .grade{margin:0;display:flex;align-items:baseline;gap:12px}.grade small{font-size:16px;letter-spacing:2px}.grade b{font-size:72px;line-height:1;color:#ffe48a}
 .line{margin:0;font-size:18px}.points{margin:0;font-size:16px}.points em{color:#ffe48a;font-style:normal;font-weight:800}
 .actions{display:flex;gap:12px;margin-top:8px}
 .actions button,.pads button{padding:10px 22px;font:700 16px var(--font-body);color:#173d74;background:#f2c64a;border:0;cursor:pointer}
 .actions button+button{background:#d7e3f3}
 .pads{display:flex;gap:10px;justify-content:center;margin-top:10px}.pads button{min-width:72px;padding:14px 18px;touch-action:none}
 .help{margin:10px 0 0;font-size:13px;letter-spacing:1px;color:#d7e3f3;text-align:center}
</style>
