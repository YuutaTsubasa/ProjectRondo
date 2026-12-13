import type { Scene } from '@babylonjs/core/scene';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateLathe } from '@babylonjs/core/Meshes/Builders/latheBuilder';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';

/** How far the arm at the top reaches out of the pole to the eye the pennant string is tied to. */
export const FLAGPOLE_REACH = .32;

/** Where a flagpole stands: x, z and the ground under it, the height the string is tied at, and the way to the string. */
export interface Flagpole { readonly x: number; readonly z: number; readonly ground: number; readonly tie: number; readonly toward: readonly [number, number] }

/**
 * A cast-iron flagpole to carry the end of a pennant string, in the street lamps' manner:
 * - a two-step stone foot;
 * - a bell-shaped iron base with mouldings;
 * - a tapering shaft banded with gold;
 * - at the top, a scroll-braced arm with a brass eye for the string;
 * - a gold ball and spike above it.
 * Its meshes are frozen where they stand.
 */
export function createFlagpole(scene: Scene, { x, z, ground, tie, toward: [dx, dz] }: Flagpole): Mesh[] {
  const made: Mesh[] = [];
  const material = (name: string, hex: string, roughness: number, metallic: number) => {
    const m = new PBRMaterial(`city-flagpole-${name}`, scene);
    m.albedoColor = Color3.FromHexString(hex).toLinearSpace(); m.roughness = roughness; m.metallic = metallic;
    return m;
  };
  const stone = material('stone', '#d9cfbd', .9, 0), iron = material('iron', '#2c3035', .45, .6), gold = material('gold', '#c39c4e', .35, .8);
  const keep = <T extends Mesh>(mesh: T, m: PBRMaterial, at: Vector3) => { mesh.material = m; mesh.position.addInPlace(at); mesh.isPickable = false; made.push(mesh); return mesh; };
  const base = new Vector3(x, ground, z), top = tie + .38 - ground, at = (h: number) => base.add(new Vector3(0, h, 0));

  // The stone foot: a broad step and a narrower one with a chamfered top.
  keep(CreateBox('city-flagpole-step', { width: .66, height: .2, depth: .66 }, scene), stone, at(.1));
  keep(CreateCylinder('city-flagpole-plinth', { diameterBottom: .58 * Math.SQRT2, diameterTop: .48 * Math.SQRT2, height: .16, tessellation: 4 }, scene), stone, at(.28)).rotation.y = Math.PI / 4;
  // The iron, turned in one profile from the plinth to the cap: bell base, a neck, then the shaft, thinning upwards.
  const h0 = .36, profile = [
    [0, 0], [.18, 0], [.18, .05], [.15, .08], [.16, .12], [.13, .2], [.1, .36], [.092, .56], [.12, .58], [.12, .64], [.088, .68],
    [.08, .74], [.068, top - h0 - .1], [.085, top - h0 - .08], [.085, top - h0 - .02], [.06, top - h0], [0, top - h0],
  ].map(([r, h]) => new Vector3(r, h, 0));
  keep(CreateLathe('city-flagpole-shaft', { shape: profile, tessellation: 20 }, scene), iron, at(h0));
  // Gold bands: on the base's moulding, a pair a third of the way up, and the collar under the arm.
  const band = (h: number, diameter: number, thickness = .028) => keep(CreateTorus('city-flagpole-band', { diameter, thickness, tessellation: 20 }, scene), gold, at(h));
  band(h0 + .61, .25, .035);
  const third = h0 + .74 + (top - h0 - .84) * .35;
  band(third, .15); band(third + .1, .15);
  band(tie - ground - .06, .155); band(tie - ground + .06, .155);

  // The arm to the string: a square bar, a brace with a curl under it, and a brass eye at its tip.
  const out = new Vector3(dx, 0, dz).normalize(), y = tie - ground, yaw = Math.atan2(dx, dz);
  // A torus stood up by rotation.x lies in the x-y plane; this turn brings its x onto the arm.
  const ringYaw = Math.atan2(-dz, dx);
  const bar = (from: Vector3, to: Vector3, size: number) => {
    const along = to.subtract(from), length = along.length();
    const mesh = keep(CreateBox('city-flagpole-arm', { width: size, height: length, depth: size }, scene), iron, base.add(from.add(to).scale(.5)));
    const axis = Vector3.Cross(Vector3.Up(), along.normalizeToNew());
    if (axis.length() > 1e-6) mesh.rotate(axis.normalize(), Math.acos(along.y / length));
  };
  bar(new Vector3(0, y + .1, 0), out.scale(FLAGPOLE_REACH - .03).add(new Vector3(0, y + .1, 0)), .036);
  bar(out.scale(.06).add(new Vector3(0, y - .22, 0)), out.scale(FLAGPOLE_REACH * .7).add(new Vector3(0, y + .085, 0)), .026);
  const curl = keep(CreateTorus('city-flagpole-curl', { diameter: .13, thickness: .018, tessellation: 14 }, scene), iron, base.add(out.scale(.13)).add(new Vector3(0, y - .03, 0)));
  curl.rotation.set(Math.PI / 2, ringYaw, 0);
  // The eye hangs under the arm's tip, round the point where the string is tied.
  const eye = keep(CreateTorus('city-flagpole-eye', { diameter: .1, thickness: .018, tessellation: 14 }, scene), gold, base.add(out.scale(FLAGPOLE_REACH)).add(new Vector3(0, y + .03, 0)));
  eye.rotation.set(Math.PI / 2, ringYaw, 0);
  keep(CreateCylinder('city-flagpole-knob', { diameter: .05, height: .05, tessellation: 12 }, scene), gold, base.add(out.scale(FLAGPOLE_REACH - .02)).add(new Vector3(0, y + .1, 0)))
    .rotation.set(Math.PI / 2, yaw, 0);

  // The finial: a cup, a ball and a spike.
  keep(CreateCylinder('city-flagpole-cup', { diameterBottom: .07, diameterTop: .13, height: .06, tessellation: 16 }, scene), gold, at(top + .03));
  keep(CreateSphere('city-flagpole-ball', { diameter: .14, segments: 12 }, scene), gold, at(top + .12));
  keep(CreateCylinder('city-flagpole-spike', { diameterBottom: .05, diameterTop: 0, height: .24, tessellation: 12 }, scene), gold, at(top + .3));

  for (const mesh of made) mesh.freezeWorldMatrix();
  return made;
}
