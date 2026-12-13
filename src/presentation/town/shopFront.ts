import type { Scene } from '@babylonjs/core/scene';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateLathe } from '@babylonjs/core/Meshes/Builders/latheBuilder';
import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';

/**
 * Ironwork and lanterns for the shops' street fronts, built in a frame where the wall is at x 0 facing +x, z runs along
 * it and y is up from the street. Every mesh goes into `into`; the caller parents and freezes them.
 */
export interface ShopFront {
  /**
   * Two wrought-iron arms out of the wall at `y`, `spread` either side of z 0, `reach` long and braced by a scroll,
   * each with a chain down to an eye on the top of a board whose top edge is at `boardTop`, `reach - .1` from the wall.
   */
  signArms(y: number, reach: number, spread: number, boardTop: number): void;
  /** A red paper lantern hung from an iron arm, `out` from the wall at z `z`, its middle at `y`. */
  lantern(z: number, y: number, out: number): void;
}

/** `wall` is how far out of x 0 the wall's face really stands: everything is moved out by it. */
export function createShopFront(scene: Scene, prefix: string, into: Mesh[], iron: PBRMaterial, brass: PBRMaterial, wall = 0): ShopFront {
  const outward = (made: () => void) => { const from = into.length; made(); for (const mesh of into.slice(from)) mesh.position.x += wall; };
  const keep = <T extends Mesh>(mesh: T, material: PBRMaterial) => { mesh.material = material; mesh.isPickable = false; into.push(mesh); return mesh; };
  /** A bar of square section `size` from one point to another. */
  const bar = (name: string, from: Vector3, to: Vector3, size: number, material: PBRMaterial) => {
    const along = to.subtract(from), length = along.length();
    const mesh = keep(CreateBox(`${prefix}-${name}`, { width: size, height: length, depth: size }, scene), material);
    mesh.position.copyFrom(from.add(to).scale(.5));
    // The box's height runs along y; turn y onto the bar.
    const axis = Vector3.Cross(Vector3.Up(), along.normalizeToNew()), angle = Math.acos(Math.min(1, Math.max(-1, along.y / length)));
    if (axis.length() > 1e-6) mesh.rotate(axis.normalize(), angle);
    return mesh;
  };
  /** An upright ring: in the x-y plane, turned `yaw` about the vertical; `long` stretches it up and down. */
  const ring = (name: string, at: Vector3, diameter: number, thickness: number, material: PBRMaterial, yaw = 0, long = 1) => {
    const mesh = keep(CreateTorus(`${prefix}-${name}`, { diameter, thickness, tessellation: 14 }, scene), material);
    // A torus lies flat; stretched along its own z and tipped up, that z becomes the vertical.
    mesh.position.copyFrom(at); mesh.scaling.z = long; mesh.rotation.set(Math.PI / 2, yaw, 0);
    return mesh;
  };
  const disc = (name: string, at: Vector3, diameter: number, height: number, material: PBRMaterial, top = diameter) => {
    const mesh = keep(CreateCylinder(`${prefix}-${name}`, { diameterTop: top, diameterBottom: diameter, height, tessellation: 18 }, scene), material);
    mesh.position.copyFrom(at);
    return mesh;
  };
  /** A wall plate with two bolt heads, where an arm is fixed. */
  const plate = (z: number, y: number, tall: number) => {
    bar('plate', new Vector3(.012, y - tall / 2, z), new Vector3(.012, y + tall / 2, z), .024, iron).scaling.z = 3.6;
    for (const dy of [-tall / 2 + .05, tall / 2 - .05]) disc('bolt', new Vector3(.03, y + dy, z), .035, .02, brass).rotation.z = Math.PI / 2;
  };
  /** An iron arm out of the wall with a diagonal brace under it that ends in a curl. */
  const arm = (z: number, y: number, reach: number, drop: number) => {
    plate(z, y - drop / 2 + .02, drop + .16);
    bar('arm', new Vector3(0, y, z), new Vector3(reach, y, z), .045, iron);
    bar('brace', new Vector3(.02, y - drop, z), new Vector3(reach * .62, y - .03, z), .03, iron);
    // The curl inside the corner, and a finial at the tip.
    ring('curl', new Vector3(reach * .3, y - drop * .42, z), drop * .5, .022, iron);
    disc('finial', new Vector3(reach + .03, y, z), .06, .06, brass).rotation.z = Math.PI / 2;
  };
  /** A chain of oval links from one height down to another, each link turned a quarter from the last. */
  const chain = (x: number, z: number, top: number, bottom: number) => {
    const count = Math.max(2, Math.round((top - bottom) / .055)), step = (top - bottom) / count;
    for (let k = 0; k < count; k++) {
      ring('link', new Vector3(x, top - step * (k + .5), z), .045, .011, brass, k % 2 ? Math.PI / 2 : 0, step / .045 * 1.3);
    }
  };

  const lanternMaterial = paperLantern(scene, prefix);
  return {
    signArms: (y, reach, spread, boardTop) => outward(() => {
      const hang = reach - .1;
      for (const z of [-spread, spread]) {
        arm(z, y, reach, .42);
        // An eye under the arm, the chain, and an eye bolt in the board's top.
        ring('eye', new Vector3(hang, y - .045, z), .055, .014, brass, Math.PI / 2);
        chain(hang, z, y - .075, boardTop + .045);
        ring('eye', new Vector3(hang, boardTop + .03, z), .055, .014, brass, Math.PI / 2);
      }
    }),
    lantern: (z, y, out) => outward(() => {
      const top = y + .25, armY = top + .32;
      arm(z, armY, out + .08, .26);
      ring('hook', new Vector3(out, armY - .05, z), .055, .013, brass, Math.PI / 2);
      chain(out, z, armY - .08, top + .07);
      // Paper body on a lathe: wide in the middle, narrowing to two black-and-gold rims.
      const profile: Vector3[] = [];
      for (let k = 0; k <= 16; k++) { const t = k / 16, a = (t - .5) * Math.PI; profile.push(new Vector3(.07 + .14 * Math.cos(a) ** .8, y + Math.sin(a) * .24, 0)); }
      const body = keep(CreateLathe(`${prefix}-lantern`, { shape: profile, tessellation: 24, sideOrientation: Mesh.DOUBLESIDE }, scene), lanternMaterial);
      body.position.set(out, 0, z);
      for (const [dy, d] of [[.245, .17], [-.245, .17]] as const) {
        disc('lantern-rim', new Vector3(out, y + dy, z), d, .03, brass);
        disc('lantern-rim', new Vector3(out, y + dy + Math.sign(dy) * .03, z), d * .8, .035, iron, d * .62);
      }
      disc('lantern-knot', new Vector3(out, top + .05, z), .03, .04, brass);
      // The tassel: a gold bead, a red cord and a fringe flaring below it.
      disc('lantern-bead', new Vector3(out, y - .3, z), .045, .05, brass, .02);
      disc('lantern-cord', new Vector3(out, y - .36, z), .015, .08, lanternMaterial);
      disc('lantern-fringe', new Vector3(out, y - .47, z), .07, .16, lanternMaterial, .025);
    }),
  };
}

/** Red paper over bamboo ribs, with gold bands near the rims; it glows a little, as if lit inside. */
function paperLantern(scene: Scene, prefix: string): PBRMaterial {
  const W = 256, H = 256, texture = new DynamicTexture(`${prefix}-lantern-paper`, { width: W, height: H }, scene, true);
  const ctx = texture.getContext() as unknown as CanvasRenderingContext2D | null;
  const material = new PBRMaterial(`${prefix}-lantern`, scene);
  material.metallic = 0; material.roughness = .75; material.environmentIntensity = .2;
  material.albedoTexture = texture; material.emissiveTexture = texture; material.emissiveColor = new Color3(.55, .3, .2);
  // No canvas outside a browser (the tests): plain paper then.
  if (!ctx) return material;
  // The lathe runs the texture's x along its profile, top to bottom, and its y round the lantern.
  const fall = ctx.createLinearGradient(0, 0, W, 0);
  fall.addColorStop(0, '#8e2219'); fall.addColorStop(.5, '#d2462f'); fall.addColorStop(1, '#8e2219');
  ctx.fillStyle = fall; ctx.fillRect(0, 0, W, H);
  // Twelve ribs round it, and a gold band near each rim.
  ctx.fillStyle = 'rgba(70,10,8,.45)';
  for (let k = 0; k < 12; k++) ctx.fillRect(0, k * H / 12 - 1.5, W, 3);
  ctx.fillStyle = '#d9b25e';
  for (const x of [.14, .86]) ctx.fillRect(x * W - 4, 0, 8, H);
  ctx.fillStyle = 'rgba(255,215,140,.6)';
  for (const x of [.14, .86]) ctx.fillRect(x * W - 1, 0, 2, H);
  texture.update(true);
  return material;
}
