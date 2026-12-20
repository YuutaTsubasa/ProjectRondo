<script lang="ts">
 import {inputStatus} from '../input/deviceInput';
 import {inputHint} from '../input/hints';
 import {LESSONS,lessonsOver,voyageLine,type LessonState,type OpeningPhase} from '../../domain/story/opening';
 import {GUIDE_NAME,LESSON_COPY,VOYAGE_LINES} from '../../content/openingStory';
 import './gameHud.css';
 /** The voyage's lines and way past it, then what to do on the quay. The words are drafts, and say so. */
 let {phase,seconds,lessons,onSkip}:{phase:OpeningPhase;seconds:number;lessons:LessonState;onSkip:()=>void}=$props();
 const line=$derived(voyageLine(seconds));
 const lesson=$derived(phase==='lessons'&&!lessonsOver(lessons)?LESSONS[lessons.index]:null);
 const look=$derived($inputStatus.device==='gamepad'?'右搖桿':$inputStatus.device==='touch'?'滑動畫面':'滑鼠');
 let skip=$state<HTMLButtonElement>();
 $effect(()=>{skip?.focus({preventScroll:true});});
</script>
{#if phase==='voyage'}
 <div class="voyage" role="region" aria-label="乘船前往白城" data-input-scope>
  <span class="bar top" aria-hidden="true"></span><span class="bar" aria-hidden="true"></span>
  {#if line>=0}{#key line}<p class="line" aria-live="polite">{VOYAGE_LINES[line]}</p>{/key}{/if}
  <small class="draft">暫定文字</small>
  <button bind:this={skip} class="skip gh-action" class:touch={$inputStatus.device==='touch'} onclick={onSkip}><span>略過{$inputStatus.device==='touch'?'':` ${inputHint('Esc',$inputStatus)}`}</span></button>
 </div>
{:else}
 <div class="gh-root lesson-root">
  <section class="lesson gh-plate" aria-label="開場教學" aria-live="polite">
   {#if lesson}
    {@const copy=LESSON_COPY[lesson.id]}
    <ol class="steps" aria-label={`第 ${lessons.index+1} 項，共 ${LESSONS.length} 項`}>{#each LESSONS as step,i (step.id)}<li class:done={i<lessons.index} class:now={i===lessons.index}></li>{/each}</ol>
    <p><kbd>{inputHint(copy.key,$inputStatus)}</kbd><b>{copy.title}</b><span>{copy.say}</span></p>
    <div class="meter" aria-hidden="true"><i style:width={`${Math.min(1,lessons.done/lesson.goal)*100}%`}></i></div>
   {:else if phase==='report'}<p><b>做得好！</b><span>回去找{GUIDE_NAME}</span><kbd>{inputHint('E',$inputStatus)}</kbd><span>交談</span></p>
   {:else}<p><kbd>{inputHint('W A S D',$inputStatus)}</kbd><span>移動</span><kbd>{look}</kbd><span>轉視角</span></p><p><span>沿著棧橋走，找{GUIDE_NAME}</span><kbd>{inputHint('E',$inputStatus)}</kbd><span>交談</span></p>{/if}
  </section>
 </div>
{/if}
<style>
 .voyage{position:fixed;inset:0;color:white;font-family:var(--font-body)}
 .bar{position:absolute;left:0;right:0;bottom:0;height:11%;background:#071226}.bar.top{bottom:auto;top:0}
 .line{position:absolute;left:6%;right:6%;bottom:14%;margin:0;text-align:center;font-size:max(30px,calc(14px / var(--ui-scale,1)));letter-spacing:.14em;line-height:1.7;text-shadow:0 1px 3px #061630,0 0 16px #061630;animation:line-in 1.1s ease-out both}
 .draft{position:absolute;left:max(28px,3cqw);bottom:3.5%;font-size:max(12px,calc(9px / var(--ui-scale,1)));letter-spacing:.2em;color:#b9cbe6}
 .skip{position:absolute;right:max(28px,3cqw);bottom:2%;min-width:120px;transform-origin:right bottom}
 /* A finger needs about 44 real pixels, however small the canvas is drawn. */
 .skip.touch{scale:max(1,calc(.9 / var(--ui-scale,1)))}
 /* On a phone the canvas is drawn at a fifth to a third, so the panel grows to keep its words readable. */
 .lesson-root{pointer-events:none;--gh-scale:max(1.4,calc(.8 / var(--ui-scale,1)))}
 .lesson{position:absolute;left:50%;bottom:118px;translate:-50% 0;transform-origin:center bottom;box-sizing:border-box;width:max-content;max-width:calc(92cqw / var(--gh-scale,1));padding:14px 26px;display:grid;gap:8px;justify-items:center;font:500 16px var(--font-body)}
 /* Held upright, the foot of the screen is all thumbs: the panel goes under the map instead. */
 @container game-ui (max-aspect-ratio:1/1){.lesson{bottom:auto;top:calc(150px / var(--ui-scale,1));transform-origin:center top}}
 .lesson p{margin:0;display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:10px}
 .lesson b{font-weight:700;letter-spacing:.1em}
 kbd{font:700 14px var(--font-body);padding:3px 9px;border-radius:3px;background:#1b2f56;color:#f4f8ff}
 .steps{list-style:none;display:flex;gap:8px;margin:0;padding:0}
 .steps li{width:9px;height:9px;rotate:45deg;background:#c3d2ea}.steps li.done{background:#3860ff}.steps li.now{background:#63b7ff;outline:1px solid #3860ff;outline-offset:2px}
 .meter{width:220px;height:6px;background:#d5e2f7}.meter i{display:block;height:100%;background:linear-gradient(90deg,#63b7ff,#3860ff);transition:width .12s linear}
 @keyframes line-in{from{opacity:0;translate:0 8px}to{opacity:1;translate:0 0}}
 @media(prefers-reduced-motion:reduce){.line{animation:none}.meter i{transition:none}}
</style>
