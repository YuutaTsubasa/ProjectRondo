import type { Scene } from '@babylonjs/core/scene';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { circle } from '../../domain/city/cityPlan';
import { prism, type Rgb, type Triangles } from './cityGeometry';

/** One banner hung flat on a wall: the middle of its rod, and the way the wall faces (+1 is +Z, -1 is -Z). */
export interface Hanging { readonly x: number; readonly z: number; readonly top: number; readonly facing: 1 | -1 }

/** Cloth size in metres, and its grid. The two tails hang `TAIL` below the notch. */
const WIDTH = 1.36, LENGTH = 3.5, TAIL = .55, COLUMNS = 6, ROWS = 16;
/** How far the cloth and the rod stand off the wall face. */
const CLOTH_OFF = .05, ROD_OFF = .11;

/**
 * The city's wall banners: royal-blue cloth with a gold border, the crown star of Rondo's emblem and a swallowtail
 * hem with gold tassels, each hung from an iron rod with gold finials on two brackets. The cloth is one mesh for all of
 * them, moved on the CPU every frame: it can only billow away from the wall, more towards the hem, in a slow breeze
 * that reaches each banner at its own time.
 */
export function createWallBanners(scene: Scene, into: Triangles, hangings: readonly Hanging[], iron: Rgb, gold: Rgb): Mesh {
  // Rod, finials and brackets are part of the city's plain props.
  for (const { x, z, top, facing } of hangings) {
    const rod = z + facing * ROD_OFF, half = WIDTH / 2 + .1;
    prism(into, [[x - half, rod - .025], [x + half, rod - .025], [x + half, rod + .025], [x - half, rod + .025]], top - .025, top + .025, iron, iron);
    for (const side of [-1, 1]) {
      prism(into, circle(x + side * (half + .05), rod, .055, 8), top - .055, top + .055, gold, gold);
      prism(into, circle(x + side * (half + .12), rod, .025, 6), top + .04, top + .1, gold, gold);
      const bx = x + side * (WIDTH / 2 - .12);
      // An arm from the wall to the rod, on a small plate fixed to the wall.
      const box = (z0: number, z1: number, from: number, to: number, half: number) => prism(into, [[bx - half, Math.min(z0, z1)], [bx + half, Math.min(z0, z1)], [bx + half, Math.max(z0, z1)], [bx - half, Math.max(z0, z1)]], from, to, iron, iron);
      box(z, rod, top - .02, top + .03, .03);
      box(z - .012 * facing, z + .02 * facing, top - .14, top + .08, .045);
    }
  }

  // The cloth: a grid per banner, u across, v down from the rod.
  const per = (COLUMNS + 1) * (ROWS + 1), positions = new Float32Array(hangings.length * per * 3), normals: number[] = [], uvs: number[] = [], indices: number[] = [];
  hangings.forEach(({ facing }, b) => {
    for (let r = 0; r <= ROWS; r++) for (let c = 0; c <= COLUMNS; c++) {
      // Facing -Z the banner is seen from behind its own +X, so its texture runs the other way.
      uvs.push(facing > 0 ? c / COLUMNS : 1 - c / COLUMNS, 1 - r / ROWS);
      normals.push(0, 0, facing);
    }
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLUMNS; c++) {
      const a = b * per + r * (COLUMNS + 1) + c, d = a + COLUMNS + 1;
      if (facing > 0) indices.push(a, d, a + 1, a + 1, d, d + 1); else indices.push(a, a + 1, d, a + 1, d + 1, d);
    }
  });
  const sway = (time: number) => hangings.forEach(({ x, z, top, facing }, b) => {
    const phase = x * .37 + b * 1.9;
    for (let r = 0; r <= ROWS; r++) {
      const v = r / ROWS, hang = v ** 1.4, gust = .5 + .5 * Math.sin(time * .9 + phase) * Math.sin(time * .37 + phase * .5);
      for (let c = 0; c <= COLUMNS; c++) {
        const u = c / COLUMNS, i = (b * per + r * (COLUMNS + 1) + c) * 3;
        const ripple = Math.sin(time * 2.1 + phase - v * 3.2 + u * 2.4) * .5 + .5;
        positions[i] = x + (u - .5) * WIDTH + Math.sin(time * .8 + phase - v * 1.5) * .045 * hang;
        positions[i + 1] = top - .06 - v * (LENGTH + TAIL) + hang * gust * .05;
        positions[i + 2] = z + facing * (CLOTH_OFF + hang * (.05 + .2 * gust) * (.55 + .45 * ripple));
      }
    }
  });
  sway(0);
  const cloth = new Mesh('city-wall-banners', scene), data = new VertexData();
  data.positions = positions; data.normals = normals; data.uvs = uvs; data.indices = indices;
  data.applyToMesh(cloth, true);
  cloth.material = bannerMaterial(scene);
  cloth.isPickable = false; cloth.alwaysSelectAsActiveMesh = true;

  let time = 0;
  scene.onBeforeRenderObservable.add(() => {
    time += Math.min(.05, scene.getEngine().getDeltaTime() / 1000);
    sway(time); cloth.updateVerticesData('position', positions, false, false);
  });
  return cloth;
}

/** Canvas size of the cloth: the hem's notch is at NOTCH of the height, the tails reach the bottom. */
const W = 256, H = Math.round(W * (LENGTH + TAIL) / WIDTH), NOTCH = LENGTH / (LENGTH + TAIL);

/** How large the cloth hangs, its tails included, when nothing stirs it. */
export const BANNER_SIZE = { width: WIDTH, length: LENGTH + TAIL } as const;
/** The cloth's shades, at its edges and down its middle. */
const BLUE_CLOTH = ['#244c86', '#2f5f9e'] as const;
export function bannerMaterial(scene: Scene, name = 'city-banner', cloth: readonly [string, string] = BLUE_CLOTH): PBRMaterial {
  const texture = new DynamicTexture(`${name}-cloth`, { width: W, height: H }, scene, true);
  paint(texture.getContext() as unknown as CanvasRenderingContext2D, cloth);
  texture.update(true); texture.hasAlpha = true;
  const material = new PBRMaterial(name, scene);
  material.albedoTexture = texture; material.useAlphaFromAlbedoTexture = true;
  material.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHATEST; material.alphaCutOff = .5;
  material.metallic = 0; material.roughness = .86; material.environmentIntensity = .3; material.backFaceCulling = false;
  return material;
}

/** The cloth's outline: straight sides and a swallowtail hem. */
function outline(ctx: CanvasRenderingContext2D, inset: number): void {
  const notch = H * NOTCH;
  ctx.beginPath();
  ctx.moveTo(inset, inset); ctx.lineTo(W - inset, inset); ctx.lineTo(W - inset, H - inset * 1.6);
  ctx.lineTo(W / 2, notch - inset * .2); ctx.lineTo(inset, H - inset * 1.6); ctx.closePath();
}

/** Rondo's crown star, the emblem on the menu's dialogs, in a 48-unit box. */
const STAR = 'M24 0 27 17 35 9 31 21 48 24 31 27 39 39 27 31 24 48 21 31 9 39 17 27 0 24 17 21 13 9 21 17Z';

function paint(ctx: CanvasRenderingContext2D, [edge, middle]: readonly [string, string]): void {
  const GOLD = '#d2ab5c', GOLD_DARK = '#9a7432';
  ctx.clearRect(0, 0, W, H);
  // Cloth: one colour with a soft fall of light and a faint vertical weave.
  outline(ctx, 0);
  const fall = ctx.createLinearGradient(0, 0, W, 0);
  fall.addColorStop(0, edge); fall.addColorStop(.5, middle); fall.addColorStop(1, edge);
  ctx.fillStyle = fall; ctx.fill();
  ctx.save(); ctx.clip();
  ctx.globalAlpha = .07; ctx.fillStyle = '#ffffff';
  for (let x = 0; x < W; x += 4) ctx.fillRect(x, 0, 1, H);
  ctx.globalAlpha = 1;
  // The rod pocket: a gold band with a stitched line.
  ctx.fillStyle = GOLD; ctx.fillRect(0, 0, W, 30);
  ctx.fillStyle = GOLD_DARK; ctx.fillRect(0, 30, W, 3);
  ctx.strokeStyle = '#f3dca0'; ctx.lineWidth = 1.5; ctx.setLineDash([5, 4]);
  ctx.beginPath(); ctx.moveTo(0, 20); ctx.lineTo(W, 20); ctx.stroke(); ctx.setLineDash([]);
  ctx.restore();
  // Border: gold, then a white hairline inside it.
  ctx.lineJoin = 'miter';
  outline(ctx, 7); ctx.strokeStyle = GOLD; ctx.lineWidth = 9; ctx.stroke();
  outline(ctx, 15); ctx.strokeStyle = '#f4efe2'; ctx.lineWidth = 2; ctx.stroke();
  // The emblem: a gold ring with the crown star, a white core and four small diamonds round it.
  const cx = W / 2, cy = H * .3, r = W * .3;
  ctx.strokeStyle = GOLD; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(cx, cy, r - 8, 0, Math.PI * 2); ctx.stroke();
  ctx.save(); ctx.translate(cx - r * .82, cy - r * .82); ctx.scale(r * 1.64 / 48, r * 1.64 / 48);
  const star = new Path2D(STAR);
  ctx.fillStyle = GOLD; ctx.fill(star);
  ctx.lineWidth = .8; ctx.strokeStyle = GOLD_DARK; ctx.stroke(star);
  ctx.fillStyle = '#f4efe2'; ctx.fill(new Path2D('m24 15 3 6 6 3-6 3-3 6-3-6-6-3 6-3Z'));
  ctx.restore();
  const diamond = (x: number, y: number, s: number) => { ctx.beginPath(); ctx.moveTo(x, y - s); ctx.lineTo(x + s, y); ctx.lineTo(x, y + s); ctx.lineTo(x - s, y); ctx.closePath(); ctx.fill(); };
  ctx.fillStyle = GOLD;
  for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) diamond(cx + dx * (r + 14), cy + dy * (r + 14), 6);
  // Below it, a rule of diamonds and two gold chevrons pointing down the cloth.
  const rule = cy + r + 52;
  ctx.fillRect(W * .2, rule, W * .6, 3); diamond(cx, rule + 1.5, 8);
  ctx.strokeStyle = GOLD; ctx.lineWidth = 6; ctx.lineJoin = 'round';
  for (const y of [H * NOTCH * .78, H * NOTCH * .78 + 26]) { ctx.beginPath(); ctx.moveTo(W * .26, y); ctx.lineTo(cx, y + 30); ctx.lineTo(W * .74, y); ctx.stroke(); }
  // Tassels at the two tips.
  for (const tip of [16, W - 16]) {
    ctx.fillStyle = GOLD; diamond(tip, H - 30, 9);
    ctx.fillStyle = GOLD_DARK;
    for (let k = -2; k <= 2; k++) ctx.fillRect(tip + k * 3 - 1, H - 24, 2, 22);
  }
}
