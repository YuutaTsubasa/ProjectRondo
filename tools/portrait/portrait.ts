// Renders the HUD avatar and the dialogue standing portrait from the knights' own 3D models, through the same
// scene, materials and painting pass as the title-menu portrait. Dev server only: open /tools/portrait/ and
// call `await portraitTool.render(hero, kind)` for a transparent PNG data URL. See README.md.
import {Engine} from '@babylonjs/core/Engines/engine';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import type {TransformNode} from '@babylonjs/core/Meshes/transformNode';
import {HEROES,type Hero} from '../../src/domain/hero';
import {PLAYER_MODELS} from '../../src/presentation/babylon/playerModel';
import {createMenuPortraitScene} from '../../src/presentation/menu/menuPortraitScene';

export type PortraitKind = 'face' | 'stand';

/** Output size in pixels. The face fills the HUD's diamond; the standing figure is the dialogue 立繪. */
const SIZE: Readonly<Record<PortraitKind, readonly [number, number]>> = {face: [512, 512], stand: [900, 1600]};

/**
 * Where the camera stands, relative to the head joint (face) or the feet (stand). The knights face +z.
 * Small x offsets turn the face a little off-axis, which reads less flat than dead front.
 */
function framing(kind: PortraitKind, head: Vector3, height: number) {
  if (kind === 'face') {
    const target = head.add(new Vector3(0, .07, 0));
    return {target, position: target.add(new Vector3(.24, .02, 1.04))};
  }
  const target = new Vector3(0, height * .5, 0);
  return {target, position: new Vector3(.8, height * .58, 4.9)};
}

const canvas = document.querySelector<HTMLCanvasElement>('#view')!;
const status = document.querySelector<HTMLElement>('#status')!;
const engine = new Engine(canvas, true, {alpha: true, premultipliedAlpha: false, stencil: true, preserveDrawingBuffer: true});
engine.setHardwareScalingLevel(1);

async function render(hero: Hero, kind: PortraitKind): Promise<string> {
  const [width, height] = SIZE[kind];
  canvas.style.width = `${width}px`; canvas.style.height = `${height}px`;
  engine.setSize(width, height);
  const view = createMenuPortraitScene(engine, hero);
  try {
    await view.ready;
    // Reduced motion: a still pose, the idle clip's first frame, and no blink half-way through a capture.
    view.setPresentation('menu', true, true);
    view.render();
    const model = PLAYER_MODELS[hero];
    const head = view.scene.getTransformNodeByName(model.boneMap.head) as TransformNode | null;
    if (!head) throw new Error(`No head joint ${model.boneMap.head}`);
    head.computeWorldMatrix(true);
    const {position, target} = framing(kind, head.getAbsolutePosition().clone(), model.height);
    view.aim(position, target);
    await view.prime();
    view.render();
    return canvas.toDataURL('image/png');
  } finally {
    view.dispose();
  }
}

declare global { interface Window { portraitTool: {render: typeof render; heroes: readonly Hero[]} } }
window.portraitTool = {render, heroes: HEROES};
status.textContent = '就緒：portraitTool.render(hero, kind)';
