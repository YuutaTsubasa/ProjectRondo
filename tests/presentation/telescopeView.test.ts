// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest';
import { mount, tick, unmount } from 'svelte';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { createFollowCamera } from '../../src/presentation/babylon/followCamera';
import { createTelescopeView } from '../../src/presentation/region/telescopeView';
import { createDeviceHub, deviceInput } from '../../src/presentation/input/deviceInput';
import TouchControls from '../../src/presentation/input/TouchControls.svelte';
import { OVERLOOK_Y, TELESCOPES, TELESCOPE_ZOOM } from '../../src/domain/city/telescopes';

const releases: (() => void)[] = [];
afterEach(() => { for (const release of releases.splice(0)) release(); });
function build() {
  const engine = new NullEngine(); engine.getDeltaTime = () => 1000 / 60;
  const scene = new Scene(engine); scene.useRightHandedSystem = true;
  const target = new TransformNode('player', scene), canvas = document.createElement('canvas');
  target.position.set(TELESCOPES[0][0], OVERLOOK_Y + 1.2, TELESCOPES[0][1] + 2);
  const owner = deviceInput.registerGameplay(true, true, false, true); owner.setEnabled(true); deviceInput.claim('keyboard');
  const follow = createFollowCamera(scene, target, canvas, () => null, false, 0, { distance: 7.5 }), view = createTelescopeView(0);
  releases.push(() => { view.dispose(); follow.dispose(); owner.dispose(); scene.dispose(); engine.dispose(); });
  const frames = (n = 120) => { for (let i = 0; i < n; i++) scene.render(); };
  const wheel = (deltaY: number) => canvas.dispatchEvent(new WheelEvent('wheel', { deltaY, cancelable: true }));
  return { follow, view, frames, wheel, camera: follow.camera };
}
const heading = (camera: { getDirection(v: Vector3): Vector3 }) => { const d = camera.getDirection(new Vector3(0, 0, -1)); return Math.atan2(d.x, d.z); };

it('looks from the telescope, magnified, and hands the camera back where the player is', () => {
  const r = build(); r.frames(1);
  const following = r.camera.position.clone(), fov = r.camera.fov;
  r.follow.setView(r.view); r.frames();
  const [x, z] = TELESCOPES[0];
  expect(Math.hypot(r.camera.position.x - x, r.camera.position.z - z + .9)).toBeLessThan(1e-6);
  expect(r.camera.fov).toBeCloseTo(.8 / TELESCOPE_ZOOM.start, 3);
  expect(Math.abs(Math.abs(heading(r.camera)) - Math.PI)).toBeLessThan(1e-6);
  r.wheel(-120); r.frames(); expect(r.camera.fov).toBeLessThan(.8 / TELESCOPE_ZOOM.start - .01);
  // A held key turns it: right of south (-Z) is +X.
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'd' })); r.frames(30); window.dispatchEvent(new KeyboardEvent('keyup', { key: 'd' }));
  expect(r.camera.getDirection(new Vector3(0, 0, -1)).x).toBeGreaterThan(.01);
  r.follow.setView(null); r.frames(1);
  expect(r.camera.fov).toBe(fov);
  expect(Vector3.Distance(r.camera.position, following)).toBeLessThan(1e-6);
});
it('lets the pad leave with its back button and keeps the touch stick out of the way', async () => {
  const hub = createDeviceHub(), ui: string[] = [], looking = hub.registerGameplay(true, true, false, true);
  const pad = (buttons: number[] = []) => ({ id: 'Xbox', index: 0, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: buttons.includes(i), value: buttons.includes(i) ? 1 : 0 })) });
  hub.onUi(action => ui.push(action)); looking.setEnabled(true); expect(hub.getState().view).toBe(true);
  hub.poll(pad(), 0); hub.poll(pad([1]), 10); expect(ui).toEqual(['pause']);
  looking.setEnabled(false); const walking = hub.registerGameplay(true, true); walking.setEnabled(true);
  expect(hub.getState().view).toBe(false); hub.poll(pad(), 20); hub.poll(pad([1]), 30); expect(ui).toEqual(['pause']);
  const owner = deviceInput.registerGameplay(true, true, false, true); owner.setEnabled(true);
  const host = document.createElement('div'); document.body.append(host);
  const app = mount(TouchControls, { target: host, props: { camera: true, view: true } }); await tick();
  const left: string[] = [], stop = deviceInput.onUi(action => { left.push(action); });
  expect(host.querySelector('[aria-label="移動搖桿"]')).toBeNull(); expect(host.querySelector('[aria-label="跳躍／二段跳"]')).toBeNull();
  expect(host.querySelector('[aria-label="拉近視角"]')).not.toBeNull();
  (host.querySelector('[aria-label="離開"]') as HTMLButtonElement).click(); expect(left).toEqual(['interact']);
  stop(); await unmount(app); host.remove(); owner.dispose();
});
