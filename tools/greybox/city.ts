import { Engine } from '@babylonjs/core/Engines/engine';
import { SceneInstrumentation } from '@babylonjs/core/Instrumentation/sceneInstrumentation';
import { CITY_MARKERS } from '../../src/domain/city/cityPlan';
import { CITY_VIEWS, createCityGreybox } from '../../src/presentation/city/cityGreyboxScene';
import { startInputRuntime } from '../../src/presentation/input/runtime';

const canvas = document.querySelector('canvas')!, panel = document.querySelector('aside')!, status = document.querySelector('#status')!;
const engine = new Engine(canvas, true, { preserveDrawingBuffer: true, stencil: true }), stopInput = startInputRuntime();
const MARKER_KIND = { stage: '關卡', story: '劇情', parlor: '台麻館' } as const;

async function start(): Promise<void> {
  const city = await createCityGreybox(engine, canvas), meter = new SceneInstrumentation(city.scene);
  let above = false;
  const keys: Record<string, () => void> = {
    6: () => { above = !above; city.stop(); city.overhead(above); },
    r: city.reset, p: () => city.start('palace'), l: () => city.start('loop'), h: () => { panel.hidden = !panel.hidden; },
  };
  CITY_VIEWS.forEach((view, i) => { keys[i + 1] = () => city.view(view); });
  window.addEventListener('keydown', event => {
    const key = event.key.toLowerCase();
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    if (key !== '6' && key !== 'h' && keys[key]) above = false;
    if (keys[key]) keys[key]();
    else if (['w', 'a', 's', 'd', 'escape'].includes(key)) city.stop();
  });
  const describe = () => {
    const p = city.player.capsulePosition(), near = CITY_MARKERS.map(m => ({ m, d: Math.hypot(m.x - p.x, m.y + 1 - p.y, m.z - p.z) })).sort((a, b) => a.d - b.d)[0];
    const run = city.run.id ? `\n自動跑${city.run.id === 'palace' ? '南門→王宮' : '一圈'}：${city.run.seconds.toFixed(1)} 秒${city.run.active ? '' : '（停止）'}` : '';
    return `x ${p.x.toFixed(0)}　z ${p.z.toFixed(0)}　高 ${(p.y - 1).toFixed(1)} m　${engine.getFps().toFixed(0)} FPS　${meter.drawCallsCounter.current} draw calls${near.d < 15 ? `\n附近：${near.m.name}（${MARKER_KIND[near.m.kind]}）` : ''}${run}`;
  };
  setInterval(() => { status.textContent = describe(); }, 250);
  Object.assign(window, { cityGreybox: city, cityMeter: meter });
  engine.runRenderLoop(() => city.scene.render());
  window.addEventListener('resize', () => engine.resize());
  window.addEventListener('pagehide', () => { stopInput(); city.dispose(); engine.dispose(); });
}
start().catch(error => { console.error(error); status.textContent = '載入失敗，請看主控台。'; });
