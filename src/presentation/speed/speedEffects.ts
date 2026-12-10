import type { Scene } from '@babylonjs/core/scene';
import type { TargetCamera } from '@babylonjs/core/Cameras/targetCamera';
import { Constants } from '@babylonjs/core/Engines/constants';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreateIcoSphere } from '@babylonjs/core/Meshes/Builders/icoSphereBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { charging, type SpeedEvent, type SpeedRun } from '../../domain/speed/speedRun';
import { rumble } from '../input/rumble';

/** Streaks stop short of the lens, where one would cross the whole picture. */
const STREAKS = 80, STREAK_DEPTH = 50, STREAK_NEAR = 6;
/** Seconds the world almost stops for, so a blow is felt. */
const HOLD: Partial<Record<SpeedEvent, number>> = { hit: .055, hurt: .09 };
/** Metres the camera is thrown by. */
const SHAKE: Partial<Record<SpeedEvent, number>> = { hit: .1, hurt: .26, boost: .07, pad: .09, stomp: .05, spring: .06 };
const RUMBLE: Partial<Record<SpeedEvent, readonly [number, number]>> = { hit: [.6, 90], hurt: [1, 220], boost: [.45, 160], pad: [.5, 140], spring: [.4, 110], rail: [.25, 80], stomp: [.35, 90], finish: [.5, 300] };

interface Bit { readonly at: Vector3; readonly move: Vector3; life: number; span: number; size: number }
/** A pool of small moving pieces drawn in one call. `fall` is gravity; a stretched piece points along its path. */
function createPool(scene: Scene, mesh: Mesh, count: number, fall: number, grow: number, stretch: boolean) {
  const bits: Bit[] = Array.from({ length: count }, () => ({ at: new Vector3(), move: new Vector3(), life: 0, span: 1, size: 0 })), matrices = new Float32Array(count * 16), scale = new Vector3(), turn = new Quaternion(), matrix = new Matrix(), along = new Vector3();
  mesh.isPickable = false; mesh.alwaysSelectAsActiveMesh = true; mesh.thinInstanceSetBuffer('matrix', matrices, 16, false);
  let next = 0;
  return {
    emit(at: Vector3, move: Vector3, span: number, size: number) { const bit = bits[next++ % count]; bit.at.copyFrom(at); bit.move.copyFrom(move); bit.life = bit.span = span; bit.size = size; },
    clear() { for (const bit of bits) bit.life = 0; },
    update(dt: number) {
      bits.forEach((bit, i) => {
        // A spent piece is drawn at size zero once, then left alone until it is emitted again.
        if (bit.life <= 0 && bit.size === 0) return;
        bit.life = Math.max(0, bit.life - dt);
        if (bit.life === 0) bit.size = 0;
        bit.move.y -= fall * dt; bit.move.scaleAndAddToRef(dt, bit.at);
        // A piece swells, then shrinks away to nothing.
        const t = bit.life / bit.span, size = bit.size * Math.min(1, t * 2.5) * (1 + (1 - t) * grow);
        if (stretch) { along.copyFrom(bit.move).normalize(); Quaternion.FromUnitVectorsToRef(Vector3.LeftHandedForwardReadOnly, along, turn); scale.set(size, size, size * 9); } else scale.setAll(size);
        Matrix.ComposeToRef(scale, turn, bit.at, matrix); matrix.copyToArray(matrices, i * 16);
      });
      mesh.thinInstanceBufferUpdated('matrix');
    },
  };
}

/** Wind, dust, sparks and impact for a high-speed run. */
export function createSpeedEffects(scene: Scene, camera: TargetCamera) {
  const calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const glow = (name: string, color: Color3, alpha: number, add: boolean) => {
    const material = new StandardMaterial(name, scene);
    material.disableLighting = true; material.emissiveColor = color; material.alpha = alpha; material.disableDepthWrite = true; material.fogEnabled = false;
    if (add) material.alphaMode = Constants.ALPHA_ADD;
    return material;
  };
  const wind = CreateBox('speed-wind', { width: .011, height: .011, depth: 3.4 }, scene), air = glow('speed-wind', new Color3(.85, .95, 1), .01, true);
  wind.material = air; wind.parent = camera; wind.isPickable = false; wind.alwaysSelectAsActiveMesh = true;
  // Fixed spokes around the line of sight, each at its own depth.
  const streaks = Array.from({ length: STREAKS }, (_, i) => { const angle = i * 2.39996, radius = 2 + i * 7 % 11 * .42; return { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius * .72, z: i * 17 % STREAK_DEPTH }; }), lines = new Float32Array(STREAKS * 16);
  streaks.forEach((s, i) => Matrix.Translation(s.x, s.y, -s.z - STREAK_NEAR).copyToArray(lines, i * 16));
  wind.thinInstanceSetBuffer('matrix', lines, 16, false);
  const puff = CreateIcoSphere('speed-dust', { radius: .5, subdivisions: 2 }, scene), spark = CreateBox('speed-spark', { size: 1 }, scene);
  puff.material = glow('speed-dust', new Color3(.93, .91, .86), .34, false); spark.material = glow('speed-spark', new Color3(1, .72, .28), 1, true);
  const dust = createPool(scene, puff, 70, -1, 1.6, false), sparks = createPool(scene, spark, 110, 16, 0, true);
  const at = new Vector3(), move = new Vector3(), random = (spread: number) => (Math.random() - .5) * spread;
  let hold = 0, shake = 0, trail = 0, strength = 0;

  /** `count` pieces from the feet. `carry` is the share of the knight's own speed they keep. */
  const burst = (pool: typeof dust, run: SpeedRun, count: number, height: number, carry: number, spread: number, lift: number, span: number, size: number) => {
    const { heading } = run.stage.at(run.s), feet = run.stage.position(run.s, run.d, run.y + height), v = run.v * carry;
    for (let i = 0; i < count; i++) {
      at.set(feet.x + random(.7), feet.y + random(.3), feet.z + random(.7)); move.set(Math.sin(heading) * v + random(spread), lift * (.4 + Math.random()), Math.cos(heading) * v + random(spread));
      pool.emit(at, move, span * (.6 + Math.random() * .6), size * (.6 + Math.random() * .7));
    }
  };
  return {
    /** The share of `dt` the run should advance by. */
    pace(dt: number): number { if (hold <= 0) return dt; hold -= dt; return dt * .08; },
    hear(run: SpeedRun, events: readonly SpeedEvent[]) {
      for (const event of new Set(events)) {
        hold = Math.max(hold, HOLD[event] ?? 0); shake = Math.max(shake, SHAKE[event] ?? 0);
        const pad = RUMBLE[event];
        if (pad) rumble(...pad);
        if (event === 'hit') burst(sparks, run, 26, 1.1, .9, 26, 9, .4, .05);
        else if (event === 'hurt') { burst(sparks, run, 16, 1, .4, 16, 7, .4, .045); burst(dust, run, 8, .4, .4, 7, 2, .5, .5); }
        else if (event === 'land' || event === 'jump') burst(dust, run, 9, .1, .55, 7, 1.2, .42, .4);
        else if (event === 'boost' || event === 'pad' || event === 'spring') burst(dust, run, 14, .15, .3, 11, 2.2, .5, .55);
        else if (event === 'rail' || event === 'hop') burst(sparks, run, 12, .05, .7, 9, 5, .3, .035);
      }
    },
    update(run: SpeedRun, dt: number) {
      const speed = Math.abs(run.v), target = Math.max(0, Math.min(1, (speed - 36) / 28)) * (charging(run) ? 1 : .55);
      strength += (target - strength) * (1 - Math.exp(-6 * dt));
      wind.setEnabled(strength > .02); air.alpha = strength * .65;
      streaks.forEach((s, i) => { s.z = (s.z - speed * 1.5 * dt + STREAK_DEPTH * 4) % STREAK_DEPTH; lines[i * 16 + 14] = -s.z - STREAK_NEAR; });
      wind.thinInstanceBufferUpdated('matrix');
      // Steady spray: from the rail, from a slide and from feet at full charge.
      trail += dt * (run.mode === 'rail' && !run.hop ? 70 : run.mode === 'ground' && run.sliding ? 60 : run.mode === 'ground' && run.boosting ? 22 : 0);
      for (; trail >= 1; trail--) { if (run.mode === 'ground' && !run.sliding) burst(dust, run, 1, .1, .35, 3, 1.4, .45, .42); else burst(sparks, run, 1, .05, .72, 6, 4, .28, .03); }
      dust.update(dt); sparks.update(dt);
      shake *= Math.exp(-11 * dt);
      if (calm || shake < .004) return;
      camera.position.addInPlaceFromFloats(random(shake), random(shake), random(shake));
    },
    clear() { hold = shake = strength = trail = 0; dust.clear(); sparks.clear(); },
  };
}
