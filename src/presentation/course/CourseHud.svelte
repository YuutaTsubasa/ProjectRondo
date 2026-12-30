<script lang="ts">
  import { isDreamStage } from '../../domain/stage/stageIds';
  import { stageTime } from '../../app/stageRecords';
  import { scoreStage } from '../../domain/course/stageScore';
  import type { SpeedView } from '../../domain/speed/speedRun';
  import type { SpeedStage } from '../../domain/speed/speedStage';
  import StageHud from '../hud/StageHud.svelte';
  import PauseScreen from '../menu/PauseScreen.svelte';
  import SpeedHint from '../speed/SpeedHint.svelte';
  import StageResults from './StageResults.svelte';
  import LavaWarning from '../speed/LavaWarning.svelte';

  let { stage, view, status, onPause, onResume, onRestart, onExit, exitLabel = '返回主選單' }: {
    stage: SpeedStage; view: SpeedView; status: 'playing' | 'paused' | 'finished';
    onPause: () => void; onResume: () => void; onRestart: () => void; onExit: () => void; exitLabel?: string;
  } = $props();
  const last = $derived(stage.checkpoints.length - 1), here = $derived(stage.checkpoints[view.checkpoint].label);
  const next = $derived(stage.checkpoints[view.checkpoint + 1] ?? { s: stage.goal, label: '終點' });
  // Facing north (+Z), the right-hand side is -X, so the map mirrors X.
  const onMap = (s: number, d = 0) => { const p = stage.position(s, d, 0); return { x: -p.x, y: p.z }; };
  const route = $derived(Array.from({ length: 33 }, (_, i) => onMap((Math.floor(view.s / 15) + i - 10) * 15)));
  const facing = $derived.by(() => { const { heading } = stage.at(view.s); return { x: -Math.sin(heading), y: Math.cos(heading) }; });
  const abilities = [{ icon: 'slide', key: 'SLIDE', label: '滑鏟 / 空中下踩' }, { icon: 'jump', key: 'SPACE', label: '跳躍 / 空中突進' }, { icon: 'boost', key: 'BOOST', label: '衝刺' }];
  // Only the results screen reads the score; skip it on every playing frame.
  const score = $derived(status !== 'finished' ? undefined : scoreStage({
    elapsed: view.time, times: stage.times, coins: view.coins, coinTarget: stage.coins.length, enemies: view.guards, enemyTarget: stage.guards,
    checkpoints: view.checkpoint, checkpointTarget: last, damage: view.hits, falls: view.falls,
  }));
</script>

<div class="course-hud" class:pause-covered={status !== 'playing'} inert={status !== 'playing'}>
  <StageHud number={stage.number} title={stage.title} objective={stage.objective} detail={`下一站：${next.label}`} elapsed={view.time} mapScale={.2} {abilities}
    stats={[{ label: '金幣', value: `${view.coins} / ${stage.coins.length}`, icon: 'coin' }, { label: '紀錄點', value: `${view.checkpoint} / ${last}`, icon: 'gate' }, { label: '守衛', value: `${view.guards} / ${stage.guards}`, icon: 'guard' }]}
    player={onMap(view.s, view.d)} {facing} target={onMap(next.s)} {route} statusLabel="衝刺能量" statusValue={Math.round(view.energy * 100)} statusMax={100} {onPause} />
  <div class="speed" aria-hidden="true">{Math.round(Math.abs(view.v))}<small>m/s</small></div>
  {#if view.lava !== null && status === 'playing'}<LavaWarning distance={view.lava} lead={stage.surges.reduce((most, p) => Math.max(most, p.lead), 1)} />{/if}
  <!-- A dream is played without move hints: what to do there shows for itself. -->
  {#if status === 'playing' && !isDreamStage(stage.id)}<SpeedHint {stage} s={view.s} />{/if}
</div>
{#if status === 'paused'}
  <PauseScreen chapterNumber={stage.number} {onResume} chapterLabel="TRIAL" chapterTitle={stage.title} subtitle={stage.subtitle} location={here} elapsed={stageTime(view.time)} objective={stage.objective} detail={stage.description} tip={stage.tip}
    actions={[{ label: '重新開始', english: 'RESTART', run: onRestart }, { label: exitLabel, english: exitLabel === '返回主選單' ? 'MAIN MENU' : 'RETURN TO REGION', run: onExit }]} />
{:else if status === 'finished'}
  <StageResults number={stage.number} title={stage.title} subtitle={stage.subtitle} description={stage.description} {score} optionalLabel="金幣／守衛"
    stats={[{ label: '完成時間', english: 'CLEAR TIME', value: stageTime(view.time), icon: 'time' }, { label: '收集金幣', english: 'COINS', value: `${view.coins} / ${stage.coins.length}`, icon: 'coin' }, { label: '擊倒守衛', english: 'GUARDS', value: `${view.guards} / ${stage.guards}`, icon: 'guard' }, { label: '撞到次數', english: 'HITS TAKEN', value: String(view.hits), icon: 'hits' }, { label: '掉落次數', english: 'FALLS', value: String(view.falls), icon: 'retry' }]}
    checks={[{ label: '完成關卡', complete: true }, { label: '收集全部金幣', complete: view.coins === stage.coins.length }, { label: `${stage.times[0]} 秒內完成`, complete: view.time <= stage.times[0] }, { label: '全程沒有掉落', complete: view.falls === 0 }]}
    {onRestart} {onExit} {exitLabel} />
{/if}

<style>
  .pause-covered{visibility:hidden}
  .course-hud{position:fixed;inset:0;pointer-events:none}
  .speed{position:absolute;left:3.4cqw;bottom:5cqh;color:#f4f8ff;font:700 clamp(34px,4.6cqw,84px)/1 Arial,sans-serif;font-variant-numeric:tabular-nums;text-shadow:0 2px 8px #051225b0}
  .speed small{margin-left:.3em;font-size:.3em;letter-spacing:.08em;opacity:.85}
  :global(body[data-input-device=touch]) .speed{left:25cqw}
</style>
