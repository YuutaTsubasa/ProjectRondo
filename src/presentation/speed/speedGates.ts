import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { GATE, gateFoot } from '../../domain/speed/speedStage';
import type { SpeedRun } from '../../domain/speed/speedRun';
import { merge } from './speedMerge';
import type { SpeedKit } from './speedKit';

/** The gatehouse over the road is tall enough to take the whole portcullis when it is up. */
const HOUSE = GATE.top + .4;

/**
 * Each gate is a marble gatehouse over the road with an iron portcullis in it. A lock gate has a red crest, and its bars
 * wind up once its guards are beaten. A drop gate's bars follow its clock exactly, since the timing is the game.
 */
export function createSpeedGates(kit: SpeedKit): { update(run: SpeedRun): void } {
  const { scene, stage, palace, place, box, casters } = kit, red = kit.paint('gate-red', '#c8323c', .6);
  // In the forest, a frame of squared timber with a mossy lintel, and bars of dark thorn.
  const forest = stage.theme === 'forest', volcano = stage.theme === 'volcano';
  // By the volcano, dark timber banded with copper.
  const stone = forest ? kit.paint('gate-timber', '#8a623f', .03) : volcano ? kit.paint('gate-timber', '#6a4630', .04) : palace.light, gilt = forest ? kit.paint('gate-moss', '#7fae4a', .06) : palace.gold;
  const iron = forest ? kit.paint('gate-thorn', '#5a2436', .08) : kit.paint('gate-iron', '#30333b', .05);
  const gates = stage.gates.map((gate, n) => {
    const width = gate.half * 2 + .3, frame: Mesh[] = [];
    // Side-on, the camera stands off to the right of the road: a post on that side would stand between it and the knight.
    for (const side of stage.side(gate.s) ? [-1] : [-1, 1]) frame.push(place(box(1, HOUSE + 3.6, 1.6, stone), gate.s, side * (gate.half + .7), (HOUSE + 3.6) / 2));
    frame.push(place(box(width + 2.4, 3.6, 2, stone), gate.s, 0, HOUSE + 1.8), place(box(width + 2.6, .3, 2.1, gilt), gate.s, 0, HOUSE + .15));
    const crest = place(box(1.4, 1.4, 2.2, gate.kind === 'lock' ? red : gilt), gate.s, 0, HOUSE + 1.9);
    crest.rotation.z = Math.PI / 4;
    frame.push(crest);
    for (const mesh of merge(`speed-gatehouse-${n}`, frame)) { mesh.freezeWorldMatrix(); casters.push({ s: gate.s, mesh }); }

    // The portcullis: upright bars with points at their feet, and cross bars.
    const parts: Mesh[] = [], count = Math.max(3, Math.round(width / .6));
    for (let i = 0; i <= count; i++) {
      const x = -width / 2 + i * width / count, bar = CreateBox('gate-bar', { width: .14, height: GATE.top, depth: .14 }, scene);
      bar.position.set(x, GATE.top / 2, 0); parts.push(bar);
      const point = CreateCylinder('gate-point', { height: .35, diameterTop: .18, diameterBottom: 0, tessellation: 4 }, scene);
      point.position.set(x, -.17, 0); parts.push(point);
    }
    for (const y of [.6, 1.7, 2.8, 3.9]) { const rail = CreateBox('gate-rail', { width, height: .14, depth: .2 }, scene); rail.position.y = y; parts.push(rail); }
    const bars = Mesh.MergeMeshes(parts, true, true)!;
    bars.name = `speed-portcullis-${n}`; bars.material = iron; bars.isPickable = false;
    casters.push({ s: gate.s, mesh: bars });
    return { gate, bars, foot: gateFoot(gate, 0, new Set()) };
  });
  for (const g of gates) place(g.bars, g.gate.s, 0, g.foot);

  return {
    update(run) {
      const dt = Math.min(.1, scene.getEngine().getDeltaTime() / 1000);
      for (const g of gates) {
        const foot = gateFoot(g.gate, run.clock, run.downTargets);
        // A lock gate winds up over half a second; it would read as a glitch if it snapped. But it is open the moment its
        // last guard falls, so with the knight close it winds faster, to be up by the time the knight reaches it.
        const ahead = g.gate.s - run.s, arrival = ahead > 0 ? ahead / Math.max(1, Math.abs(run.v)) : 0;
        const rate = Math.max(8, (foot - g.foot) / Math.max(dt, arrival - .05));
        g.foot = g.gate.kind === 'lock' ? Math.min(foot, g.foot + rate * dt) : foot;
        if (foot < g.foot) g.foot = foot;
        place(g.bars, g.gate.s, 0, g.foot);
      }
    },
  };
}
