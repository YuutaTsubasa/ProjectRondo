<script lang="ts">
 import {STAGE_CATALOG,getStageInfo} from '../../content/stageCatalog';
 import {stageKind,type StageId} from '../../domain/stage/stageIds';
 import InputHint from '../input/InputHint.svelte';
 import {onDestroy,onMount,tick} from 'svelte';
 import type {FrontDoorAction} from '../../app/frontDoor';
 import {REGION_VISTAS,type RegionProgress} from '../../domain/region/regionProgress';
 import {explorationObjective} from '../../domain/region/regionObjectives';
 import RondoWordmark from './RondoWordmark.svelte';
 import SettingsScreen from '../settings/SettingsScreen.svelte';
 import {HEROES,HERO_LABEL,type Hero} from '../../domain/hero';
 import {heroChoice} from './heroChoice.svelte';
 let {phase,onAction,onStageSelect,saveAvailable=false,saveProgress,menuError=''}:{phase:'new-game'|'load-game'|'extras';onAction:(action:FrontDoorAction)=>void;onStageSelect?:(stage:StageId)=>void;saveAvailable?:boolean;saveProgress?:RegionProgress;menuError?:string}=$props();
 const steps=[{title:'選擇騎士',en:'YOUR KNIGHT'},{title:'旅程介紹',en:'THE JOURNEY'},{title:'遊戲設定',en:'PREFERENCES'},{title:'開始確認',en:'CONFIRM'}];
 const extras=[
  ...STAGE_CATALOG.filter(s=>s.id!=='course'&&s.id!=='palace').map(s=>({id:s.id,label:s.title,title:s.title,en:(s.kind==='course'?'3D TRIAL ':'2D TRIAL ')+s.number,tag:s.kind==='course'?'3D 試煉':'2.5D 試煉',description:s.description,short:`${s.coins} 枚金幣 · ${s.checkpoints} 處紀錄點`,group:'trials'})),
  {id:'course',label:'試玩第一關',title:'白宮天廊',en:'PALACE SKYWAY',tag:'3D 試煉',description:getStageInfo('course').description,short:'衝刺、滑鏟與滑軌。',group:'trials'},
  {id:'palace',label:'試玩 2D 關卡',title:'白宮引水道',en:'PALACE AQUEDUCT',tag:'2.5D 試煉',description:'沿著宮殿水道橫向前進，穿梭廊橋、躍過斷層，突破騎士守衛。',short:'橫向跑跳與騎士守衛。',group:'trials'},
  {id:'town',label:'白色王城',title:'白色王城',en:'WHITE PALACE TOWN',tag:'自由漫遊',description:'接續目前旅程，在王城和草原到處逛逛，找找試煉入口。',short:'接續旅程 · 到處逛逛。',group:'town'},
 ] as const;
 const groups=[{id:'all',title:'所有內容',en:'ALL CONTENT'},{id:'trials',title:'跑跳試煉',en:'TRIALS'},{id:'town',title:'王城漫遊',en:'EXPLORATION'}];
 let step=$state(0),group=$state('all'),selected=$state<(typeof extras)[number]['id']>('course'),settingsOpen=$state(false),leaving=$state(false);
 let root:HTMLDivElement,timer:ReturnType<typeof setTimeout>|undefined;
 const title=$derived(phase==='new-game'?'NEW GAME':phase==='load-game'?'LOAD GAME':'EXTRA');
 const subtitle=$derived(phase==='new-game'?'開始新旅程':phase==='load-game'?'繼續旅程':'額外內容');
 const selection=$derived(extras.find(item=>item.id===selected)!);
 const entries=$derived(extras.filter(item=>group==='all'||item.group===group).sort((a,b)=>(a.id==='course'?-2:a.id==='palace'?-1:0)-(b.id==='course'?-2:b.id==='palace'?-1:0)));
 const contentKey=$derived(phase==='new-game'?String(step):phase==='extras'?group:'save');
 onMount(()=>{root.querySelector<HTMLElement>(phase==='new-game'?'[data-game-entry]':'nav button')?.focus({preventScroll:true});});
 onDestroy(()=>{if(timer)clearTimeout(timer);heroChoice.choosing=false;heroChoice.focus=null;heroChoice.picked=null;});
 const last=steps.length-1;
 /** The knight this new journey starts as: kept while New Game is open, and the one the portrait shows. */
 const picked=$derived(heroChoice.picked??heroChoice.saved);
 $effect(()=>{heroChoice.choosing=phase==='new-game'&&step===0;if(heroChoice.choosing&&heroChoice.focus===null)heroChoice.focus=picked;});
 function pick(hero:Hero){heroChoice.picked=hero;heroChoice.focus=hero;}
 /** Pointing at a knight turns them to look at you; leaving them turns them back to the one picked. */
 function point(hero:Hero|null){heroChoice.focus=hero??picked;}
 function navigate(action:FrontDoorAction,stage?:StageId){
  if(leaving)return;leaving=true;
  const finish=()=>{if(stage&&onStageSelect)onStageSelect(stage);else onAction(action);leaving=false;};
  if(!globalThis.matchMedia||matchMedia('(prefers-reduced-motion: reduce)').matches)finish();else timer=setTimeout(finish,240);
 }
 async function goStep(next:number){step=next;await tick();if(!settingsOpen&&!leaving)root.querySelector<HTMLElement>('[data-game-entry]')?.focus({preventScroll:true});}
 function back(){if(phase==='new-game'&&step>0)void goStep(step-1);else navigate('back');}
 function chooseGroup(id:string){group=id;if(!extras.some(item=>item.id===selected&&(id==='all'||item.group===id)))selected=id==='town'?'town':'course';}
 async function closeSettings(){settingsOpen=false;await tick();root.querySelector<HTMLButtonElement>('[data-open-settings]')?.focus();}
 function keys(event:KeyboardEvent){
  if(event.defaultPrevented||settingsOpen||event.ctrlKey||event.metaKey||event.altKey)return;
  if(event.key==='Escape'){event.preventDefault();event.stopPropagation();if(!event.repeat&&!leaving)back();return;}
  if(leaving)return;
  if(event.key==='Tab'){
   const items=[...root.querySelectorAll<HTMLElement>('button:not([disabled]),input,select')];const index=items.indexOf(document.activeElement as HTMLElement);event.preventDefault();items[(index+(event.shiftKey?items.length-1:1)+items.length)%items.length]?.focus();
  }
 }
 function rowKeys(event:KeyboardEvent){if(!['ArrowUp','ArrowDown','Home','End'].includes(event.key))return;event.preventDefault();event.stopPropagation();const items=[...(event.currentTarget as HTMLElement).parentElement!.querySelectorAll<HTMLButtonElement>('button:not([disabled])')];const index=items.indexOf(event.currentTarget as HTMLButtonElement);items[event.key==='Home'?0:event.key==='End'?items.length-1:(index+(event.key==='ArrowDown'?1:items.length-1))%items.length]?.focus();}
</script>
<svelte:window onkeydown={keys}/>
<div class="inner-page" class:leaving class:covered={settingsOpen} inert={leaving||settingsOpen} bind:this={root} onkeydown={event=>{keys(event);event.stopPropagation();}} role="dialog" aria-modal="true" tabindex="-1" aria-label={title+' · '+subtitle}>
 <div class="page-brand"><RondoWordmark compact/><p>BEYOND THE FAMILIAR SKY.</p></div>
 <div class="inner-layout">
  <aside class="journey-rail">
   <header><svg viewBox="0 0 64 80" aria-hidden="true"><path d="m32 0 4 29 16-15-12 21 24 5-24 5 12 21-16-15-4 29-4-29-16 15 12-21L0 40l24-5-12-21 16 15Z"/></svg><div><h1>{title}</h1><p>{subtitle}</p></div></header>
   <nav aria-label={phase==='new-game'?'新旅程步驟':phase==='extras'?'額外內容分類':'存檔分類'}>
    {#if phase==='new-game'}{#each steps as item,index}<button class:current={step===index} aria-current={step===index?'step':undefined} onclick={()=>goStep(index)} onkeydown={rowKeys}><span class="dot" aria-hidden="true"></span><b>0{index+1}</b><span>{item.title}<small>{item.en}</small></span></button>{/each}
    {:else if phase==='extras'}{#each groups as item,index}<button class:current={group===item.id} aria-current={group===item.id?'page':undefined} onclick={()=>chooseGroup(item.id)} onkeydown={rowKeys}><span class="dot" aria-hidden="true"></span><b>0{index+1}</b><span>{item.title}<small>{item.en}</small></span></button>{/each}
    {:else}<button class="current" aria-current="page" onclick={()=>root.querySelector<HTMLButtonElement>('.save-slot')?.focus()}><span class="dot" aria-hidden="true"></span><b>01</b><span>自動存檔<small>AUTO SAVE</small></span></button>{/if}
   </nav>
   <p class="rail-note">A JOURNEY<br/>BEYOND<br/>THE KNOWN.<i></i><span>沿著風的方向，<br/>走向未曾見過的世界。</span></p>
  </aside>
  <section class="page-body" data-input-scroll>
   {#key contentKey}<div class="body-content">
   <header class="section-heading"><h2 tabindex="-1">{phase==='new-game'?steps[step].title:phase==='load-game'?'選擇存檔':'選擇內容'}</h2><p>{phase==='new-game'?(step===0?'這段旅程，要以哪一位騎士的身分出發？':step===1?'從白色王城，展開悠太翼的第一段旅程。':step===2?'準備好舒適的畫面與聲音，再出發。':'確認這次旅程，然後踏出第一步。'):phase==='load-game'?'拾起上次留下的足跡。':'選擇一段試煉，或讓腳步在王城停留。'}</p></header>
   {#if phase==='new-game'}
    {#if step===0}<div class="hero-choice" role="radiogroup" aria-label="選擇騎士">{#each HEROES as hero}<button class="option-row" class:selected={picked===hero} role="radio" aria-checked={picked===hero} onclick={()=>pick(hero)} onpointerenter={()=>point(hero)} onpointerleave={()=>point(null)} onfocus={()=>point(hero)} onblur={()=>point(null)} onkeydown={rowKeys}><span class="diamond" aria-hidden="true">{picked===hero?'✦':'✧'}</span><span class="option-title">{HERO_LABEL[hero].name}<small>{HERO_LABEL[hero].english}</small></span><span class="option-description">{hero==='male'?'白髮紅眼，一身白銀盔甲。':'白色長髮，一身白銀盔甲。'}</span>{#if picked===hero}<b aria-hidden="true">✓</b>{/if}</button>{/each}</div>
     <p class="hero-note">選好後也能再回來換；開始遊戲時才會決定。</p>
    {:else if step===1}<div class="chapter-ribbon"><span class="diamond" aria-hidden="true">✧</span><div><strong>白色王城與白潮原野</strong><small>WHITE CITY & FIELDS</small></div><span class="ribbon-arrow" aria-hidden="true">›</span></div>
     <div class="story-copy"><h3>今天沒有要緊事</h3><p>海邊的白色王城，城門外是一大片草原。<br/>沒有非做不可的任務，想去哪就去哪。</p><p>逛街、看海、爬到高處，<br/>或是找接待員挑戰 2D 和 3D 關卡。</p></div>
     <div class="journey-tags"><span>王城與草原</span><span>自由探索</span><span>2D / 3D 遠征</span></div>
    {:else if step===2}
     <button class="option-row selected config-row" data-open-settings onclick={()=>settingsOpen=true}><span class="diamond" aria-hidden="true">✧</span><span class="option-title">顯示與音效<small>DISPLAY & AUDIO</small></span><span class="option-description">調整畫質、全螢幕與各項音量。</span><b aria-hidden="true">›</b></button>
     <div class="control-summary"><h3>旅途中的基本操作</h3><dl><div><dt>移動</dt><dd><kbd><InputHint label="W A S D"/></kbd></dd></div><div><dt>跳躍 / 二段跳</dt><dd><kbd><InputHint label="Space"/></kbd></dd></div><div><dt>調查與互動</dt><dd><kbd><InputHint label="E"/></kbd></dd></div><div><dt>暫停</dt><dd><kbd><InputHint label="Esc"/></kbd></dd></div></dl><p>途中也能從暫停選單調整設定。</p></div>
    {:else}<div class="chapter-ribbon"><span class="diamond" aria-hidden="true">✧</span><div><strong>悠太翼 · 白潮原野</strong><small>A NEW JOURNEY BEGINS</small></div></div><div class="confirmation"><h3>準備好出發了嗎？</h3><p>從王城南門開始。<br/>探索進度會自動儲存。</p>{#if saveAvailable}<p class="save-warning">目前的旅程會先保留一份備份，再開始新的自動存檔。</p>{/if}</div>{/if}
   {:else if phase==='load-game'}
    <button class="option-row save-slot" class:selected={saveAvailable} aria-label="自動存檔" disabled={!saveAvailable}><span class="diamond" aria-hidden="true">◇</span><span class="option-title">{saveAvailable?'白潮原野':'尚無存檔'}<small>AUTO SAVE · 01</small></span><span class="option-description">{saveAvailable?explorationObjective.title:'開始新旅程後，會在這裡留下紀錄。'}</span>{#if saveAvailable}<b aria-hidden="true">✓</b>{/if}</button>
    {#if saveAvailable}<div class="save-details"><h3>{explorationObjective.title}</h3><p>{explorationObjective.detail}</p>{#if saveProgress}<dl><div><dt>發現風景</dt><dd>{saveProgress.discoveries.length}<small> / {REGION_VISTAS.length}</small></dd></div><div><dt>完成遠征</dt><dd>{saveProgress.completedExpeditions.length}<small> / 2</small></dd></div></dl>{/if}</div>{:else}<div class="empty-save"><span aria-hidden="true">◇</span><h3>旅程，還等著你開始。</h3><p>目前沒有可讀取的自動存檔。</p></div>{/if}
   {:else}<div class="extra-options" data-input-scroll aria-label="可遊玩內容">{#each entries as item}<button class="option-row" class:selected={selected===item.id} aria-pressed={selected===item.id} aria-label={item.label} onclick={()=>selected=item.id} onkeydown={rowKeys}><span class="diamond" aria-hidden="true">✧</span><span class="option-title">{item.title}<small>{item.en}</small></span><span class="option-description">{item.short}</span><b aria-hidden="true">›</b></button>{/each}</div><div class="extra-description"><span>{selection.tag}</span><p>{selection.description}</p></div>{/if}
   </div>{/key}
   <div class="journey-preview"><figure><img src="/title/white-palace-city-v1.png" alt="白色王城景觀意象"/><figcaption>WHITE PALACE · 景觀意象</figcaption></figure><div><small>{phase==='extras'?selection.en:'A JOURNEY BEYOND THE KNOWN.'}</small><i></i><p>{phase==='load-game'?'從上次停下的地方繼續。':phase==='extras'?'下一步，交給你的腳步。':'與悠太翼一起，走向更寬廣的明天。'}</p></div></div>
   {#if menuError}<p class="error" role="alert">{menuError}</p>{/if}
   {#if phase==='new-game'}<button class="primary" data-game-entry aria-label={step===last?'確認開始新旅程':step===0?`以${HERO_LABEL[picked].name}出發，繼續至旅程介紹`:step===1?'繼續至遊戲設定':'前往開始確認'} onclick={()=>{if(step===0)heroChoice.picked=picked;if(step<last)void goStep(step+1);else navigate('confirm-new');}}><span aria-hidden="true">✧</span><span>{step===last?'開始遊戲':'繼續'}<small>{step===last?'START GAME':'CONTINUE'}</small></span><b aria-hidden="true">›</b></button>
   {:else if phase==='load-game'}<button class="primary" disabled={!saveAvailable} aria-label="繼續旅程" onclick={()=>navigate('continue')}><span aria-hidden="true">✧</span><span>繼續旅程<small>CONTINUE JOURNEY</small></span><b aria-hidden="true">›</b></button>
   {:else}<button class="primary" aria-label="進入選擇內容" onclick={()=>selected==='town'?navigate('town'):navigate(stageKind(selected),selected)}><span aria-hidden="true">✧</span><span>{selected==='town'?'前往王城':'開始試煉'}<small>{selected==='town'?'ENTER THE CITY':'START TRIAL'}</small></span><b aria-hidden="true">›</b></button>{/if}
  </section>
 </div>
 <button class="page-back" data-ui-sound="back" aria-label={phase==='new-game'&&step>0?'返回上一步':'返回主選單'} onclick={back}><kbd><InputHint label="Esc"/></kbd><span>{phase==='new-game'&&step>0?'上一步':'返回'}<small>BACK</small></span></button>
</div>
{#if settingsOpen}<SettingsScreen onClose={closeSettings}/>{/if}
<style>
 .extra-options{max-height:34cqh;overflow-y:auto;scrollbar-width:thin}.inner-page{position:absolute;inset:0;z-index:3;height:100%;overflow:clip;color:#173359;font-family:var(--font-body);animation:inner-in .3s ease-out both;scrollbar-width:thin;scrollbar-color:#6688ad70 #f2f7ff80}.inner-page.covered{visibility:hidden}.page-brand{position:absolute;top:4%;left:3.5%;width:clamp(185px,18cqw,320px)}.page-brand>p{font-size:8px;letter-spacing:.24em;margin:8px 0 0;text-align:right}
 .inner-layout{display:grid;grid-template-columns:190px minmax(350px,560px);gap:26px;margin:20cqh 0 110px 3.3cqw;width:calc(70cqw - 3.3cqw)}.journey-rail header{display:flex;gap:13px;align-items:center;margin-bottom:30px}.journey-rail header svg{width:43px;height:65px;flex:none;fill:#16365f}.journey-rail h1{font-size:18px;letter-spacing:.17em;font-weight:600;white-space:nowrap;margin:0}.journey-rail header p{font-size:11px;letter-spacing:.25em;margin:6px 0 0;color:#849bbb}
 nav{position:relative;margin-left:20px;border-left:1px solid #99afca;padding:0 0 26px}button{font:inherit;cursor:pointer;border:0;color:inherit;background:transparent}button:focus-visible{outline:1px solid #255bea;outline-offset:5px}.journey-rail nav button{display:flex;position:relative;align-items:center;gap:13px;text-align:left;min-height:70px;padding:10px 0 10px 22px;color:#8d9eb8;width:100%;font-size:13px;letter-spacing:.08em}.journey-rail nav b{font-size:20px;line-height:1;font-weight:400;font-variant-numeric:tabular-nums}.journey-rail nav small{display:block;font-size:8px;letter-spacing:.09em;margin-top:5px}.dot{position:absolute;left:-4px;top:calc(50% - 4px);width:7px;height:7px;transform:rotate(45deg);background:#92a6c0}.current{color:#2751a7!important}.current b{color:#3169ee}.current .dot{left:-7px;top:calc(50% - 7px);width:12px;height:12px;background:#3274ff;box-shadow:0 0 0 4px #eaf2ff}.current .dot:after{content:'';position:absolute;inset:4px;background:white}.rail-note{font-size:9px;line-height:1.8;letter-spacing:.18em;margin:30px 0 0 42px;color:#7890ae}.rail-note i{display:block;width:35px;height:1px;background:#7993b8;margin:17px 0}.rail-note>span{font-size:10px;letter-spacing:.1em;line-height:2}
 .journey-rail nav button:focus-visible{outline:none}.journey-rail nav button:focus-visible>span:last-child{text-decoration:underline;text-underline-offset:5px;text-decoration-color:#6794e8}
 .page-body{min-width:0;min-height:0;max-height:calc(79cqh - 110px);overflow:auto;overscroll-behavior:contain;padding:8px 12px 12px;margin-inline:-12px;scrollbar-width:thin}.section-heading{border-left:2px solid #2e5bbc;padding-left:23px;margin-bottom:22px}.section-heading h2{font-size:22px;font-weight:500;letter-spacing:.12em;margin:0;outline:none}.section-heading p{font-size:11px;letter-spacing:.1em;line-height:1.8;margin:8px 0 0;color:#8295b3}.body-content{animation:body-in .25s ease-out both}
 .chapter-ribbon,.option-row{position:relative;display:flex;align-items:center;gap:16px;min-height:65px;padding:10px 23px 10px 18px;box-sizing:border-box;isolation:isolate}.chapter-ribbon{background:linear-gradient(100deg,#cceafa,#93bdf3c9);clip-path:polygon(4px 0,calc(100% - 20px) 0,100% 50%,calc(100% - 20px) 100%,0 100%);border-left:3px solid #3d73ff}.diamond{font-size:32px;font-family:Georgia,serif;line-height:1;flex:none}.chapter-ribbon strong{font-size:19px;font-weight:500;letter-spacing:.1em}.chapter-ribbon small{display:block;font-size:8px;letter-spacing:.13em;margin-top:5px}.ribbon-arrow{margin-left:auto;font-size:28px;color:#3f7aff}
 .story-copy,.confirmation{padding:18px 22px 4px}.story-copy h3,.confirmation h3,.control-summary h3,.save-details h3{font-size:17px;font-weight:500;letter-spacing:.1em;margin:0 0 10px}.story-copy p,.confirmation p{font-size:12px;line-height:2;letter-spacing:.06em;color:#4a6281;margin:10px 0}.journey-tags{display:flex;gap:18px;font-size:9px;letter-spacing:.12em;margin:12px 22px;color:#48668f}.journey-tags span:before{content:'◇';margin-right:6px;color:#3b70c9}
 .option-row{width:100%;text-align:left;background:#f7faff66;border-left:1px solid #b4c7e0;border-bottom:1px solid #b8cbe82b;margin-bottom:5px;transition:background .18s}.option-row:hover{background:#e1effbc9}.option-row.selected{background:linear-gradient(100deg,#c7e9ffed,#8db8f2d6);border-left:3px solid #4476ff;clip-path:polygon(4px 0,calc(100% - 20px) 0,100% 50%,calc(100% - 20px) 100%,0 100%)}.option-row:focus-visible{outline:none;box-shadow:inset 0 0 0 2px #4477d8}.option-title{min-width:110px;font-size:17px;letter-spacing:.09em}.option-title small{display:block;font-size:8px;letter-spacing:.08em;line-height:1.6;margin-top:4px}.option-description{border-left:1px solid #6d96c340;padding-left:16px;font-size:10px;line-height:1.8;letter-spacing:.06em;color:#536f91}.option-row b{margin-left:auto;color:#5083df;font-size:26px;font-weight:400}.option-row:disabled{cursor:default;opacity:.6}.extra-description{padding:15px 20px 4px}.extra-description>span{font-size:10px;letter-spacing:.16em;color:#3872c6}.extra-description p{font-size:12px;line-height:1.95;color:#496687;letter-spacing:.05em;margin:8px 0}.save-details{padding:20px}.save-details p{font-size:12px;line-height:1.9;color:#587392}.save-details dl{display:flex;gap:50px;margin:20px 0 0}.save-details dt{font-size:10px;color:#748cad;letter-spacing:.12em}.save-details dd{margin:6px 0 0;font:27px Georgia,serif;color:#2757a5}.save-details dd small{font:12px var(--font-body);color:#718bac}.empty-save{text-align:center;padding:28px 12px;color:#647f9e}.empty-save>span{font-size:30px}.empty-save h3{font-size:17px;font-weight:400;letter-spacing:.12em}.empty-save p{font-size:11px}.save-warning{padding:12px 16px;border-left:2px solid #658ac1;background:#dbe8f56b}
 .control-summary{padding:22px}.control-summary dl{margin:12px 0;display:grid;grid-template-columns:1fr 1fr;gap:12px 20px}.control-summary dl div{display:flex;justify-content:space-between;align-items:center;gap:10px;border-bottom:1px solid #6e8caf30;padding-bottom:7px}.control-summary dt{font-size:11px}.control-summary dd{margin:0}.control-summary kbd{font:10px var(--font-body);background:#edf5ff;padding:3px 5px;border:1px solid #95b1d080}.control-summary p{font-size:10px;color:#7790af}
 .journey-preview{display:grid;grid-template-columns:55% 1fr;gap:20px;align-items:center;margin:23px 0}.journey-preview figure{margin:0;position:relative;padding:3px;border:1px solid #aec8e6;background:#e7f3ff66}.journey-preview img{display:block;width:100%;aspect-ratio:2.25;object-fit:cover}.journey-preview figcaption{position:absolute;bottom:6px;right:7px;font-size:6px;letter-spacing:.1em;color:white;text-shadow:0 1px 4px #152338}.journey-preview small{font-size:9px;line-height:1.7;letter-spacing:.19em;color:#7490b2;display:block;max-width:140px}.journey-preview i{display:block;width:30px;height:1px;background:#9bb1cb;margin:14px 0}.journey-preview p{font-size:11px;line-height:1.8;letter-spacing:.08em;margin:0;color:#597496}
 .primary{display:flex;align-items:center;gap:20px;width:310px;max-width:100%;min-height:58px;background:linear-gradient(110deg,#2c54ec,#569eff);color:white;text-align:left;padding:9px 24px;clip-path:polygon(0 0,calc(100% - 23px) 0,100% 50%,calc(100% - 23px) 100%,0 100%);font-size:18px;letter-spacing:.13em;transition:filter .16s,translate .16s}.primary>span:first-child{font:38px Georgia,serif;line-height:1}.primary small{display:block;font-size:8px;letter-spacing:.18em;margin-top:4px}.primary b{margin-left:auto;font-size:33px;font-weight:300}.primary:hover,.primary:focus-visible{filter:brightness(1.12);translate:3px 0;outline:none;box-shadow:inset 0 0 0 2px #173ce9}.primary:disabled{background:#b2c0d3;color:#f2f5fa;cursor:default;filter:none;translate:none}
 .page-back{position:fixed;bottom:9cqh;right:4cqw;display:flex;align-items:center;gap:10px;color:#fff;text-shadow:0 1px 6px #163259;font-size:11px;letter-spacing:.1em}.page-back kbd{font:700 10px var(--font-body);background:white;border-radius:2px;padding:5px;color:#20375b;text-shadow:none}.page-back small{display:block;font-size:7px;letter-spacing:.17em;margin-top:3px}.error{background:#fff0eddd;border-left:2px solid #ae514b;color:#903e36;font-size:12px;line-height:1.8;padding:10px}
 .leaving{animation:inner-out .24s ease-in both;pointer-events:none}@keyframes inner-in{from{opacity:0;translate:-14px 0}to{opacity:1;translate:0 0}}@keyframes inner-out{to{opacity:0;translate:-14px 0}}@keyframes body-in{from{opacity:0;translate:8px 0}to{opacity:1;translate:0 0}}
 .inner-layout{grid-template-columns:240px minmax(450px,620px);gap:30px;margin-top:21cqh}.journey-rail h1{font-size:21px}.journey-rail nav button{min-height:85px;font-size:15px}.section-heading h2{font-size:25px}.section-heading p{font-size:13px}.chapter-ribbon,.option-row{min-height:73px}.story-copy p,.confirmation p,.extra-description p{font-size:14px}.option-title{font-size:20px;min-width:128px}.option-description{font-size:12px}.journey-preview{margin-block:28px}.primary{min-height:65px;width:360px}.control-summary dt{font-size:13px}.save-details p{font-size:14px}
 .hero-choice{display:grid;gap:4px}.hero-note{font-size:12px;letter-spacing:.06em;color:#6a83a3;margin:14px 22px 0}
 @media(prefers-reduced-motion:reduce){.inner-page,.leaving,.body-content{animation:none}.primary,.option-row{transition:none}}
</style>
