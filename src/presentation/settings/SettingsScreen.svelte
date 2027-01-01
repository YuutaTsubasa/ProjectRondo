<script lang="ts">
 import GamepadDiagnostics from '../input/GamepadDiagnostics.svelte';
 import InputHint from '../input/InputHint.svelte';
 import {onMount} from 'svelte';
 import {audioPreferences} from '../audio/audioPreferences';
 import {displayPreferences} from './displayPreferences';
 import type {SkyChoice} from '../../domain/sky/dayCycle';
 import {createExitMotion} from '../motion/exitMotion.svelte';
 import HudWaves from '../hud/HudWaves.svelte';
 import SettingsIcon from './SettingsIcon.svelte';
 let {onClose,chapterTitle,subtitle='',chapterNumber='01'}:{onClose:()=>void;chapterTitle?:string;subtitle?:string;chapterNumber?:string}=$props();
 const exit=createExitMotion(320);
 const categories=[{id:'display',label:'顯示',en:'DISPLAY'},{id:'audio',label:'音效',en:'AUDIO'},{id:'gameplay',label:'遊戲',en:'GAMEPLAY'},{id:'language',label:'語言',en:'LANGUAGE'},{id:'controls',label:'操作',en:'CONTROLS'},{id:'interface',label:'介面',en:'INTERFACE'},{id:'accessibility',label:'輔助功能',en:'ACCESSIBILITY'},{id:'other',label:'其他',en:'OTHER'}];
 const channels=[{key:'master',label:'整體音量',en:'MASTER',description:'控制所有聲音的整體音量。調低後，背景音樂、音效與環境音會一起降低。'},{key:'music',label:'背景音樂',en:'MUSIC',description:'調整主選單與遊戲中的背景音樂，不影響環境音和操作音效。'},{key:'sfx',label:'音效',en:'SOUND EFFECTS',description:'調整攻擊、腳步與遊戲事件的音效音量。'},{key:'ambience',label:'環境音',en:'AMBIENCE',description:'調整風聲、水聲等場景環境音，保留旅途中的空間感。'}] as const;
 const help={mode:{title:'顯示模式',text:'全螢幕會隱藏瀏覽器邊框，讓畫面填滿螢幕。按 Esc 也能離開全螢幕。'},scale:{title:'渲染比例',text:'調整 3D 場景的內部解析度。降低比例可減少繪圖負擔；介面文字仍保持清晰。'},brightness:{title:'亮度',text:'調整 3D 場景曝光。100 為場景原始亮度，較低適合明亮環境，較高可看清暗處。'},contrast:{title:'對比',text:'調整 3D 場景明暗差異。100 保留原始美術設定。'},bloom:{title:'泛光效果',text:'在天空、反光與發光物體的高亮處加入柔和光暈。關閉可減少後製負擔。'},shadows:{title:'場景陰影',text:'顯示角色與建築的動態投影。關閉可減少部分繪圖負擔。'},occlusion:{title:'環境光遮蔽',text:'讓牆腳、階梯與物體相接處自然變暗，畫面更有立體感。關閉可減少後製負擔。'},sky:{title:'天色',text:'隨時間流動時，遊戲裡一小時等於一分鐘，晚上八點到十一點港外會放煙火。也可以讓時間停在日出、白天、黃昏或夜晚。'},samples:{title:'抗鋸齒',text:'以多重取樣平滑模型與建築邊緣。4× 的邊緣最細緻，較低設定可減少顯示負擔。'},muted:{title:'靜音',text:'暫時關閉所有聲音，保留各項音量設定。'}};
 type Help={title:string;text:string};
 let category=$state('display'),info=$state<Help>(help.mode),fullscreen=$state(false),fullscreenAvailable=$state(false),busy=$state(false),message=$state('');
 let root:HTMLDivElement;
 const active=$derived(categories.find(c=>c.id===category)!);
 const ready=$derived(category==='display'||category==='audio');
 function selectCategory(id:string){category=id;message='';info=id==='display'?help.mode:id==='audio'?{title:channels[0].label,text:channels[0].description}:id==='controls'?{title:'三種操作方式',text:'依最後使用的裝置切換提示。手把確認為下方鍵、返回為右方鍵；LB / RB 可依序選取所有選項。切換畫面後請先放開按鈕與搖桿。'}:{title:categories.find(c=>c.id===id)!.label,text:'這個分類正在準備中，後續會在這裡提供更多調整選項。'};}
 function reset(){if(!ready||exit.leaving)return;if(category==='display')displayPreferences.reset();else audioPreferences.reset();message='已恢復此分類的預設值。';}
 async function setFullscreen(next:boolean){
  if(busy||next===fullscreen)return;busy=true;message='';
  try{if(next)await document.documentElement.requestFullscreen();else await document.exitFullscreen();}
  catch{message='無法切換全螢幕，請確認瀏覽器是否允許。';}
  finally{fullscreen=!!document.fullscreenElement;busy=false;}
 }
 onMount(()=>{const sync=()=>{fullscreen=!!document.fullscreenElement;fullscreenAvailable=!!document.fullscreenEnabled;};sync();document.addEventListener('fullscreenchange',sync);root.querySelector<HTMLElement>('[data-initial]')?.focus();return()=>document.removeEventListener('fullscreenchange',sync);});
 function keys(event:KeyboardEvent){
  if(event.defaultPrevented||event.ctrlKey||event.altKey||event.metaKey)return;
  if(event.key==='Escape'){event.preventDefault();event.stopPropagation();if(!event.repeat)exit.run(onClose);return;}
  if(exit.leaving)return;
  if(event.key.toLowerCase()==='f'&&!event.repeat){event.preventDefault();reset();}
  if(event.key==='Tab'){
   const items=[...root.querySelectorAll<HTMLElement>('button:not([disabled]),input,select')];const index=items.indexOf(document.activeElement as HTMLElement);
   event.preventDefault();items[(index+(event.shiftKey?items.length-1:1)+items.length)%items.length]?.focus();
  }
 }
 function navKeys(event:KeyboardEvent,index:number){if(!['ArrowDown','ArrowUp','Home','End'].includes(event.key))return;event.preventDefault();event.stopPropagation();const buttons=root.querySelectorAll<HTMLButtonElement>('.category');const next=event.key==='Home'?0:event.key==='End'?buttons.length-1:(index+(event.key==='ArrowDown'?1:buttons.length-1))%buttons.length;buttons[next]?.focus();}
</script>
<svelte:window onkeydown={keys}/>
<div class="settings-screen" class:leaving={exit.leaving} role="dialog" aria-modal="true" aria-label="遊戲設定" tabindex="-1" onkeydown={event=>{keys(event);event.stopPropagation();}} inert={exit.leaving} bind:this={root}>
 <div class="veil" aria-hidden="true"></div><div class="edge-frame" aria-hidden="true"></div>
 <div class="brand"><img src="/title/project-rondo-logo-v2.png" alt="PROJECT RONDO"/><small>BEYOND THE FAMILIAR SKY.</small></div>
 {#if chapterTitle}<div class="chapter"><p>CHAPTER <b>{chapterNumber}</b> ／</p><h2>{chapterTitle}</h2><small>{subtitle}</small></div>{:else}<div class="chapter menu-context"><p>PROJECT RONDO</p><h2>YOUR JOURNEY, YOUR WAY.</h2></div>{/if}
 <div class="layout">
  <aside class="rail">
   <header class="page-title"><span aria-hidden="true">✦</span><div><h1>SETTINGS</h1><p>設定 <i></i></p></div></header>
   <nav aria-label="設定分類">{#each categories as item,index}<button class="category" class:selected={category===item.id} aria-current={category===item.id?'page':undefined} data-initial={index===0?'':undefined} onclick={()=>selectCategory(item.id)} onkeydown={event=>navKeys(event,index)}><span class="icon"><SettingsIcon kind={item.id}/></span><span>{item.label}<small>{item.en}</small></span>{#if item.id!=='display'&&item.id!=='audio'&&item.id!=='controls'}<em>準備中</em>{:else}<b aria-hidden="true">›</b>{/if}</button>{/each}</nav>
   <button class="back" data-ui-sound="back" onclick={()=>exit.run(onClose)}><span>←</span><span>返回<small>BACK</small></span></button>
  </aside>
  <section class="settings-panel" aria-label={active.label+'設定'}>
   <header class="panel-heading"><SettingsIcon kind={category}/><h2>{active.label}設定 <small>{active.en}</small></h2></header>
   <p class="intro">{category==='display'?'依照你的螢幕與效能，調整旅途的畫面。':category==='audio'?'讓旋律、風聲與每一步，保持剛好的距離。':category==='controls'?'鍵鼠、標準配置控制器與觸控，共用相同的遊戲操作。':'更多設定，將隨旅途一起展開。'}</p>
   <div class="rows" data-input-scroll>
   {#if category==='display'}
    <div class="row" role="group" aria-label="顯示模式設定" class:highlight={info.title===help.mode.title} onpointerenter={()=>info=help.mode}>
     <span>顯示模式</span><div class="segments" role="group" aria-label="顯示模式"><button aria-pressed={!fullscreen} disabled={busy} onfocus={()=>info=help.mode} onclick={()=>setFullscreen(false)}>視窗</button><button aria-pressed={fullscreen} disabled={!fullscreenAvailable||busy} onfocus={()=>info=help.mode} onclick={()=>setFullscreen(true)}>全螢幕</button></div>
    </div>
    <label class="row" onpointerenter={()=>info=help.scale}><span>渲染比例</span><select aria-label="渲染比例" value={String($displayPreferences.renderScale)} onfocus={()=>info=help.scale} onchange={e=>displayPreferences.set('renderScale',Number(e.currentTarget.value))}><option value="1">100% · 原生</option><option value="0.75">75% · 平衡</option><option value="0.5">50% · 效能</option></select></label>
    {#each ['brightness','contrast'] as key}{@const setting=key as 'brightness'|'contrast'}
     <label class="row" onpointerenter={()=>info=help[setting]}><span>{help[setting].title}</span><div class="slider"><span class="small-icon" aria-hidden="true">{setting==='brightness'?'☼':'◐'}</span><input aria-label={help[setting].title} type="range" min="50" max="150" step="1" value={$displayPreferences[setting]} style={`--fill:${$displayPreferences[setting]-50}%`} onfocus={()=>info=help[setting]} oninput={e=>displayPreferences.set(setting,Number(e.currentTarget.value))}/><output>{$displayPreferences[setting]}</output></div></label>
    {/each}
    <label class="row" onpointerenter={()=>info=help.sky}><span>天色</span><select aria-label="天色" value={$displayPreferences.sky} onfocus={()=>info=help.sky} onchange={event=>displayPreferences.set('sky',event.currentTarget.value as SkyChoice)}><option value="flow">隨時間流動</option><option value="dawn">停在日出</option><option value="day">停在白天</option><option value="dusk">停在黃昏</option><option value="night">停在夜晚（放煙火）</option></select></label>
    {#each ['bloom','shadows','occlusion'] as key}{@const setting=key as 'bloom'|'shadows'|'occlusion'}<div class="row" role="group" aria-label={help[setting].title+'設定'} onpointerenter={()=>info=help[setting]}><span>{help[setting].title}</span><div class="segments" role="group" aria-label={help[setting].title}>{#each [false,true] as value}<button aria-pressed={$displayPreferences[setting]===value} onfocus={()=>info=help[setting]} onclick={()=>displayPreferences.set(setting,value)}>{value?'開啟':'關閉'}</button>{/each}</div></div>{/each}
    <label class="row" onpointerenter={()=>info=help.samples}><span>抗鋸齒</span><select aria-label="抗鋸齒" value={String($displayPreferences.samples)} onfocus={()=>info=help.samples} onchange={e=>displayPreferences.set('samples',Number(e.currentTarget.value) as 1|2|4)}><option value="1">關閉</option><option value="2">MSAA 2×</option><option value="4">MSAA 4×</option></select></label>
    <p class="panel-note">畫質設定會在回到遊戲後的下一個畫面生效。{#if !fullscreenAvailable}<br/>目前環境未提供全螢幕切換。{/if}</p>
   {:else if category==='audio'}
    {#each channels as channel}<label class="row audio-row" onpointerenter={()=>info={title:channel.label,text:channel.description}}><span>{channel.label}<small>{channel.en}</small></span><div class="slider"><input type="range" min="0" max="100" step="1" aria-label={channel.label} value={Math.round($audioPreferences[channel.key]*100)} style={`--fill:${$audioPreferences[channel.key]*100}%`} onfocus={()=>info={title:channel.label,text:channel.description}} oninput={e=>audioPreferences.setLevel(channel.key,Number(e.currentTarget.value)/100)}/><output>{Math.round($audioPreferences[channel.key]*100)}</output></div></label>{/each}
    <div class="row" role="group" aria-label="靜音設定" onpointerenter={()=>info=help.muted}><span>靜音</span><div class="segments" role="group" aria-label="靜音">{#each [false,true] as value}<button aria-pressed={$audioPreferences.muted===value} onfocus={()=>info=help.muted} onclick={()=>audioPreferences.setMuted(value)}>{value?'開啟':'關閉'}</button>{/each}</div></div>
    <p class="panel-note">音量會即時套用。各音軌會依照遊戲內容播放。</p>
   {:else if category==='controls'}
    <div class="control-guide"><table><thead><tr><th>操作</th><th>鍵盤／滑鼠</th><th>控制器</th><th>觸控</th></tr></thead><tbody>
    {#each [['移動','WASD','左搖桿','左側搖桿'],['視角','滑鼠（點畫面捕捉）','右搖桿','右側滑動'],['視角遠近','滑鼠滾輪','LT 拉遠 / RT 拉近','＋ 拉近／− 拉遠'],['跳躍／二段跳','Space','A / ×','跳躍鍵'],['揮劍／空中 Homing','J / 滑鼠左鍵','X / □','揮劍鍵'],['互動','E','X / □（靠近對象）','互動鍵'],['對話推進','Enter / 點擊對話框','X / □','點擊對話框'],['步行','Shift','LB / L1 或輕推','按住步行'],['大地圖衝刺','按住 F 或 L','按住 B / ○ 或 RB / R1','按住衝刺'],['地圖','M','Y / △','地圖圖示'],['暫停','Esc','Menu / Options','暫停鍵'],['選取／確認','方向鍵 / Tab / Enter','十字鍵 / LB RB / A','點選'],['返回','Esc','B / ○','返回按鈕'],['地圖移動／縮放','拖曳／滾輪','右搖桿／LT RT','拖曳／＋ −'],['回顧捲動','滾輪','右搖桿','滑動']] as row}<tr>{#each row as cell}<td>{cell}</td>{/each}</tr>{/each}
    </tbody></table></div><p class="panel-note">A / B / X / Y 對應 Xbox；× / ○ / □ / △ 對應 PlayStation。2D 關卡使用固定視角。此版提供預設配置，暫不提供自訂改鍵。</p>
   <GamepadDiagnostics/>
   {:else}<div class="coming"><SettingsIcon kind={category}/><h3>準備中</h3><p>此分類的設定尚未開放。</p><button onclick={()=>selectCategory('display')}>返回顯示設定</button></div>{/if}
   </div>
   <p class="save-note" role="status">{message||'設定自動儲存於此裝置。'}</p>
  </section>
  <aside class="details" aria-label="設定說明">
   <div class="help-card"><span class="corner" aria-hidden="true">✧</span><h3>{info.title}</h3><p>{info.text}</p>
    {#if category==='display'}<div class="display-preview"><img src="/title/white-palace-city-v1.png" alt="白色王城畫面示意" style={`filter:brightness(${$displayPreferences.brightness/100}) contrast(${$displayPreferences.contrast/100})`}/><span>WHITE PALACE · 白色王城</span></div><small class="preview-note">亮度與對比示意 · 實際效果以遊戲畫面為準</small>
    {:else if category==='audio'}<div class="sound-visual" class:muted={$audioPreferences.muted} aria-hidden="true">{#each [20,36,57,80,45,65,92,56,40,76,52,28,46,65,33,17] as height}<i style={`height:${height}%;opacity:${$audioPreferences.muted?.2:.3+$audioPreferences.master*.7}`}></i>{/each}</div><small class="preview-note">聲音設定 · AUDIO MIX</small>{/if}
   </div>
   {#if ready}<div class="status-card"><span>✧</span><div>隨你的步調，繼續旅程。<small>{category==='display'?'DISPLAY PREFERENCES':'AUDIO PREFERENCES'}</small></div></div>{/if}
  </aside>
 </div>
 <div class="waves" aria-hidden="true"><HudWaves edges={false}/></div>
 <footer>{#if ready}<button onclick={reset}><kbd><InputHint label="F"/></kbd> 恢復預設</button><span class="automatic">即時儲存</span>{/if}<button data-ui-sound="back" onclick={()=>exit.run(onClose)}><kbd><InputHint label="Esc"/></kbd> 返回</button></footer>
</div>
<style>
 .rows{min-height:0;flex:1;overflow:auto;overscroll-behavior:contain;padding:0 10px;margin:0 -10px;scrollbar-width:thin}.panel-heading,.intro,.save-note{flex-shrink:0}
 .control-guide{overflow:auto}.control-guide table{border-collapse:collapse;width:100%;font-size:12px;line-height:1.6}.control-guide th,.control-guide td{text-align:left;padding:11px 7px;border-bottom:1px solid #8fb4e12b;min-width:72px}.control-guide th{color:#b4d6ff;font-weight:700}.control-guide td:first-child{color:white;font-weight:700}
 .settings-screen{position:fixed;inset:0;z-index:40;isolation:isolate;color:var(--avg-text);font-family:var(--font-body);overflow:clip;animation:settings-in .32s ease-out both;pointer-events:auto}
 .settings-screen,nav{scrollbar-width:thin;scrollbar-color:#7899c560 #12233c80}
 .veil{position:fixed;inset:0;z-index:-3;background:linear-gradient(90deg,#071224f5,#101e36a8 34%,#12254174 69%,#0c1c37c9);backdrop-filter:blur(5px)}
 .edge-frame{position:fixed;inset:0 1.7%;border-inline:1px solid #a8ccff30;pointer-events:none;z-index:-1}.edge-frame:before,.edge-frame:after{content:'✦';position:absolute;top:19%;left:-5px;color:#d6eaff;font-size:10px}.edge-frame:after{left:auto;right:-5px;top:67%}
 .brand{position:absolute;left:2.8%;top:3%;width:156px}.brand img{width:100%;filter:brightness(0) invert(1)}.brand small{font-size:8px;letter-spacing:.2em;white-space:nowrap;display:block;margin-top:6px}
 .chapter{position:absolute;right:4%;top:2.5%;text-align:right}.chapter p{font-size:11px;letter-spacing:.3em;margin:0}.chapter b{font:36px Georgia,serif;color:white;letter-spacing:.08em}.chapter h2{font-size:18px;font-weight:400;letter-spacing:.16em;margin:5px 0}.chapter small{font-size:11px;opacity:.7}.menu-context{top:4%}.menu-context h2{font-size:10px;letter-spacing:.22em;opacity:.65;margin-top:10px}
 .layout{display:grid;grid-template-columns:minmax(210px,21%) minmax(380px,1fr) minmax(235px,29%);gap:2.5cqw;height:100%;min-height:0;box-sizing:border-box;padding:14cqh 3.3cqw 115px}
 .rail{padding-top:2cqh}.page-title{display:flex;align-items:center;gap:20px;margin-bottom:30px}.page-title>span{font:65px Georgia,serif;color:#e1eeff;text-shadow:0 0 15px #4a84ff}.page-title h1{font:400 clamp(23px,2cqw,38px) Georgia,serif;letter-spacing:.2em;margin:0}.page-title p{font-size:12px;letter-spacing:.25em;margin:7px 0 0;display:flex;align-items:center;gap:12px}.page-title i{width:90px;height:1px;background:linear-gradient(90deg,#c5dcff80,transparent)}
 nav{display:grid;gap:8px}button,select{font:inherit;color:inherit;cursor:pointer}button{border:0;background:transparent}button:focus-visible,select:focus-visible,input:focus-visible{outline:1px solid #e5f3ff;outline-offset:4px}
 .category{position:relative;display:flex;align-items:center;gap:18px;min-height:53px;width:100%;padding:5px 15px 5px 9px;text-align:left;color:#bbcce4;isolation:isolate;font-size:16px;letter-spacing:.12em}.category:before{content:'';position:absolute;inset:0;clip-path:polygon(14px 0,calc(100% - 24px) 0,100% 50%,calc(100% - 24px) 100%,14px 100%,0 50%);z-index:-1;opacity:0;background:linear-gradient(90deg,#447af16b,#12223c88);border-block:1px solid #83b6ff;transition:opacity .2s}.category:hover:before,.category.selected:before{opacity:1}.category.selected{color:#fff;text-shadow:0 0 9px #76a9ff}.category .icon{width:34px;height:34px;padding:3px;flex:none}.category.selected .icon{background:#3972e180;outline:1px solid #a4d0ff;box-shadow:0 0 15px #427eff88;transform:rotate(45deg)}.category.selected .icon :global(svg){transform:rotate(-45deg)}:global(.category .icon svg){width:100%;height:100%}
 .category:focus-visible{outline:none}.category:focus-visible>span:nth-child(2){text-decoration:underline;text-underline-offset:5px}
 .category small,.back small{display:block;font-size:8px;letter-spacing:.22em;margin-top:4px;color:#a6bddc}.category b{margin-left:auto;font-size:28px;font-weight:400;opacity:0}.category.selected b{opacity:1}.category em{font-size:8px;font-style:normal;letter-spacing:0;opacity:.5;margin-left:auto;white-space:nowrap}.back{display:flex;align-items:center;gap:17px;margin:25px 0 0 30px;padding:10px 20px;border-left:1px solid #aecdfc66;text-align:left;font-size:13px;letter-spacing:.14em}.back>span:first-child{font-size:30px}
 .settings-panel{position:relative;align-self:stretch;display:flex;flex-direction:column;min-width:0;box-sizing:border-box;background:linear-gradient(130deg,#10213ae8,#142a49bd);border:1px solid #9bbffc68;box-shadow:inset 0 0 30px #5485bf0b;min-height:0;padding:0 24px 18px;clip-path:polygon(10px 0,100% 0,100% calc(100% - 10px),calc(100% - 10px) 100%,0 100%,0 10px)}
 .panel-heading{display:flex;align-items:center;gap:18px;border-bottom:1px solid #a7c9ff59;padding:17px 0}.panel-heading :global(svg){width:28px;height:28px;flex:none}.panel-heading h2{font-size:20px;font-weight:400;letter-spacing:.1em;margin:0}.panel-heading small{font-size:9px;letter-spacing:.2em;margin-left:15px;color:#a9c2e4}.intro{font-size:11px;line-height:1.7;color:#a9bfde;margin:15px 0 18px}.row{position:relative;display:grid;grid-template-columns:1fr minmax(150px,53%);align-items:center;gap:18px;min-height:48px;border-bottom:1px solid #a4c6ff23;font-size:14px;letter-spacing:.06em}.row:focus-within,.row:hover,.row.highlight{background:linear-gradient(90deg,#3273e72b,transparent)}.row:focus-within:before{content:'';position:absolute;left:-9px;top:7px;bottom:7px;width:2px;background:#c9e7ff;box-shadow:0 0 8px #438bff}.row small{display:block;font-size:8px;color:#8ea9ce;letter-spacing:.14em;margin-top:5px}.audio-row{min-height:67px}
 .segments{display:flex;gap:5px}.segments button,select{background:#0b182e7a;border:1px solid #85aef94d;border-radius:2px;min-height:29px;text-align:center;font-size:13px;letter-spacing:.08em}.segments button{flex:1;padding:4px 8px;color:#acc3e2}.segments button[aria-pressed=true]{background:#a8c9fa;color:#152a4e;border-color:#d4e8ff;box-shadow:0 0 8px #568ef23b}.segments button:disabled{opacity:.35;cursor:default}select{width:100%;padding:3px 9px;color:#e0edff}option{background:#15243b}.slider{display:flex;align-items:center;gap:12px;min-width:0}.slider input{appearance:none;min-width:0;width:100%;height:4px;margin:0;background:linear-gradient(90deg,#85adff var(--fill),#3e5476 var(--fill));border-radius:4px;cursor:pointer}.slider input::-webkit-slider-thumb{appearance:none;width:12px;height:12px;border-radius:50%;background:#fff;box-shadow:0 0 9px #5c9aff8c}.slider input::-moz-range-thumb{width:12px;height:12px;border:0;border-radius:50%;background:#fff}.slider output{width:29px;text-align:right;flex:none;font-size:12px;font-variant-numeric:tabular-nums}.small-icon{font-size:21px;color:#d8e9ff}
 .panel-note{font-size:10px;line-height:1.9;color:#a1b6d3;margin-top:22px}.save-note{font-size:10px;color:#b8d4f6;border-top:1px solid #b7d4ff25;padding-top:14px;margin:20px 0 0;min-height:17px}
 .details{display:flex;flex-direction:column;padding-top:15cqh;gap:30px}.help-card{position:relative;background:linear-gradient(130deg,#0c1d36ee,#122a48cc);border:1px solid #8eb9fe74;padding:21px}.corner{position:absolute;right:-7px;top:-9px;color:#b5d9ff;text-shadow:0 0 8px #4d84ff}.help-card h3{font-size:19px;letter-spacing:.1em;font-weight:400;margin:0 0 12px;padding-bottom:12px;border-bottom:1px solid #b6d2ff44}.help-card p{font-size:12px;line-height:1.9;letter-spacing:.05em;min-height:68px;margin:0 0 22px}.display-preview{position:relative;padding:4px;border:1px solid #90bcff7a;background:#477fd526;box-shadow:0 0 14px #528cfc24}.display-preview img{width:100%;aspect-ratio:16/9;object-fit:cover;display:block}.display-preview span{display:block;font-size:8px;letter-spacing:.17em;text-align:center;padding:10px 0 6px}.preview-note{display:block;color:#9db7d9;font-size:9px;text-align:center;margin-top:13px;line-height:1.7}.sound-visual{height:100px;display:flex;gap:5px;align-items:center;justify-content:center;border-block:1px solid #b2cfff30;background:radial-gradient(ellipse,#3863a530,transparent)}.sound-visual i{width:6px;background:linear-gradient(#deecff,#508dfa);box-shadow:0 0 8px #559aff50}.sound-visual.muted i{height:3px!important}.status-card{display:flex;gap:15px;align-items:center;margin-top:auto;padding:18px;background:#0d1e36aa;border-block:1px solid #86b5ff44;font-size:11px;letter-spacing:.07em}.status-card>span{font-size:25px;color:#a9cfff}.status-card small{display:block;font-size:8px;letter-spacing:.17em;color:#8da9ce;margin-top:5px}
 .coming{padding:50px 10px;text-align:center;color:#b7c9e3}.coming :global(svg){width:48px;height:48px;opacity:.5}.coming h3{font-size:19px;letter-spacing:.2em;font-weight:400}.coming p,.coming button{font-size:12px}.coming button{border-bottom:1px solid #91b7eb;padding:8px;margin-top:20px}
 .waves{position:fixed;inset:0;z-index:-1;pointer-events:none}footer{position:absolute;bottom:4cqh;right:4%;display:flex;align-items:center;gap:30px;letter-spacing:.1em;font-size:12px}footer button{font-size:12px;letter-spacing:.1em;padding:6px}kbd{background:#e9f4ff;color:#19315a;border-radius:2px;font:700 10px var(--font-body);padding:2px 4px;margin-right:8px}.automatic{font-size:10px;opacity:.55}
 .leaving{animation:settings-out .32s ease-in both}.leaving .rail{transform:translateX(-16px);transition:transform .32s}.leaving .details{transform:translateX(16px);transition:transform .32s}@keyframes settings-in{from{opacity:0;translate:0 8px}to{opacity:1;translate:0 0}}@keyframes settings-out{to{opacity:0}}
 .layout{grid-template-columns:20% 1fr 29%}.row{min-height:56px;font-size:16px}.audio-row{min-height:78px}.category{min-height:53px}.settings-panel{min-height:0}.help-card p{font-size:14px}.category small{font-size:9px}
 @media(prefers-reduced-motion:reduce){.settings-screen,.leaving{animation:none}.leaving .rail,.leaving .details,.category:before{transition:none}}
</style>
