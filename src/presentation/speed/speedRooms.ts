import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { SpeedRun } from '../../domain/speed/speedRun';
import { doorOpen, key, plateDown, tileAt, type Cell } from '../../domain/puzzle/pushRoom';
import { ROOM_CELL, knightCell, roomToRoute } from '../../domain/puzzle/roomWalk';
import { merge } from './speedMerge';
import type { SpeedKit } from './speedKit';

/** Wall height: low enough for the camera to see over into the room, and the knight never jumps in one. */
const WALL = 1.3, BLOCK = { width: ROOM_CELL * .88, height: 1.9 } as const;
const PLATE = { up: Color3.FromHexString('#7fd0e8'), down: Color3.FromHexString('#7be08a') } as const;

/**
 * The push-block rooms, standing on the route where the road stops: marble walls with a gold cap, a floor of tiles
 * with blue plates in it, red doors that sink when they open, orange blocks, a yellow lever, and pits.
 */
export function createSpeedRooms(kit: SpeedKit): { update(run: SpeedRun): void } {
  const { stage, palace, paint, place, box, casters } = kit;
  const wall = paint('room-wall', '#d8cbdc', .04), tiles = paint('room-tiles', '#cfc3d6', .05), base = paint('room-base', '#b9aebf', .02), hole = paint('room-pit', '#2a2436', 0);
  const red = paint('room-door', '#d9534a', .25), orange = paint('room-block', '#e59a4c', .12), yellow = paint('room-lever', '#f2cf4a', .35), fill = paint('room-fill', '#a99cb4', .03);

  const rooms = stage.doors.map((door, n) => {
    const { room } = door;
    /** A room position, in cells, on the route. */
    const at = (x: number, z: number, height: number) => { const { along, across } = roomToRoute(room, x, z); return [door.s + along, across, height] as const; };
    const put = <T extends Mesh>(mesh: T, x: number, z: number, height: number) => place(mesh, ...at(x, z, height));
    const statics: Mesh[] = [], plates: { letter: string; disc: Mesh; material: ReturnType<typeof paint> }[] = [], doors: { letter: string; panel: Mesh; open: number }[] = [];
    const pits = new Map<string, Mesh>();
    let lever: Mesh | null = null;

    statics.push(put(box(room.width * ROOM_CELL + 1.4, 5, room.height * ROOM_CELL + .2, base), room.width / 2, room.height / 2, -3.1));
    room.tiles.forEach((row, r) => row.forEach((tile, c) => {
      const x = c + .5, z = r + .5, cell: Cell = [c, r];
      if (tile === 'pit') {
        statics.push(put(box(ROOM_CELL * .98, .1, ROOM_CELL * .98, hole), x, z, -.52));
        const slab = put(box(ROOM_CELL * .98, .5, ROOM_CELL * .98, fill), x, z, -.25);
        slab.setEnabled(false); pits.set(key(cell), slab);
        return;
      }
      statics.push(put(box(ROOM_CELL * .98, .5, ROOM_CELL * .98, tiles), x, z, -.25));
      if (tile === 'wall') {
        statics.push(put(box(ROOM_CELL, WALL, ROOM_CELL, wall), x, z, WALL / 2), put(box(ROOM_CELL + .12, .16, ROOM_CELL + .12, palace.light), x, z, WALL + .08));
      } else if (tile === 'plate') {
        const material = paint(`room-plate-${n}-${c}-${r}`, '#7fd0e8', .5), disc = CreateCylinder('room-plate', { diameter: ROOM_CELL * .72, height: .12, tessellation: 28 }, kit.scene);
        disc.material = material; plates.push({ letter: room.marks.get(key(cell))!, disc: put(disc, x, z, .06), material });
      } else if (tile === 'door') {
        // Across the doorway: a door in a north or south wall spans east to west, one in a side wall north to south.
        const across = tileAt(room, [c - 1, r]) === 'wall' || tileAt(room, [c + 1, r]) === 'wall';
        const panel = put(box(across ? ROOM_CELL : .5, WALL + .3, across ? .5 : ROOM_CELL, red), x, z, (WALL + .3) / 2);
        doors.push({ letter: room.marks.get(key(cell))!, panel, open: 0 });
      } else if (tile === 'lever') {
        statics.push(put(kit.column(1.4, .18, yellow), x, z, 0));
        const ring = CreateTorus('room-lever', { diameter: .9, thickness: .16, tessellation: 24 }, kit.scene);
        ring.material = yellow; lever = put(ring, x, z, 1.75); lever.rotation.x = Math.PI / 2;
      }
    }));
    for (const mesh of merge(`speed-room-${n}`, statics)) { mesh.freezeWorldMatrix(); casters.push({ s: door.s, mesh }); }
    const blocks = room.blocks.map(() => { const mesh = box(BLOCK.width, BLOCK.height, BLOCK.width, orange); casters.push({ s: door.s, mesh }); return mesh; });
    for (const d of doors) casters.push({ s: door.s, mesh: d.panel });
    return { door, n, put, plates, doors, pits, blocks, lever: lever as Mesh | null };
  });

  let t = 0;
  return {
    update(run) {
      const dt = Math.min(.1, kit.scene.getEngine().getDeltaTime() / 1000);
      t += dt;
      for (const r of rooms) {
        const { room } = r.door, state = run.roomStates[r.n], walker = run.room === r.n ? run.walker : null, knight = walker ? knightCell(walker) : null;
        state.blocks.forEach((cell, i) => {
          const slide = walker?.slide?.block === i ? walker.slide : null, mesh = r.blocks[i];
          if (slide) {
            const k = Math.min(1, slide.t), x = slide.from[0] + (slide.to[0] - slide.from[0]) * k + .5, z = slide.from[1] + (slide.to[1] - slide.from[1]) * k + .5;
            mesh.setEnabled(true); r.put(mesh, x, z, BLOCK.height / 2 - (slide.pit ? k * k * BLOCK.height : 0));
          } else if (cell) { mesh.setEnabled(true); r.put(mesh, cell[0] + .5, cell[1] + .5, BLOCK.height / 2); }
          else mesh.setEnabled(false);
        });
        for (const [k, slab] of r.pits) slab.setEnabled(state.filled.has(k) && !(walker?.slide?.pit && key(walker.slide.to) === k));
        for (const p of r.plates) {
          const down = plateDown(room, state, p.letter, knight), color = down ? PLATE.down : PLATE.up;
          p.material.albedoColor = color.toLinearSpace(); p.material.emissiveColor = color.toLinearSpace().scale(down ? .9 : .35 + Math.sin(t * 3) * .1);
          p.disc.scaling.y = down ? .4 : 1;
        }
        for (const d of r.doors) {
          d.open += ((doorOpen(room, state, d.letter, knight) ? 1 : 0) - d.open) * (1 - Math.exp(-10 * dt));
          d.panel.position.y = run.stage.at(r.door.s).y + (WALL + .3) / 2 - d.open * (WALL + .4);
        }
        if (r.lever) r.lever.rotation.y = t * 1.2;
      }
    },
  };
}
