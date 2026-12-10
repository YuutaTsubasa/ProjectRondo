import type { Scene } from '@babylonjs/core/scene';
import type { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { citySurfaceHeight } from '../../domain/city/cityPlan';
import { createFinish, linear } from './cityBuildings';
import { createFinishMeshes } from './cityWorld';
import { face, quad, walls, type P3 } from './cityGeometry';
import { PIGEONS } from './cityPlaces';

/** Metres at which a pigeon takes off, and seconds it stays away. */
const SHY = 4.2, AWAY = 14;
/** Pigeons pecking about the squares. They fly up when the player comes close and settle again once the place is quiet. */
export function createPigeons(scene: Scene, player: () => Vector3 | undefined): void {
  const finish = createFinish(), into = finish.plain, grey = linear('#8b94a0'), dark = linear('#565f6d'), neck = linear('#5d7c78'), feet = linear('#b5655a');
  const ring = (y: number, z: number, w: number, h: number): P3[] => Array.from({ length: 6 }, (_, i) => { const a = i / 6 * Math.PI * 2; return [Math.cos(a) * w, y + Math.sin(a) * h, z]; });
  const rings = [ring(.12, -.2, .03, .015), ring(.13, -.08, .065, .05), ring(.15, .04, .075, .07), ring(.21, .12, .04, .045), ring(.27, .14, .035, .04), ring(.27, .2, .005, .005)];
  for (let r = 1; r < rings.length; r++) for (let i = 0; i < 6; i++) {
    const j = (i + 1) % 6, a = rings[r - 1], b = rings[r], x = a[i][0] + a[j][0] + b[i][0] + b[j][0], y = a[i][1] + a[j][1] - a[0][1] - a[3][1];
    quad(into, a[i], a[j], b[j], b[i], [x, y, 0], r < 3 ? grey : r < 4 ? neck : dark);
  }
  for (const x of [-.03, .03]) walls(into, [[x - .006, 0], [x + .006, 0], [x, .012]], .1, [[x - .006, 0], [x + .006, 0], [x, .012]], 0, feet);
  const [body] = createFinishMeshes(scene, 'city-pigeon', finish), wing = createFinish();
  for (const side of [-1, 1]) { quad(wing.plain, [side * .05, .18, .07], [side * .05, .17, -.1], [side * .2, .2, -.1], [side * .2, .2, .06], [0, 1, 0], grey); face(wing.plain, [side * .2, .2, .06], [side * .2, .2, -.1], [side * .36, .18, -.08], [0, 1, 0], dark); }
  const [wings] = createFinishMeshes(scene, 'city-pigeon-wings', wing);
  for (const template of [body, wings]) { template.unfreezeWorldMatrix(); template.isVisible = false; }
  const birds = PIGEONS.flatMap(([cx, cz], flock) => Array.from({ length: 7 }, (_, i) => {
    const n = flock * 7 + i, a = i * 2.4, r = .5 + i * .33, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r, mesh = body.createInstance(`city-pigeon-${n}`), flap = wings.createInstance(`city-pigeon-wings-${n}`);
    mesh.isPickable = flap.isPickable = false; flap.parent = mesh; flap.setEnabled(false);
    return { mesh, flap, n, x, z, y: citySurfaceHeight(x, z, 60) ?? 0, away: 0, flight: 0, yaw: n * 1.7, heading: 0 };
  }));
  let time = 0;
  scene.onBeforeRenderObservable.add(() => {
    const dt = Math.min(.05, scene.getEngine().getDeltaTime() / 1000), at = player();
    time += dt;
    for (const bird of birds) {
      const { mesh, flap, n } = bird, near = !!at && Math.abs(at.y - bird.y) < 4 && Math.hypot(at.x - bird.x, at.z - bird.z) < SHY + n % 3 * .5;
      if (near) { if (!bird.away) bird.heading = Math.atan2(bird.x - at.x, bird.z - at.z) + (n % 5 - 2) * .25; bird.away = AWAY + n % 4; }
      else bird.away = Math.max(0, bird.away - dt);
      // `flight` runs from 0 on the ground to 1 out of sight, and back down the same way.
      bird.flight = Math.max(0, Math.min(1, bird.flight + dt / (bird.away ? 2.6 : -3.4)));
      const f = bird.flight, flying = f > 0;
      mesh.setEnabled(f < 1); flap.setEnabled(flying && f < 1);
      if (flying) {
        mesh.position.set(bird.x + Math.sin(bird.heading) * f * f * 24, bird.y + f * (2 - f) * 13, bird.z + Math.cos(bird.heading) * f * f * 24);
        mesh.rotation.set(bird.away ? -.45 * (1 - f) : .2 * f, bird.heading + (bird.away ? 0 : Math.PI), 0); mesh.scaling.setAll(Math.min(1, (1 - f) * 5)); flap.scaling.y = 1; flap.rotation.x = 0;
        flap.position.y = 0; flap.scaling.x = .75 + Math.abs(Math.cos(time * 17 + n)) * .4; flap.scaling.y = 1 + Math.sin(time * 34 + n * 2) * .8;
        continue;
      }
      // Pecks, then turns and looks about.
      const beat = time * .55 + n * 1.37, peck = beat % 2 < 1.1 ? Math.max(0, Math.sin(time * 7 + n)) : 0, turn = Math.floor(beat / 2) * 1.9 + bird.yaw;
      mesh.position.set(bird.x, bird.y + .02, bird.z); mesh.rotation.set(peck * .6, turn, 0); mesh.scaling.setAll(1);
    }
  });
}
