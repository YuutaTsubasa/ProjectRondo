import type { Scene } from '@babylonjs/core/scene';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Constants } from '@babylonjs/core/Engines/constants';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder';

/** The clouds' dome is 1,260 m out: the stars and the moon hang between it and the sky. */
const FAR = 1300, STARS = 2600;
/** Where the moon hangs: over the sea, to the right of the harbour's fireworks. */
export const MOON = new Vector3(-.82, .30, -.42).normalize();

function moonTexture(scene: Scene): DynamicTexture {
  const size = 256, texture = new DynamicTexture('moon', { width: size, height: size }, scene, true), ctx = texture.getContext(), mid = size / 2, r = size * .2;
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, size, size);
  const halo = ctx.createRadialGradient(mid, mid, r * .9, mid, mid, mid);
  for (const [at, colour] of [[0, '#46567e'], [.18, '#232d4a'], [.5, '#0b0f1c'], [1, '#000']] as const) halo.addColorStop(at, colour);
  ctx.fillStyle = halo; ctx.fillRect(0, 0, size, size);
  ctx.beginPath(); ctx.arc(mid, mid, r, 0, Math.PI * 2); ctx.fillStyle = '#e6e2d2'; ctx.fill();
  // A few pale seas.
  for (const [x, y, d] of [[-.32, -.28, .3], [.18, -.38, .2], [-.1, .2, .36], [.42, .16, .22], [.1, .56, .16]]) { ctx.beginPath(); ctx.arc(mid + x * r, mid + y * r, d * r, 0, Math.PI * 2); ctx.fillStyle = 'rgba(160,166,186,.34)'; ctx.fill(); }
  texture.update();
  return texture;
}

/** Stars over the whole sky and the moon over the sea. `show` takes 0 (gone) to 1. */
export function createStarDome(scene: Scene): { show(amount: number): void } {
  const glow = (name: string) => {
    const material = new StandardMaterial(name, scene);
    material.disableLighting = true; material.diffuseColor = Color3.Black(); material.specularColor = Color3.Black(); material.fogEnabled = false; material.backFaceCulling = false;
    material.alphaMode = Constants.ALPHA_ADD; material.alpha = .999; material.disableDepthWrite = true;
    return material;
  };
  // Three sheets that twinkle out of step; brighter stars are bigger, and there are few of them.
  const sheets = [0, 1, 2].map(sheet => {
    const data = new VertexData(), positions: number[] = [], indices: number[] = [], colors: number[] = [];
    for (let i = sheet; i < STARS; i += 3) {
      const r = (k: number) => { const v = Math.sin(i * 91.7 + k * 47.3) * 43758.5453; return v - Math.floor(v); };
      const up = .02 + .98 * r(1), round = r(2) * Math.PI * 2, flat = Math.sqrt(1 - up * up), at = new Vector3(Math.cos(round) * flat, up, Math.sin(round) * flat);
      const big = r(3) ** 9, half = (1 + big * 2.2) * FAR / 1000, across = Vector3.Cross(at, Math.abs(at.y) > .95 ? Vector3.Right() : Vector3.Up()).normalize(), over = Vector3.Cross(across, at), first = positions.length / 3;
      // Thinner towards the horizon, where the air is thick.
      const light = (.4 + .6 * r(4) + big) * Math.min(1, up * 5), tint = r(5), rgb = tint < .2 ? [1, .82, .64] : tint > .7 ? [.72, .84, 1] : [1, 1, 1];
      for (const [a, b] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) { const p = at.scale(FAR).addInPlace(across.scale(a * half)).addInPlace(over.scale(b * half)); positions.push(p.x, p.y, p.z); colors.push(...rgb.map(c => Math.min(1, c * light)), 1); }
      indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
    }
    Object.assign(data, { positions, indices, colors });
    const mesh = new Mesh(`stars-${sheet}`, scene), material = glow(`stars-${sheet}`); data.applyToMesh(mesh); mesh.material = material;
    return { mesh, material };
  });
  const moon = CreatePlane('moon', { size: 210, sideOrientation: Mesh.DOUBLESIDE }, scene), moonMaterial = glow('moon'); moonMaterial.emissiveTexture = moonTexture(scene); moon.material = moonMaterial;
  moon.setPivotMatrix(moon.getPivotMatrix(), false); moon.position = MOON.scale(FAR * .98); moon.lookAt(Vector3.Zero());
  const all = [...sheets.map(s => s.mesh), moon];
  // Drawn after the sky and before the clouds, whose alphaIndex is 0.
  for (const mesh of all) { mesh.isPickable = false; mesh.infiniteDistance = true; mesh.alphaIndex = -1; mesh.alwaysSelectAsActiveMesh = true; mesh.setEnabled(false); }
  let shown = 0, seconds = 0;
  scene.onBeforeRenderObservable.add(() => {
    if (!shown) return;
    seconds += Math.min(.05, scene.getEngine().getDeltaTime() / 1000);
    sheets.forEach(({ material }, i) => material.emissiveColor.setAll(shown * (.82 + .18 * Math.sin(seconds * (.9 + i * .37) + i * 2.1))));
  });
  return { show(amount) { shown = amount; for (const mesh of all) mesh.setEnabled(amount > .01); moonMaterial.emissiveTexture!.level = Math.max(0, amount * 1.2 - .2) * .8; } };
}
