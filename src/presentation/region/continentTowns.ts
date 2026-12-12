import type { Scene } from '@babylonjs/core/scene';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { PhysicsAggregate } from '@babylonjs/core/Physics/v2/physicsAggregate';
import { PhysicsShapeType } from '@babylonjs/core/Physics/v2/IPhysicsEnginePlugin';
import { TOWNS, townGround, type Town, type TownId } from '../../domain/continent/continent';
import { OASIS_PALACE, townLots, type TownLot } from '../../domain/continent/towns';

/**
 * The four towns as greybox: each its own shapes and colours, so they read apart from a distance. Every
 * building has a plain solid stand-in; what is drawn is merged per town and material.
 */
export function createContinentTowns(scene: Scene): { readonly meshes: readonly Mesh[] } {
  const materials = new Map<string, StandardMaterial>();
  const paint = (hex: string, glow = 0) => {
    const key = hex + glow;
    let m = materials.get(key);
    if (!m) {
      m = new StandardMaterial(`town-${key}`, scene); const c = Color3.FromHexString(hex);
      m.diffuseColor = c.scale(.7); m.ambientColor = m.diffuseColor; m.specularColor = Color3.Black(); m.emissiveColor = c.scale(glow); materials.set(key, m);
    }
    return m;
  };
  const meshes: Mesh[] = [];
  for (const town of TOWNS) {
    const parts: Mesh[] = [], y = townGround(town);
    const add = (mesh: Mesh, hex: string, glow = 0) => { mesh.material = paint(hex, glow); parts.push(mesh); return mesh; };
    /** An invisible solid the knight cannot walk through. */
    const solid = (mesh: Mesh, shape: PhysicsShapeType) => { const c = mesh.clone(`${mesh.name}-solid`)!; c.isVisible = false; new PhysicsAggregate(c, shape, { mass: 0 }, scene); };
    const at = (mesh: Mesh, lot: { x: number; z: number; yaw?: number }, height: number) => { mesh.position.set(lot.x, y + height, lot.z); mesh.rotation.y = lot.yaw ?? 0; return mesh; };
    for (const lot of townLots(town)) build(town.id, lot);
    landmark(town);
    function build(id: TownId, lot: TownLot): void {
      const post = lot.kind === 'post';
      if (id === 'fairy-village' && !post) {
        const hut = at(CreateCylinder('hut', { height: 3.6, diameter: 5.4, tessellation: 10 }, scene), lot, 1.8); add(hut, '#efe3c4'); solid(hut, PhysicsShapeType.CYLINDER);
        const caps = ['#c8473a', '#9a5bb8', '#d9823a', '#b84a6a'];
        const cap = CreateSphere('cap', { diameter: 7.4, segments: 8, slice: .5 }, scene); at(cap, lot, 3.4); cap.scaling.y = .75; add(cap, caps[Math.floor(Math.abs(lot.x * 7 + lot.z * 3)) % caps.length]);
        return;
      }
      if (id === 'ice-town' && !post) {
        const dome = CreateSphere('dome', { diameter: 7.5, segments: 10, slice: .5 }, scene); at(dome, lot, 0); add(dome, '#dfe9f2'); solid(dome, PhysicsShapeType.SPHERE);
        const door = CreateBox('door', { width: 2, height: 2.4, depth: 2.4 }, scene); at(door, lot, 1.2); door.locallyTranslate(new Vector3(0, 0, 3.4)); add(door, '#dbe8f3');
        return;
      }
      // Boxy houses: timber in the hot spring town, mud brick at the oasis, and every post office.
      const { width, depth } = lot, wall = post ? 5 : 4.5;
      const walls = { 'hot-spring': '#9a6a45', oasis: '#d6a266', 'fairy-village': '#efe3c4', 'ice-town': '#e9eef3' }[id];
      const house = CreateBox('house', { width, height: wall, depth }, scene); at(house, lot, wall / 2); add(house, post ? '#f2ece0' : walls); solid(house, PhysicsShapeType.BOX);
      if (id === 'oasis' && !post) {
        const parapet = CreateBox('parapet', { width: width + .4, height: .5, depth: depth + .4 }, scene); at(parapet, lot, wall + .25); add(parapet, '#c48f55');
      } else {
        const roof = CreateBox('roof', { width: width / Math.SQRT2 + .3, height: width / Math.SQRT2 + .3, depth: depth + .6 }, scene);
        at(roof, lot, wall); roof.rotation.z = Math.PI / 4; add(roof, post ? '#c0392b' : id === 'hot-spring' ? '#4b3a32' : '#6b7d8f');
      }
      if (post) {
        // A red post box by the door: the sign of a post office in every town.
        const box = CreateCylinder('postbox', { height: 1.5, diameter: .8, tessellation: 12 }, scene); at(box, lot, .75); add(box, '#d0342c', .15);
        box.locallyTranslate(new Vector3(2.6, 0, depth / 2 + .9));
      }
    }
    function landmark(t: Town): void {
      const centre = { x: t.x, z: t.z };
      if (t.id === 'fairy-village') {
        // The great tree the village grew round, hung with lights.
        const trunk = at(CreateCylinder('great-trunk', { height: 26, diameterTop: 3.2, diameterBottom: 6, tessellation: 12 }, scene), centre, 13); add(trunk, '#6e4a2c'); solid(trunk, PhysicsShapeType.CYLINDER);
        for (const [dx, dy, dz, d] of [[0, 27, 0, 20], [6, 23, 3, 13], [-6, 24, -3, 14], [2, 21, -7, 12]]) {
          const crown = CreateSphere('great-crown', { diameter: d, segments: 8 }, scene); crown.position.set(t.x + dx, y + dy, t.z + dz); add(crown, '#3f8a44');
        }
        for (let i = 0; i < 14; i++) {
          const a = i * 2.4, light = CreateSphere('fairy-light', { diameter: .5, segments: 4 }, scene);
          light.position.set(t.x + Math.sin(a) * (5 + i % 4), y + 4 + (i * 1.7) % 14, t.z + Math.cos(a) * (5 + i % 4)); add(light, '#fff2a8', 1);
        }
      } else if (t.id === 'hot-spring') {
        // Three steaming pools in stone rings on the square.
        for (const [dx, dz, r] of [[-7, 3, 4.5], [6, 5, 3.6], [0, -7, 3.2]]) {
          const pool = CreateCylinder('pool', { height: .3, diameter: r * 2, tessellation: 24 }, scene); pool.position.set(t.x + dx, y + .1, t.z + dz); add(pool, '#8fd6d0', .35);
          const rim = CreateTorus('pool-rim', { diameter: r * 2 + .6, thickness: .8, tessellation: 24 }, scene); rim.position.set(t.x + dx, y + .2, t.z + dz); add(rim, '#7d746b');
        }
      } else if (t.id === 'oasis') {
        // The pool the city was built round, ringed with palms, and the domed palace on its north side.
        const pond = CreateCylinder('pond', { height: .2, diameter: 22, tessellation: 32 }, scene); pond.position.set(t.x, y + .05, t.z); add(pond, '#3f9fc4', .2);
        for (let i = 0; i < 8; i++) {
          const a = i / 8 * Math.PI * 2, px = t.x + Math.sin(a) * 13.5, pz = t.z + Math.cos(a) * 13.5;
          const trunk = CreateCylinder('palm', { height: 7, diameterTop: .3, diameterBottom: .55, tessellation: 6 }, scene); trunk.position.set(px, y + 3.5, pz); add(trunk, '#8a6a44');
          for (let k = 0; k < 5; k++) {
            const leaf = CreateSphere('frond', { diameter: 3.4, segments: 4 }, scene); leaf.scaling.set(1, .18, .4); leaf.rotation.y = k * 1.26;
            leaf.position.set(px + Math.sin(k * 1.26) * 1.3, y + 7, pz + Math.cos(k * 1.26) * 1.3); add(leaf, '#4c8a3a');
          }
        }
        const palace = CreateBox('palace', { width: OASIS_PALACE.width, height: 10, depth: OASIS_PALACE.depth }, scene); palace.position.set(t.x, y + 5, t.z + OASIS_PALACE.dz); add(palace, '#e0bf86'); solid(palace, PhysicsShapeType.BOX);
        const dome = CreateSphere('palace-dome', { diameter: 13, segments: 12, slice: .5 }, scene); dome.position.set(t.x, y + 10, t.z + OASIS_PALACE.dz); add(dome, '#e9b949', .1);
      } else {
        // A tower of blue ice in the square.
        const tower = at(CreateCylinder('ice-tower', { height: 24, diameterTop: 3, diameterBottom: 6.5, tessellation: 6 }, scene), centre, 12); add(tower, '#9fd0f2', .3); solid(tower, PhysicsShapeType.CYLINDER);
      }
    }
    const merged = Mesh.MergeMeshes(parts, true, true, undefined, false, true);
    if (merged) { merged.name = `town-${town.id}`; merged.isPickable = false; merged.freezeWorldMatrix(); meshes.push(merged); }
  }
  return { meshes };
}
