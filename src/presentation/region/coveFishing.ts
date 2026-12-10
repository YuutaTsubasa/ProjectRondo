import type { Scene } from '@babylonjs/core/scene';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { LinesMesh } from '@babylonjs/core/Meshes/linesMesh';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder';
import { CreateLines } from '@babylonjs/core/Meshes/Builders/linesBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { PhysicsAggregate } from '@babylonjs/core/Physics/v2/physicsAggregate';
import { PhysicsShapeType } from '@babylonjs/core/Physics/v2/IPhysicsEnginePlugin';
import type { CameraView } from '../babylon/followCamera';
import { deviceInput } from '../input/deviceInput';
import { SEA_Y } from '../../domain/city/cityPlan';
import { meadowHeight } from '../../domain/region/meadow';
import { FISHING_FACING, FISHING_SPOT, JETTY, JETTY_DECK_Y } from '../../domain/fishing/jetty';
import { CAST, FISHING_STEP, createFishing, stepFishing, type FishCatch, type FishingEvent, type FishingPhase, type FishingState } from '../../domain/fishing/fishing';

/** What the overlay shows. */
export interface FishingView {
  readonly phase: FishingPhase;
  readonly power: number;
  readonly tension: number;
  /** 0 at the rod, 1 where the float landed. */
  readonly distance: number;
  readonly running: boolean;
  /** The fish on the line once landed, or last landed. */
  readonly fish: FishCatch | null;
  /** Bumps each time a fish is landed, so the overlay can tell one catch from the next. */
  readonly catches: number;
}
export type FishingCue = 'cast' | 'splash' | 'nibble' | 'bite' | 'hook' | 'caught' | 'lost';

const KEYS = [' ', 'j', 'k', 'enter'] as const;
const flat = (scene: Scene, name: string, hex: string, glow = 0) => {
  const m = new StandardMaterial(name, scene); m.diffuseColor = Color3.FromHexString(hex); m.specularColor = Color3.Black(); m.emissiveColor = m.diffuseColor.scale(glow); return m;
};
/** A fish to hold up: a stretched sphere and a tail, coloured per kind. */
const FISH_COLOURS: Record<string, string> = {
  sardine: '#9fb7c8', scad: '#a7b99a', mackerel: '#4f7fa8', bream: '#4b4f56', seabass: '#b8c2c7', redsnapper: '#e9858f', mahimahi: '#d8c13a', marlin: '#3d5f9e',
};

/**
 * The cove's jetty, and fishing from its far end: the knight casts a line out to sea, waits for the float to go
 * under, strikes and reels in. `start` takes over the camera and the button until `stop`.
 */
export function createCoveFishing(scene: Scene, onCue: (cue: FishingCue) => void) {
  const casters: AbstractMesh[] = [], receivers: AbstractMesh[] = [];
  // The jetty: planks on two rows of posts, from the bench at the shore out over the water.
  const wood = flat(scene, 'jetty-wood', '#7c5c3e', .04), dark = flat(scene, 'jetty-post', '#4f3825', .03);
  const length = JETTY.fromX - JETTY.toX, middle = (JETTY.fromX + JETTY.toX) / 2;
  const deck = CreateBox('jetty-deck', { width: length, height: .22, depth: JETTY.halfWidth * 2 }, scene);
  deck.position.set(middle, JETTY_DECK_Y - .11, JETTY.z); deck.material = wood; deck.isPickable = false;
  casters.push(deck); receivers.push(deck);
  new PhysicsAggregate(deck, PhysicsShapeType.BOX, { mass: 0, friction: .8 }, scene);
  // Plank seams, a shade darker, across the deck.
  for (let x = JETTY.toX + .4; x < JETTY.fromX; x += .55) {
    const seam = CreateBox('jetty-seam', { width: .03, height: .01, depth: JETTY.halfWidth * 2 }, scene);
    seam.position.set(x, JETTY_DECK_Y + .002, JETTY.z); seam.material = dark; seam.isPickable = false; receivers.push(seam);
  }
  for (let x = JETTY.toX + .3; x <= JETTY.fromX; x += 3.4) for (const side of [-1, 1]) {
    const floor = Math.min(meadowHeight(x, JETTY.z + side * JETTY.halfWidth), SEA_Y - 1.5), top = JETTY_DECK_Y + (x < JETTY.toX + 1 ? .9 : 0);
    const post = CreateCylinder('jetty-post', { height: top - floor, diameter: .22, tessellation: 8 }, scene);
    post.position.set(x, (top + floor) / 2, JETTY.z + side * (JETTY.halfWidth - .1)); post.material = dark; post.isPickable = false; casters.push(post);
  }
  // A rail round the end, so the edge reads as an edge.
  const rail = CreateBox('jetty-rail', { width: .1, height: .08, depth: JETTY.halfWidth * 2 }, scene);
  rail.position.set(JETTY.toX + .3, JETTY_DECK_Y + .85, JETTY.z); rail.material = dark; rail.isPickable = false; casters.push(rail);

  // Rod, line, float and the catch.
  const rod = new Mesh('fishing-rod', scene);
  const blank = CreateCylinder('fishing-rod-blank', { height: 2.6, diameterTop: .018, diameterBottom: .05, tessellation: 6 }, scene);
  blank.parent = rod; blank.position.y = 1.3; blank.material = flat(scene, 'fishing-rod', '#2f3b52', .1); blank.isPickable = false;
  const reel = CreateCylinder('fishing-reel', { height: .07, diameter: .12, tessellation: 12 }, scene);
  reel.parent = rod; reel.position.set(.06, .35, 0); reel.rotation.z = Math.PI / 2; reel.material = flat(scene, 'fishing-reel', '#c9ced6', .2); reel.isPickable = false;
  const float = CreateSphere('fishing-float', { diameter: .16, segments: 10 }, scene);
  const floatTop = CreateSphere('fishing-float-top', { diameter: .1, segments: 8 }, scene);
  floatTop.parent = float; floatTop.position.y = .07; float.material = flat(scene, 'fishing-float', '#ff4b3a', .35); floatTop.material = flat(scene, 'fishing-float-top', '#ffffff', .4);
  float.isPickable = floatTop.isPickable = false;
  const ripple = CreateTorus('fishing-ripple', { diameter: 1, thickness: .03, tessellation: 32 }, scene);
  const rippleMaterial = flat(scene, 'fishing-ripple', '#ffffff', .6); rippleMaterial.alpha = 0; ripple.material = rippleMaterial; ripple.isPickable = false;
  const line: Vector3[] = Array.from({ length: 12 }, () => new Vector3());
  let lines: LinesMesh = CreateLines('fishing-line', { points: line, updatable: true }, scene);
  lines.color = new Color3(.92, .95, 1); lines.alpha = .8; lines.isPickable = false;
  const fishBody = CreateSphere('fishing-fish', { diameter: 1, segments: 10 }, scene);
  const tail = CreateBox('fishing-fish-tail', { width: .02, height: .5, depth: .4 }, scene);
  tail.parent = fishBody; tail.position.z = -.58; tail.rotation.x = Math.PI / 4;
  const fishMaterial = flat(scene, 'fishing-fish', '#9fb7c8', .15); fishMaterial.specularColor = new Color3(.4, .4, .4); fishBody.material = tail.material = fishMaterial;
  fishBody.isPickable = tail.isPickable = false;
  const tackle = [rod, float, ripple, lines, fishBody];
  for (const m of tackle) m.setEnabled(false);
  casters.push(blank, float, fishBody, tail);

  let state: FishingState = createFishing(), playing = false, carry = 0, catches = 0, landed: FishCatch | null = null;
  let hand: TransformNode | null = null, listener: ((view: FishingView) => void) | null = null, lastReport = '';
  let rippleAge = 9, bob = 0;
  const held = new Set<string>(); let pressed = false;
  const keydown = (event: KeyboardEvent) => {
    if (!playing || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.target instanceof Element && event.target.closest('button,input,select,textarea')) return;
    const key = event.key.toLowerCase();
    if (!(KEYS as readonly string[]).includes(key)) return;
    event.preventDefault();
    if (!event.repeat) pressed = true;
    held.add(key);
  };
  const keyup = (event: KeyboardEvent) => { held.delete(event.key.toLowerCase()); }, release = () => held.clear();
  window.addEventListener('keydown', keydown); window.addEventListener('keyup', keyup); window.addEventListener('blur', release);
  // The pad's A and the touch button, through the hub's fishing mode; nothing moves, so no stick.
  const padOwner = deviceInput.registerGameplay(false, false, false, true, false, true);
  const stopActions = deviceInput.onAction(action => { if (playing && action === 'jump') pressed = true; });
  scene.onDisposeObservable.add(() => { window.removeEventListener('keydown', keydown); window.removeEventListener('keyup', keyup); window.removeEventListener('blur', release); stopActions(); padOwner.dispose(); });

  const cue = (event: FishingEvent) => {
    if (event.type === 'cast' || event.type === 'splash' || event.type === 'nibble' || event.type === 'bite' || event.type === 'hook') onCue(event.type);
    else if (event.type === 'caught') { onCue('caught'); landed = event.fish; catches++; showFish(event.fish); }
    else if (event.type === 'escaped' || event.type === 'snapped') onCue('lost');
    if (event.type === 'splash' || event.type === 'bite' || event.type === 'hook' || event.type === 'nibble') rippleAge = event.type === 'nibble' ? .45 : 0;
  };
  const showFish = (fish: FishCatch) => {
    // Held up to be seen: a sardine is drawn bigger than it is, a marlin as it is.
    const metres = Math.max(.45, fish.size / 100);
    fishBody.scaling.set(metres * .3, metres * .44, metres);
    fishMaterial.diffuseColor = Color3.FromHexString(FISH_COLOURS[fish.species.id] ?? '#9fb7c8'); fishMaterial.emissiveColor = fishMaterial.diffuseColor.scale(.35);
  };
  const report = () => {
    if (!listener) return;
    const view: FishingView = {
      phase: state.phase, power: state.power, tension: state.tension, distance: state.cast > 0 ? Math.min(1.3, state.line / state.cast) : 0,
      running: state.run > 0, fish: state.phase === 'caught' ? landed : null, catches,
    };
    // Gauges change every frame: report them in steps fine enough to draw.
    const key = `${view.phase}|${Math.round(view.power * 60)}|${Math.round(view.tension * 60)}|${Math.round(view.distance * 60)}|${view.running}|${catches}`;
    if (key !== lastReport) { lastReport = key; listener(view); }
  };

  // Out to sea from the spot: west.
  const out = new Vector3(FISHING_FACING.x, 0, FISHING_FACING.z), tip = new Vector3(), at = new Vector3(), base = new Vector3();
  const place = (dt: number) => {
    if (!playing || !hand) return;
    // The rod rises from the hand, pointing out over the water; it bows back as you strike and reel.
    hand.computeWorldMatrix(true); base.copyFrom(hand.getAbsolutePosition());
    const phase = state.phase, charging = phase === 'charging', reeling = phase === 'reeling';
    // Its angle above the water: swung up and back over the shoulder while charging, whipped forward to cast.
    const elevation = charging ? .9 + state.power * .9 : phase === 'casting' ? .35 + Math.max(0, 1 - state.time * 5) * 1.4 : reeling ? .7 + state.tension * .45 : phase === 'caught' ? 1.25 : .5;
    rod.position.copyFrom(base);
    rod.rotation.set(Math.PI / 2 - elevation, Math.atan2(out.x, out.z), 0);
    rod.computeWorldMatrix(true);
    Vector3.TransformCoordinatesFromFloatsToRef(0, 2.6, 0, rod.getWorldMatrix(), tip);
    // The float: in the air while casting, on the water after, under it on a bite.
    bob += dt;
    const water = SEA_Y + .02, reach = phase === 'charging' || phase === 'ready' ? 0 : state.line;
    at.set(FISHING_SPOT.x + out.x * (reach + .6), water, FISHING_SPOT.z + out.z * (reach + .6));
    if (phase === 'casting') {
      const t = Math.min(1, state.time / CAST.flight);
      at.y = tip.y + (water - tip.y) * t + Math.sin(t * Math.PI) * (2 + state.cast * .12);
    } else if (phase === 'bite') at.y = water - .14 + Math.sin(bob * 40) * .03;
    else if (phase === 'reeling') at.y = water - .05 + Math.sin(bob * (state.run > 0 ? 30 : 9)) * .04;
    else at.y = water + Math.sin(bob * 2.4) * .025;
    const inWater = phase === 'waiting' || phase === 'bite' || phase === 'reeling' || phase === 'casting';
    float.setEnabled(inWater); float.position.copyFrom(at);
    // The catch hangs from the tip, swinging a little.
    const caught = phase === 'caught';
    fishBody.setEnabled(caught);
    if (caught) { fishBody.position.set(tip.x, tip.y - .45 - fishBody.scaling.y * .5, tip.z); fishBody.rotation.set(Math.PI / 2, Math.atan2(out.x, out.z) + Math.PI / 2, Math.sin(bob * 6) * .4); }
    // The line sags while slack and pulls straight under tension.
    lines.setEnabled(inWater || caught);
    const end = caught ? fishBody.position : at, sag = phase === 'reeling' ? (1 - state.tension) * .6 : phase === 'casting' ? 0 : .8;
    for (let i = 0; i < line.length; i++) {
      const t = i / (line.length - 1);
      line[i].set(tip.x + (end.x - tip.x) * t, tip.y + (end.y - tip.y) * t - Math.sin(t * Math.PI) * sag, tip.z + (end.z - tip.z) * t);
    }
    lines = CreateLines('fishing-line', { points: line, instance: lines });
    // A ring spreads where the float hits or goes under.
    rippleAge += dt;
    const show = rippleAge < 1.1;
    ripple.setEnabled(show);
    if (show) { ripple.position.set(at.x, SEA_Y + .03, at.z); ripple.scaling.setAll(.4 + rippleAge * 1.6); rippleMaterial.alpha = .7 * (1 - rippleAge / 1.1); }
  };

  // Behind and above the knight, a little to the side, looking out where the float lies.
  const eye = new Vector3(FISHING_SPOT.x - out.x * 4.2 + 1.6, JETTY_DECK_Y + 2.9, FISHING_SPOT.z - out.z * 4.2 + 1.6), look = new Vector3();
  let lookOut = 10;
  const view: CameraView = {
    turn() { /* The camera keeps over your shoulder. */ },
    zoom() { /* Fixed framing. */ },
    place(camera, dt) {
      const far = state.phase === 'waiting' || state.phase === 'bite' || state.phase === 'reeling' ? Math.max(8, state.line * .7) : 10;
      lookOut += (far - lookOut) * (1 - Math.exp(-2 * dt));
      camera.position.copyFrom(eye);
      camera.setTarget(look.set(FISHING_SPOT.x + out.x * lookOut, SEA_Y + 1, FISHING_SPOT.z + out.z * lookOut));
    },
  };

  return {
    casters, receivers, view,
    get playing() { return playing; },
    /** Starts fishing with the rod in `rightHand`, reporting the gauges to `onView`. */
    start(rightHand: TransformNode, onView: (view: FishingView) => void) {
      state = createFishing(Date.now()); playing = true; carry = 0; lookOut = 10; landed = null; held.clear(); pressed = false;
      hand = rightHand; listener = onView; lastReport = ''; rod.setEnabled(true); padOwner.setEnabled(true); report();
    },
    /** Holds the pad and touch button back, as while paused. */
    suspend(on: boolean) { padOwner.setEnabled(playing && !on); },
    stop() {
      playing = false; listener = null; hand = null; padOwner.setEnabled(false);
      for (const m of tackle) m.setEnabled(false);
    },
    update(dt: number) {
      if (!playing) return;
      carry += dt;
      for (let steps = 0; carry >= FISHING_STEP && steps < 6; steps++) {
        carry -= FISHING_STEP;
        const pad = deviceInput.held();
        stepFishing(state, { held: held.size > 0 || pad.has('jump'), pressed });
        pressed = false;
        for (const event of state.events) cue(event);
      }
      if (carry > FISHING_STEP) carry = 0;
      place(dt); report();
    },
  };
}
export type CoveFishing = ReturnType<typeof createCoveFishing>;
