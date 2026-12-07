import { Engine } from '@babylonjs/core/Engines/engine';
import { pilot } from '../../src/domain/speed/speedPilot';
import { HINTS, SHARDS, type Move } from '../../src/domain/speed/speedRoute';
import { createSpeedInput } from '../../src/presentation/speed/speedInput';
import { createSpeedScene } from '../../src/presentation/speed/speedScene';

const find = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const canvas = find<HTMLCanvasElement>('canvas'), hint = find('#hint'), result = find('#result'), speed = find('#speed'), gauge = find('#gauge i'), stats = find('#stats');
const HINT_TEXT: Record<Move, string> = {
  run: '按住 W 往前跑', boost: '按住 F 衝刺，藍色碎片會補能量', dodge: '用 A、D 左右閃開紅柱', jump: '紅色矮牆：空白鍵跳過去', slide: '藍色橫梁：按住 Shift 滑鏟',
  smash: '守衛：衝刺或滑鏟撞開', homing: '跳起來，看到準星就再按空白鍵，一顆接一顆', rail: '滑軌：A、D 換軌，空白鍵跳',
};
const HINT_SECONDS = 4;
const engine = new Engine(canvas, true, { preserveDrawingBuffer: true, stencil: true }), input = createSpeedInput();

async function start(): Promise<void> {
  const stage = await createSpeedScene(engine);
  let auto = false, menuHeld = false, shown = -1, hintTime = 0;
  const restart = () => { stage.restart(); shown = -1; result.hidden = true; };
  window.addEventListener('keydown', event => {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.code === 'KeyR') restart();
    else if (event.code === 'KeyP') { auto = !auto; if (stage.run.finished) restart(); }
    else if (event.code === 'KeyH') find('aside').toggleAttribute('hidden');
    else auto = false;
  });
  const frame = (dt: number) => {
    const { run } = stage, menu = !!navigator.getGamepads?.().some(pad => pad?.buttons[9]?.pressed);
    if (menu && !menuHeld) restart();
    menuHeld = menu;
    const events = stage.step(auto ? pilot(run) : input.read(), dt);
    const next = HINTS.findLastIndex(h => run.s >= h.s);
    if (next > shown) { shown = next; hintTime = HINT_SECONDS; hint.textContent = HINT_TEXT[HINTS[next].move]; }
    hintTime -= dt; hint.hidden = hintTime <= 0;
    speed.textContent = `${Math.abs(run.v).toFixed(0)} m/s`; gauge.style.transform = `scaleX(${run.energy})`;
    stats.textContent = `${run.time.toFixed(1)} 秒　碎片 ${run.takenShards.size}/${SHARDS.length}　撞到 ${run.hits}　掉落 ${run.falls}　${engine.getFps().toFixed(0)} FPS`;
    if (events.includes('finish')) { result.hidden = false; result.textContent = `抵達終點　${run.time.toFixed(2)} 秒\n碎片 ${run.takenShards.size}/${SHARDS.length}　撞到 ${run.hits}　掉落 ${run.falls}\nR 或 Menu 再跑一次`; }
    stage.scene.render();
  };
  Object.assign(window, { speedStage: stage, speedFrame: frame, speedAuto: (on: boolean) => { auto = on; } });
  // A hidden tab comes back with one long frame; capping it keeps the knight where he was.
  engine.runRenderLoop(() => frame(Math.min(.05, engine.getDeltaTime() / 1000)));
  window.addEventListener('resize', () => engine.resize());
  window.addEventListener('pagehide', () => { input.dispose(); stage.dispose(); engine.dispose(); });
  canvas.focus();
}
start().catch(error => { console.error(error); hint.textContent = '載入失敗，請看主控台。'; });
