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
const WALL = 1.5, BLOCK = { width: ROOM_CELL * .88, height: 2.2 } as const;
/** The house round a room: its walls' height and thickness, the doorways' height, and the window rows. */
const HOUSE = { height: 7.5, wall: .8, arch: 4.6, windows: [2.4, 5.2] } as const;
const PLATE = { up: Color3.FromHexString('#7fd0e8'), down: Color3.FromHexString('#7be08a') } as const;

/**
 * The push-block rooms, standing on the route where the road stops: marble walls with a gold cap, a floor of tiles
 * with blue plates in it, red doors that sink when they open, orange blocks, a yellow lever, and pits.
 */
export function createSpeedRooms(kit: SpeedKit): { update(run: SpeedRun): void } {
  const { stage, palace, paint, place, box, casters } = kit;
  const wall = paint('room-wall', '#d8cbdc', .04), tiles = paint('room-tiles', '#cfc3d6', .05), base = paint('room-base', '#b9aebf', .02), hole = paint('room-pit', '#2a2436', 0);
  const glass = paint('room-window', '#3e4c6e', .08), red = paint('room-door', '#d9534a', .25), orange = paint('room-block', '#e59a4c', .12), yellow = paint('room-lever', '#f2cf4a', .35), fill = paint('room-fill', '#a99cb4', .03);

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
    // The house round the room: tall marble walls with windows, a gold cornice and corner piers, open to the sky, with
    // an arched doorway where the road runs in and another where it runs out. The wall nearest the camera fades while
    // the knight is inside, so the room shows from above.
    const { width: W, height: H } = room, M = 1 / ROOM_CELL, south: Mesh[] = [], north: Mesh[] = [];
    const along = (mesh: Mesh, x: number, z: number, y: number, group: Mesh[]) => group.push(put(mesh, x, z, y));
    for (const [x, group] of [[0, statics], [W, statics]] as const) {
      along(box(HOUSE.wall, HOUSE.height, H * ROOM_CELL, palace.light), x, H / 2, HOUSE.height / 2, group);
      along(box(HOUSE.wall + .3, .35, H * ROOM_CELL + HOUSE.wall, palace.gold), x, H / 2, HOUSE.height, group);
      const out = x === 0 ? -1 : 1;
      for (let z = 1; z < H - 1; z++) for (const y of HOUSE.windows) along(box(.1, 1.7, 1.1, glass), x + out * (HOUSE.wall / 2 + .03) * M, z + .5, y, group);
    }
    for (const [z, gap, group] of [[H, room.start[0], south], [0, room.exit[0], north]] as const) {
      for (const [from, to] of [[0, gap], [gap + 1, W]]) {
        if (to <= from) continue;
        along(box((to - from) * ROOM_CELL, HOUSE.height, HOUSE.wall, palace.light), (from + to) / 2, z, HOUSE.height / 2, group);
        const out = z === 0 ? -1 : 1;
        for (let x = from + 1; x < to - 1; x++) for (const y of HOUSE.windows) along(box(1.1, 1.7, .1, glass), x + .5, z + out * (HOUSE.wall / 2 + .03) * M, y, group);
        // Pilasters between the windows, and a gold band between the storeys.
        for (let x = from + 1; x < to; x++) along(box(.45, HOUSE.height - .3, HOUSE.wall + .3, palace.light), x, z, (HOUSE.height - .3) / 2, group);
        along(box((to - from) * ROOM_CELL, .16, HOUSE.wall + .2, palace.gold), (from + to) / 2, z, 3.8, group);
      }
      along(box(ROOM_CELL, HOUSE.height - HOUSE.arch, HOUSE.wall, palace.light), gap + .5, z, (HOUSE.height + HOUSE.arch) / 2, group);
      along(box(.6, .9, HOUSE.wall + .2, palace.gold), gap + .5, z, HOUSE.arch + .3, group);
      along(box(W * ROOM_CELL + HOUSE.wall, .35, HOUSE.wall + .3, palace.gold), W / 2, z, HOUSE.height, group);
      for (const x of [gap, gap + 1]) along(box(.5, HOUSE.arch, HOUSE.wall + .25, palace.gold), x, z, HOUSE.arch / 2, group);
    }
    for (const x of [0, W]) for (const z of [0, H]) along(box(HOUSE.wall + .5, HOUSE.height + .7, HOUSE.wall + .5, palace.light), x, z, (HOUSE.height + .7) / 2, z === 0 ? north : south);
    const fronts = { south: merge(`speed-room-${n}-south`, south), north: merge(`speed-room-${n}-north`, north) };
    for (const mesh of [...fronts.south, ...fronts.north]) { mesh.freezeWorldMatrix(); casters.push({ s: door.s, mesh }); }

    for (const mesh of merge(`speed-room-${n}`, statics)) { mesh.freezeWorldMatrix(); casters.push({ s: door.s, mesh }); }
    const blocks = room.blocks.map(() => { const mesh = box(BLOCK.width, BLOCK.height, BLOCK.width, orange); casters.push({ s: door.s, mesh }); return mesh; });
    for (const d of doors) casters.push({ s: door.s, mesh: d.panel });
    return { door, n, put, plates, doors, pits, blocks, lever: lever as Mesh | null, fronts, fade: { south: 1, north: 1 } };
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
        // The wall between the camera and the knight fades while it is inside.
        for (const side of ['south', 'north'] as const) {
          const near = walker !== null && (walker.view === 1) === (side === 'south');
          r.fade[side] += ((near ? .12 : 1) - r.fade[side]) * (1 - Math.exp(-8 * dt));
          for (const mesh of r.fronts[side]) mesh.visibility = r.fade[side];
        }
      }
    },
  };
}
