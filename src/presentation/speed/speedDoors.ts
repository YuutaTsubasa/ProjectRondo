import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { SpeedRun } from '../../domain/speed/speedRun';
import { merge } from './speedMerge';
import type { SpeedKit } from './speedKit';

const HIGH = 6.5;

/**
 * Each door into a room is a marble arch over the road, filled with a veil of light the knight runs into. Once its room
 * has been walked out of, the veil is gone and the arch is only an arch.
 */
export function createSpeedDoors(kit: SpeedKit): { update(run: SpeedRun): void } {
  const { scene, stage, palace, place, box, casters } = kit;
  const doors = stage.doors.map((door, n) => {
    const half = stage.laneHalf(door.s), frame = [];
    for (const side of stage.side(door.s) ? [-1] : [-1, 1]) frame.push(place(box(1.2, HIGH + 1.2, 1.8, palace.light), door.s, side * (half + .8), (HIGH + 1.2) / 2));
    frame.push(place(box(half * 2 + 3, 1.4, 2, palace.light), door.s, 0, HIGH + .7), place(box(half * 2 + 3.2, .3, 2.1, palace.gold), door.s, 0, HIGH + 1.5));
    for (const mesh of merge(`speed-door-${n}`, frame)) { mesh.freezeWorldMatrix(); casters.push({ s: door.s, mesh }); }
    const light = new StandardMaterial(`speed-veil-${n}`, scene);
    light.disableLighting = true; light.emissiveColor = new Color3(1, .93, .98); light.alpha = .55; light.backFaceCulling = false;
    const veil = CreatePlane(`speed-veil-${n}`, { width: half * 2 + .6, height: HIGH }, scene);
    veil.material = light; veil.isPickable = false;
    place(veil, door.s, 0, HIGH / 2);
    return { veil, light, n };
  });
  let t = 0;
  return {
    update(run) {
      t += scene.getEngine().getDeltaTime() / 1000;
      for (const d of doors) {
        const done = run.rooms.has(d.n);
        d.veil.setEnabled(!done);
        d.light.alpha = .45 + Math.sin(t * 2.4 + d.n) * .12;
      }
    },
  };
}
