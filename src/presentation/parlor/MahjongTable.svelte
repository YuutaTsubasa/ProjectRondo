<script lang="ts">
 import {onMount,tick} from 'svelte';
 import {navigateUi} from '../input/uiNavigation';
 import type {SoundCue} from '../../domain/audio/soundCue';
 import {callText,finalRanking,playerName,relativeSeat,resultTitle,scoreItems,signed,tileName,winningHand,type MahjongAction,type MahjongSeat,type MahjongView} from '../../domain/town/mahjongTable';
 import {createMahjongGame,type MahjongGame} from './mahjongGame';
 import MahjongTile from './MahjongTile.svelte';
 let {onClose,playCue,createGame=createMahjongGame}:{onClose:()=>void;playCue:(cue:SoundCue)=>void;createGame?:()=>Promise<MahjongGame>}=$props();

 const TICK_MS=120,CALL_MS=1300;
 const SOUNDS:Readonly<Record<string,SoundCue>>={discard:'mahjong.tile',chow:'mahjong.call',pung:'mahjong.call',kong:'mahjong.call',ron:'mahjong.win',tsumo:'mahjong.win'};
 const OPPONENTS=[[2,'across'],[3,'left'],[1,'right']] as const;
 let root:HTMLElement,game:MahjongGame|undefined,heard=0;
 let view=$state.raw<MahjongView>(),failed=$state(false),leaving=$state(false),hints=$state(false),selected=$state<string|null>(null);
 let calls=$state<Record<number,string>>({});
 const callTimers=new Map<number,ReturnType<typeof setTimeout>>();

 const seat=(table:MahjongView,relative:number)=>table.seats.find(s=>relativeSeat(s.seat,table.you)===relative)!;
 const me=$derived(view?seat(view,0):undefined);
 const moves=$derived(view?.phase==='playing'?view.actions.filter(a=>a.type!=='discard'):[]);
 const tiles=$derived(me?[...(me.hand??[]).map((code,i)=>({id:`${i}`,code})),...(me.drawn?[{id:'drawn',code:me.drawn}]:[])]:[]);
 const panel=$derived(failed?'failed':leaving?'leave':view?.phase==='hand_over'?'hand':view?.phase==='game_over'?'final':null);
 const next=$derived(view?.actions.find(a=>a.type==='next'));
 const discardFor=(code:string)=>view?.phase==='playing'?view.actions.find(a=>a.type==='discard'&&a.tile===code):undefined;
 /** Where a decision starts: winning if possible, else passing; with neither, the drawn tile. */
 const first=(action:MahjongAction)=>action.type==='ron'||action.type==='tsumo'||action.type==='pass'&&!moves.some(a=>a.type==='ron');

 function refresh(){
  if(!game)return;
  view=game.view();
  const cues=new Set<SoundCue>();
  for(const {seq,seat,kind} of view.events){
   if(seq<=heard)continue;
   heard=seq;
   if(SOUNDS[kind])cues.add(SOUNDS[kind]);
   const text=callText(kind);if(!text)continue;
   calls[seat]=text;clearTimeout(callTimers.get(seat));
   callTimers.set(seat,setTimeout(()=>{delete calls[seat];},CALL_MS));
  }
  cues.forEach(cue=>playCue(cue));
 }
 function guard(run:()=>void){try{run();}catch(error){console.error('Mahjong game failed:',error);failed=true;}}
 function act(action:MahjongAction|undefined){if(!action)return;selected=null;guard(()=>{game?.act(action.id);refresh();});}
 function again(){guard(()=>{game?.restart();refresh();});}
 /** A pointer lifts a tile first and plays it on the second press; keyboard and gamepad have already moved focus to it. */
 function press(event:MouseEvent,id:string,code:string){
  if(event.detail===0||selected===id)act(discardFor(code));else selected=id;
 }
 function key(event:KeyboardEvent){
  event.stopPropagation();
  if(event.key==='Escape'){
   event.preventDefault();if(event.repeat)return;
   if(!view||panel==='final'||panel==='failed')onClose();else leaving=!leaving;
   return;
  }
  const direction=({ArrowUp:'up',ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right',Tab:event.shiftKey?'previous':'next'} as const)[event.key as 'ArrowUp'];
  if(direction){event.preventDefault();navigateUi(direction);}
  else if(event.key==='Enter'||event.key===' '){event.preventDefault();if(!event.repeat)navigateUi('confirm');}
 }
 const decision=$derived(`${view?.decision_id}:${view?.actions.length}:${panel}`);
 $effect(()=>{
  void decision;selected=null;
  let live=true;
  void tick().then(()=>{if(live)([...root.querySelectorAll<HTMLElement>('[data-first]:not(:disabled)')].find(node=>!node.closest('[inert]'))??root).focus({preventScroll:true});});
  return()=>{live=false;};
 });
 onMount(()=>{
  let live=true;
  createGame().then(created=>{if(!live){created.dispose();return;}game=created;guard(refresh);},(error:unknown)=>{console.error('Mahjong engine failed to load:',error);if(live)failed=true;});
  const timer=setInterval(()=>{if(game&&!leaving&&!failed)guard(()=>{if(game!.tick())refresh();});},TICK_MS);
  return()=>{live=false;clearInterval(timer);callTimers.forEach(id=>clearTimeout(id));game?.dispose();game=undefined;};
 });
</script>

{#snippet plate(table:MahjongView,player:MahjongSeat)}
 <div class="plate" class:turn={table.phase==='playing'&&table.turn===player.seat}>
  <b class="wind">{player.wind}</b><span><strong>{playerName(player.seat,table.you)}</strong><small>{player.score} 點{#if player.is_dealer}<em>莊{table.streak?` 連${table.streak}`:''}</em>{/if}</small></span>
  {#if calls[player.seat]}<p class="call">{calls[player.seat]}</p>{/if}
 </div>
{/snippet}
{#snippet shown(player:MahjongSeat,width:number)}
 {#if player.flowers.length}<div class="meld" role="img" aria-label={'花牌 '+player.flowers.map(tileName).join('、')}>{#each player.flowers as code}<MahjongTile {code} width={width*.8}/>{/each}</div>{/if}
 {#each player.melds as meld}<div class="meld" role="img" aria-label={meld.tiles.map(tileName).join('、')}>{#each meld.tiles as code}<MahjongTile {code} {width}/>{/each}</div>{/each}
{/snippet}
{#snippet river(table:MahjongView,player:MahjongSeat,place:string)}
 <div class={['river',place]} role="img" aria-label={`${playerName(player.seat,table.you)} 打出 ${player.discards.map(tileName).join('、')||'無'}`}>
  {#each player.discards as code,i}<MahjongTile {code} width={42} marked={table.last_discard?.seat===player.seat&&table.last_discard.tile===code&&i===player.discards.length-1}/>{/each}
 </div>
{/snippet}

<div class="mahjong" role="dialog" aria-modal="true" aria-label="白石台麻館牌桌" tabindex="-1" bind:this={root} onkeydown={key} onkeyup={event=>event.stopPropagation()}>
 {#if view&&me}
  <div class="board" inert={panel!==null}>
   <header>
    <!-- The engine has already moved on to the next wind when the game ends. -->
    <p>{#if view.phase!=='game_over'}<strong>{view.round_wind}風圈</strong>　第 {view.hand_no} 局{/if}</p>
    <div><button aria-pressed={hints} onclick={()=>hints=!hints}>提示：{hints?'開':'關'}</button><button data-ui-sound="back" onclick={()=>leaving=true}>離開牌桌</button></div>
   </header>
   {#each OPPONENTS as [relative,place]}
    {@const player=seat(view,relative)}
    <section class={['opponent',place]}>
     {@render plate(view,player)}
     <div class="hidden-hand" role="img" aria-label={`手牌 ${player.hand_count} 張`}>{#each {length:player.hand_count}}<MahjongTile width={place==='across'?30:24}/>{/each}</div>
     <div class="shown">{@render shown(player,32)}</div>
    </section>
   {/each}
   <div class="felt">
    {@render river(view,seat(view,2),'across')}
    {@render river(view,seat(view,3),'left')}
    <div class="centre"><small>剩餘</small><strong>{view.wall_count}</strong><small>張</small></div>
    {@render river(view,seat(view,1),'right')}
    {@render river(view,me,'own')}
   </div>
   <div class="prompt">
    {#each moves as action (action.id)}
     <button class="move" class:win={action.type==='ron'||action.type==='tsumo'} class:pass={action.type==='pass'} data-first={first(action)?'':undefined} onclick={()=>act(action)}>{action.label}</button>
    {/each}
    {#if view.my_waits?.length}<p>聽 {view.my_waits.map((code,i)=>`${tileName(code)}（剩 ${view?.my_waits_left?.[i]??0}）`).join('　')}</p>{/if}
    {#if hints&&view.hint&&view.actions.length}<p>{view.hint.text}</p>{/if}
   </div>
   <section class="own-seat">
    {@render plate(view,me)}
    <div class="hand">
     {#each tiles as {id,code},i (id)}
      <button class="hand-tile" class:drawn={id==='drawn'} class:lifted={selected===id} class:hinted={hints&&view.hint?.tile===code} aria-label={tileName(code)} disabled={!discardFor(code)} data-first={i===tiles.length-1&&!moves.some(first)?'':undefined} onclick={event=>press(event,id,code)}><MahjongTile {code} width={68}/></button>
     {/each}
    </div>
    <div class="shown">{@render shown(me,44)}</div>
   </section>
  </div>
 {:else if !failed}<p class="loading">正在洗牌…</p>{/if}

 {#if panel}
  <div class="veil">
   <div class="panel" role="dialog" aria-modal="true" aria-label="牌局訊息" tabindex="-1">
    {#if panel==='failed'}
     <h2>牌桌出了問題</h2><p>這一場沒辦法繼續，請離開後再坐下來一次。</p>
     <div class="buttons"><button class="primary" data-first onclick={onClose}>離開牌桌</button></div>
    {:else if panel==='leave'}
     <h2>要離開牌桌嗎？</h2><p>這一場還沒打完，離開後不會保留。</p>
     <div class="buttons"><button class="primary" data-first onclick={()=>leaving=false}>繼續打</button><button data-ui-sound="back" onclick={onClose}>離開</button></div>
    {:else if panel==='hand'&&view?.result}
     {@const result=view.result}
     <h2>{resultTitle(result,view.you)}</h2>
     {#if result.winner!==null}
      {@const winner=view.seats[result.winner]}
      <div class="winning">{@render shown(winner,38)}<div class="meld">{#each winningHand(winner.hand??[],result.win_tile) as code}<MahjongTile {code} width={42}/>{/each}</div>{#if result.win_tile}<MahjongTile code={result.win_tile} width={50} marked/>{/if}</div>
      <p class="items">{#each scoreItems(result) as item}<span>{item.name} <b>{item.tai} 台</b></span>{:else}<span>沒有台，只算底</span>{/each}</p>
     {:else}<p>牌摸完了，沒有人胡牌。</p>{/if}
     <ul>{#each view.seats as player}<li><span>{playerName(player.seat,view.you)}</span><b class:up={result.deltas[player.seat]>0} class:down={result.deltas[player.seat]<0}>{signed(result.deltas[player.seat])}</b><span>{player.score} 點</span></li>{/each}</ul>
     <div class="buttons"><button class="primary" data-first disabled={!next} onclick={()=>act(next)}>繼續</button></div>
    {:else if panel==='final'&&view}
     <h2>這一圈打完了</h2>
     <ol>{#each finalRanking(view.seats) as player,i}<li class:mine={player.seat===view.you}><b>{i+1}</b><span>{playerName(player.seat,view.you)}</span><span>{signed(player.score)} 點</span></li>{/each}</ol>
     <div class="buttons"><button class="primary" data-first onclick={again}>再打一圈</button><button data-ui-sound="back" onclick={onClose}>離開牌桌</button></div>
    {/if}
   </div>
  </div>
 {/if}
</div>

<style>
 .mahjong{position:absolute;inset:0;z-index:40;outline:none;color:#f3f6ff;font:500 20px/1.5 var(--font-body);background:radial-gradient(circle at 50% 42%,#4a3828,#1c1511 80%);animation:sit .3s ease-out both}
 .board{position:absolute;inset:0;max-width:2200px;margin:auto;padding:22px 40px 26px;box-sizing:border-box;display:grid;grid-template:'head head head' 52px 'left across right' 108px 'left felt right' minmax(0,1fr) 'prompt prompt prompt' 84px 'own own own' 142px / 330px minmax(0,1fr) 330px;gap:10px 20px}
 header{grid-area:head;display:flex;justify-content:space-between;align-items:center}header p{margin:0}header strong{font-size:26px;letter-spacing:.1em}header div{display:flex;gap:14px}
 button{font:inherit;color:inherit;cursor:pointer}
 header button,.buttons button,.move{min-height:48px;padding:6px 24px;border:1px solid #dbe8ff99;background:#14264bcc;border-radius:4px}
 button:hover:not(:disabled){filter:brightness(1.12)}button:focus-visible{outline:3px solid #b9ddff;outline-offset:3px}
 .opponent{display:flex;flex-direction:column;gap:14px;min-width:0}.opponent.left{grid-area:left}.opponent.right{grid-area:right;align-items:flex-end}.opponent.across{grid-area:across;flex-direction:row;align-items:center;justify-content:center;gap:24px}
 .hidden-hand{display:flex;flex-wrap:wrap;gap:2px}.across .hidden-hand{flex-wrap:nowrap}.left .hidden-hand,.right .hidden-hand{max-width:232px}
 .shown{display:flex;flex-wrap:wrap;gap:8px 14px;align-items:flex-end}.right .shown{justify-content:flex-end}.across .shown{max-width:560px}
 .meld{display:flex;gap:2px;align-items:flex-end}
 .plate{position:relative;flex:none;box-sizing:border-box;width:262px;display:flex;align-items:center;gap:12px;padding:8px 14px;background:#101d3bd9;border:1px solid #7f9ccf66;border-radius:4px}
 .plate.turn{border-color:#ffd166;box-shadow:0 0 18px #ffd16655}.plate strong,.plate small{display:block;white-space:nowrap}.plate strong{font-size:19px}.plate small{font-size:17px;color:#c6d5f2}.plate em{margin-left:10px;padding:0 7px;font-style:normal;color:#fff;background:#b3302b;border-radius:3px}
 .wind{font-size:30px;line-height:1;color:#ffd166}
 .call{position:absolute;z-index:2;top:50%;left:50%;margin:0;padding:4px 26px;translate:-50% -50%;font-size:38px;font-weight:700;line-height:1.3;white-space:nowrap;color:#122552;background:#fffaf0;border:3px solid #ffd166;border-radius:8px;box-shadow:0 6px 22px #0008;animation:call .18s ease-out}
 .felt{grid-area:felt;min-height:0;display:grid;grid-template:'across across across' 134px 'left centre right' minmax(0,1fr) 'own own own' 134px / minmax(0,1fr) 170px minmax(0,1fr);gap:10px;padding:14px;box-sizing:border-box;background:radial-gradient(circle,#3a8262,#28614a 80%);border:12px solid #5b4029;border-radius:14px;box-shadow:inset 0 0 40px #0006,0 12px 40px #0008}
 .river{display:flex;flex-wrap:wrap;gap:3px;align-content:flex-start;min-width:0}.river.across{grid-area:across;justify-self:center;width:585px}.river.own{grid-area:own;justify-self:center;width:585px}.river.left{grid-area:left;justify-self:end;width:315px;align-content:center}.river.right{grid-area:right;width:315px;align-content:center}
 .centre{grid-area:centre;align-self:center;display:flex;align-items:baseline;justify-content:center;gap:7px;padding:14px 0;background:#123a2acc;border:1px solid #cba968;border-radius:8px}.centre strong{font-size:42px;line-height:1;font-variant-numeric:tabular-nums}.centre small{font-size:17px}
 .prompt{grid-area:prompt;display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:4px 14px}.prompt p{margin:0;font-size:19px;color:#ffe9b5}
 .move{min-width:104px;font-size:22px;font-weight:700;background:#2a55c9;border-color:#cfe0ff}.move.win{background:#c2362f;border-color:#ffd9a0}.move.pass{background:#39465f}
 .own-seat{grid-area:own;display:flex;align-items:flex-end;justify-content:center;gap:24px;min-width:0}.own-seat .plate{align-self:center}
 .hand{flex:none;display:flex;gap:3px;align-items:flex-end}.hand-tile{display:block;line-height:0;padding:0;border:0;background:none;border-radius:9px;transition:transform .12s}.hand-tile.drawn{margin-left:18px}.hand-tile:disabled{cursor:default}
 .hand-tile:hover:not(:disabled),.hand-tile:focus-visible{transform:translateY(-8px)}.hand-tile.lifted{transform:translateY(-22px)}.hand-tile.hinted{box-shadow:0 0 0 3px #ffd166,0 0 18px #ffd166}
 .loading{position:absolute;inset:0;display:grid;place-items:center;margin:0;font-size:26px}
 .veil{position:absolute;inset:0;z-index:3;display:grid;place-items:center;background:#0b142a8c}
 .panel{box-sizing:border-box;min-width:620px;max-width:1300px;padding:34px 48px;text-align:center;color:#122552;background:linear-gradient(115deg,#eaf2ff,#fbfcff 47%,#e9f2ff);border:1px solid #fff;box-shadow:0 22px 70px #0009}
 h2{margin:0 0 14px;font-size:32px;letter-spacing:.06em}.panel p{margin:0 0 18px}
 .winning{display:flex;flex-wrap:wrap;justify-content:center;align-items:flex-end;gap:10px 16px;margin-bottom:18px}.items{display:flex;flex-wrap:wrap;justify-content:center;gap:6px 22px}.items b{color:#b3302b}
 ul,ol{list-style:none;margin:0 auto 24px;padding:0;width:560px}li{display:grid;grid-template-columns:1fr 110px 130px;padding:7px 12px;text-align:right;border-bottom:1px solid #b9cbe9;font-variant-numeric:tabular-nums}li span:first-child{text-align:left}ol li{grid-template-columns:50px 1fr 150px;text-align:left}ol li span:last-child{text-align:right}.mine{background:#d6e4ff;font-weight:700}.up{color:#1c7a3e}.down{color:#b3302b}
 .buttons{display:flex;justify-content:center;gap:18px}.buttons button{min-width:170px;color:#122552;background:#fff;border-color:#8fa9d6}.buttons .primary{color:#fff;background:#2f62f0}.buttons button:focus-visible{outline-color:#143991}
 @keyframes sit{from{opacity:0}}@keyframes call{from{opacity:0;scale:.7}}
 @media(prefers-reduced-motion:reduce){.mahjong,.call{animation:none}.hand-tile{transition:none}}
</style>
