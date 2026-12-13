import type { Scene } from '@babylonjs/core/scene';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import type { PlanPoint } from '../../domain/city/cityPlan';
import { circle } from '../../domain/city/cityPlan';
import { prism, type Rgb, type Triangles } from './cityGeometry';

/**
 * A string of pennants across a street: its two ends, the height each is fixed at (`toY` defaults to `y`), and how far
 * the middle sags below the straight line between them.
 */
export interface Garland { readonly from: PlanPoint; readonly to: PlanPoint; readonly y: number; readonly toY?: number; readonly sag: number }

/** A pennant's top edge and length in metres, the gap between two, and the cloth's grid. */
const WIDE = .5, LONG = .6, GAP = .16, COLUMNS = 2, ROWS = 5;
/** The cord's radius and sides, and how many pieces it is drawn in between two pennants. */
const CORD = .013, CORD_SIDES = 6;
/** The atlas: three pennants side by side, each CELL wide and TALL high, and below them a strip of twisted cord. */
const CELL = 256, TALL = Math.round(CELL * LONG / WIDE), STRIP = 32, DESIGNS = 3;

type V3 = [number, number, number];

/**
 * Strings of pennants over the streets: three cloth designs (royal blue with a gold border and the crown star, cream
 * with a blue border and a gold diamond, gold with a blue border and a white star) in turn, each sewn over a twisted
 * cord with a stitched hem. The cord hangs in a curve between brass rings on small iron brackets. One mesh, moved on the
 * CPU: each pennant swings about the cord in a breeze that runs along the string, and ripples more towards its tip.
 */
export function createBunting(scene: Scene, into: Triangles, garlands: readonly Garland[], iron: Rgb, brass: Rgb): Mesh {
  const positions: number[] = [], normals: number[] = [], uvs: number[] = [], indices: number[] = [];
  /** Per pennant: where its top corners hang on the cord, the horizontal across the cord, its first vertex and a phase. */
  const pennants: { a: V3; b: V3; across: V3; first: number; phase: number }[] = [];

  for (const [g, { from: [ax, az], to: [bx, bz], y, toY = y, sag }] of garlands.entries()) {
    const length = Math.hypot(bx - ax, bz - az), across: V3 = [-(bz - az) / length, 0, (bx - ax) / length];
    const at = (t: number): V3 => [ax + (bx - ax) * t, y + (toY - y) * t - 4 * sag * t * (1 - t), az + (bz - az) * t];
    // The cord, as a twisted tube in short pieces.
    const pieces = Math.ceil(length / .25);
    for (let k = 0; k <= pieces; k++) {
      const p = at(k / pieces);
      for (let s = 0; s <= CORD_SIDES; s++) {
        const a = s / CORD_SIDES * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a);
        const n: V3 = [across[0] * c, sn, across[2] * c];
        positions.push(p[0] + n[0] * CORD, p[1] + n[1] * CORD, p[2] + n[2] * CORD); normals.push(...n);
        // About one twist of the strip per piece; the texture wraps along it.
        uvs.push(k * .02, (STRIP * (s / CORD_SIDES)) / (TALL + STRIP));
      }
    }
    const base = positions.length / 3 - (pieces + 1) * (CORD_SIDES + 1);
    for (let k = 0; k < pieces; k++) for (let s = 0; s < CORD_SIDES; s++) {
      const i = base + k * (CORD_SIDES + 1) + s, j = i + CORD_SIDES + 1;
      indices.push(i, j, i + 1, i + 1, j, j + 1);
    }
    // A brass ring and an iron bracket at each end, where the cord is tied to the wall.
    for (const [ex, ez, ey] of [[ax, az, y], [bx, bz, toY]] as const) {
      prism(into, circle(ex, ez, .045, 10), ey - .035, ey + .035, brass, brass);
      prism(into, circle(ex, ez, .02, 6), ey - .2, ey + .06, iron, iron);
    }
    // The pennants, evenly along it with a margin at each end.
    const count = Math.floor((length - .5) / (WIDE + GAP)), start = (length - count * (WIDE + GAP) + GAP) / 2;
    for (let i = 0; i < count; i++) {
      const t0 = (start + i * (WIDE + GAP)) / length, t1 = t0 + WIDE / length, design = (i + g) % DESIGNS;
      const first = positions.length / 3;
      pennants.push({ a: at(t0), b: at(t1), across, first, phase: g * 1.7 + (t0 * length) * .45 });
      for (let r = 0; r <= ROWS; r++) for (let c = 0; c <= COLUMNS; c++) {
        positions.push(0, 0, 0); normals.push(...across);
        uvs.push((design + c / COLUMNS) / DESIGNS, 1 - r / ROWS * TALL / (TALL + STRIP));
      }
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLUMNS; c++) {
        const p = first + r * (COLUMNS + 1) + c, q = p + COLUMNS + 1;
        indices.push(p, q, p + 1, p + 1, q, q + 1);
      }
    }
  }

  const pos = new Float32Array(positions), nor = new Float32Array(normals);
  const flutter = (time: number) => {
    for (const { a, b, across, first, phase } of pennants) {
      // The breeze arrives along the string; each pennant swings about the cord, its lower part lagging behind.
      const swing = .28 * Math.sin(time * 1.3 - phase) + .12 * Math.sin(time * 2.9 - phase * 1.6) + .1;
      for (let c = 0; c <= COLUMNS; c++) {
        const u = c / COLUMNS;
        let x = a[0] + (b[0] - a[0]) * u, y = a[1] + (b[1] - a[1]) * u - CORD * .6, z = a[2] + (b[2] - a[2]) * u;
        for (let r = 0; r <= ROWS; r++) {
          const v = r / ROWS, angle = swing * (.35 + .65 * v) + .14 * v * Math.sin(time * 5.2 - phase * 2 - v * 3.5 + u * 2.2);
          const down = Math.cos(angle), out = Math.sin(angle), i = (first + r * (COLUMNS + 1) + c) * 3;
          if (r > 0) { const step = LONG / ROWS; x += across[0] * out * step; y -= down * step; z += across[2] * out * step; }
          pos[i] = x; pos[i + 1] = y; pos[i + 2] = z;
          // The cloth's face turns with it: across the street when hanging, upwards as it lifts.
          nor[i] = across[0] * down; nor[i + 1] = out; nor[i + 2] = across[2] * down;
        }
      }
    }
  };
  flutter(0);
  const mesh = new Mesh('city-bunting', scene), data = new VertexData();
  data.positions = pos; data.normals = nor; data.uvs = uvs; data.indices = indices;
  data.applyToMesh(mesh, true);
  mesh.material = buntingMaterial(scene);
  mesh.isPickable = false; mesh.alwaysSelectAsActiveMesh = true;
  let time = 0;
  scene.onBeforeRenderObservable.add(() => {
    time += Math.min(.05, scene.getEngine().getDeltaTime() / 1000);
    flutter(time); mesh.updateVerticesData('position', pos, false, false); mesh.updateVerticesData('normal', nor, false, false);
  });
  return mesh;
}

function buntingMaterial(scene: Scene): PBRMaterial {
  const texture = new DynamicTexture('city-bunting-cloth', { width: CELL * DESIGNS, height: TALL + STRIP }, scene, true);
  paint(texture.getContext() as unknown as CanvasRenderingContext2D);
  texture.update(true); texture.hasAlpha = true;
  const material = new PBRMaterial('city-bunting', scene);
  material.albedoTexture = texture; material.useAlphaFromAlbedoTexture = true;
  material.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHATEST; material.alphaCutOff = .5;
  material.metallic = 0; material.roughness = .85; material.environmentIntensity = .3;
  material.backFaceCulling = false; material.twoSidedLighting = true;
  return material;
}

/** Rondo's crown star, as on the wall banners, in a 48-unit box. */
const STAR = 'M24 0 27 17 35 9 31 21 48 24 31 27 39 39 27 31 24 48 21 31 9 39 17 27 0 24 17 21 13 9 21 17Z';

function paint(ctx: CanvasRenderingContext2D): void {
  const GOLD = '#d2ab5c', GOLD_DARK = '#9a7432', BLUE = '#2f5f9e', BLUE_DARK = '#1f4274', CREAM = '#f1ead9';
  ctx.clearRect(0, 0, CELL * DESIGNS, TALL + STRIP);
  const designs: { body: [string, string]; border: string; hairline: string; hem: string }[] = [
    { body: ['#2a5590', BLUE], border: GOLD, hairline: CREAM, hem: BLUE_DARK },
    { body: ['#e6dcc6', CREAM], border: BLUE, hairline: GOLD, hem: '#d3c6aa' },
    { body: ['#c49a48', GOLD], border: BLUE, hairline: CREAM, hem: GOLD_DARK },
  ];
  const diamond = (x: number, y: number, w: number, h: number) => { ctx.beginPath(); ctx.moveTo(x, y - h); ctx.lineTo(x + w, y); ctx.lineTo(x, y + h); ctx.lineTo(x - w, y); ctx.closePath(); ctx.fill(); };
  designs.forEach(({ body, border, hairline, hem }, d) => {
    const left = d * CELL, mid = left + CELL / 2, tip = TALL - 14;
    const shape = (inset: number) => { ctx.beginPath(); ctx.moveTo(left + 6 + inset * 1.6, inset * .6); ctx.lineTo(left + CELL - 6 - inset * 1.6, inset * .6); ctx.lineTo(mid, tip - inset * 2.2); ctx.closePath(); };
    // Cloth, lit a little from the middle, with a faint weave.
    shape(0);
    const fall = ctx.createLinearGradient(left, 0, left + CELL, 0);
    fall.addColorStop(0, body[0]); fall.addColorStop(.5, body[1]); fall.addColorStop(1, body[0]);
    ctx.fillStyle = fall; ctx.fill();
    ctx.save(); ctx.clip();
    ctx.globalAlpha = .08; ctx.fillStyle = '#ffffff';
    for (let y = 0; y < TALL; y += 4) ctx.fillRect(left, y, CELL, 1);
    ctx.globalAlpha = 1;
    // The hem folded over the cord, with a stitched line under it.
    ctx.fillStyle = hem; ctx.fillRect(left, 0, CELL, 22);
    ctx.strokeStyle = hairline; ctx.lineWidth = 2; ctx.setLineDash([6, 5]);
    ctx.beginPath(); ctx.moveTo(left, 28); ctx.lineTo(left + CELL, 28); ctx.stroke(); ctx.setLineDash([]);
    ctx.restore();
    // Border, then a hairline inside it.
    ctx.lineJoin = 'miter';
    shape(9); ctx.strokeStyle = border; ctx.lineWidth = 10; ctx.stroke();
    shape(18); ctx.strokeStyle = hairline; ctx.lineWidth = 2; ctx.stroke();
    // The emblem.
    const cy = TALL * .36;
    if (d === 1) {
      ctx.fillStyle = GOLD; diamond(mid, cy, 26, 36);
      ctx.fillStyle = BLUE; diamond(mid, cy, 11, 16);
    } else {
      ctx.save(); ctx.translate(mid - 30, cy - 30); ctx.scale(60 / 48, 60 / 48);
      ctx.fillStyle = d === 0 ? GOLD : CREAM; ctx.fill(new Path2D(STAR));
      ctx.lineWidth = 1; ctx.strokeStyle = d === 0 ? GOLD_DARK : BLUE_DARK; ctx.stroke(new Path2D(STAR));
      ctx.restore();
    }
    // A gold bead at the tip.
    ctx.fillStyle = d === 2 ? BLUE : GOLD; diamond(mid, tip - 4, 9, 11);
  });
  // The cord: hemp, twisted.
  const y0 = TALL;
  ctx.fillStyle = '#cdb88e'; ctx.fillRect(0, y0, CELL * DESIGNS, STRIP);
  ctx.strokeStyle = '#8f7650'; ctx.lineWidth = 4;
  for (let x = -STRIP; x < CELL * DESIGNS; x += 14) { ctx.beginPath(); ctx.moveTo(x, y0 + STRIP); ctx.lineTo(x + STRIP, y0); ctx.stroke(); }
}
