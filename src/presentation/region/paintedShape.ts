import type { Scene } from '@babylonjs/core/scene';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Material } from '@babylonjs/core/Materials/material';
import { rng } from '../../domain/math/rng';
import type { Rgb } from './groundPaint';

export type Point = readonly [x: number, y: number, z: number];
export const blend = (a: Rgb, b: Rgb, t: number): Rgb => { const k = Math.max(0, Math.min(1, t)); return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; };
const unit = (x: number, y: number, z: number): Point => { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };

/**
 * A plant or a stone put together out of simple parts that carry their own colours, so that a whole land's worth
 * of them is one material. Both sides of every face are drawn: which way a part is wound does not matter.
 */
export class PaintedShape {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly colors: number[] = [];
  private readonly indices: number[] = [];
  private readonly random: () => number;
  constructor(seed = 1) { this.random = rng(seed); }

  private point([x, y, z]: Point, [nx, ny, nz]: Point, [r, g, b]: Rgb): number { this.positions.push(x, y, z); this.normals.push(nx, ny, nz); this.colors.push(r, g, b, 1); return this.positions.length / 3 - 1; }

  /** A tapering stem, from its foot to its top. */
  stem(from: Point, to: Point, wide: number, narrow: number, sides: number, low: Rgb, high: Rgb): this {
    const first = this.positions.length / 3;
    for (const [at, r, color] of [[from, wide, low], [to, narrow, high]] as const) for (let i = 0; i < sides; i++) { const a = i / sides * Math.PI * 2; this.point([at[0] + Math.cos(a) * r, at[1], at[2] + Math.sin(a) * r], [Math.cos(a), 0, Math.sin(a)], color); }
    for (let i = 0; i < sides; i++) { const j = (i + 1) % sides; this.indices.push(first + i, first + j, first + sides + i, first + j, first + sides + j, first + sides + i); }
    return this;
  }

  /** A lumpy ball. `paint` colours it by how far up it a point is, from 0 to 1. */
  ball(middle: Point, size: Point, rings: number, sides: number, lumps: number, paint: (up: number) => Rgb): this {
    const first = this.positions.length / 3, phase = this.random() * 9;
    for (let r = 0; r <= rings; r++) for (let i = 0; i <= sides; i++) {
      const polar = r / rings * Math.PI, a = i / sides * Math.PI * 2, n: Point = [Math.sin(polar) * Math.cos(a), Math.cos(polar), Math.sin(polar) * Math.sin(a)];
      const k = 1 + lumps * (Math.sin(n[0] * 4.1 + n[1] * 2.6 + phase) + Math.sin(n[2] * 4.7 - n[1] * 3.3 + phase * 2));
      this.point([middle[0] + n[0] * size[0] * k, middle[1] + n[1] * size[1] * k, middle[2] + n[2] * size[2] * k], unit(n[0] / size[0], n[1] / size[1], n[2] / size[2]), paint((n[1] + 1) / 2));
    }
    const row = sides + 1;
    for (let r = 0; r < rings; r++) for (let i = 0; i < sides; i++) { const a = first + r * row + i; if (r > 0) this.indices.push(a, a + 1, a + row); if (r < rings - 1) this.indices.push(a + 1, a + row + 1, a + row); }
    return this;
  }

  /** Sprays of leaves standing out from a ball, lit as the ball they grow on: they break up its outline. */
  leaves(middle: Point, size: Point, count: number, length: number, paint: (up: number) => Rgb): this {
    for (let k = 0; k < count; k++) {
      // Even over the ball, by the golden angle; none right underneath.
      const up = 1 - 1.75 * (k + .5) / count, a = k * 2.39996, flat = Math.sqrt(1 - up * up), n: Point = [flat * Math.cos(a), up, flat * Math.sin(a)];
      const at: Point = [middle[0] + n[0] * size[0], middle[1] + n[1] * size[1], middle[2] + n[2] * size[2]];
      const turn = this.random() * 6.3, side = unit(-n[2] + .01, .4 * Math.cos(turn), n[0]), l = length * (.7 + this.random() * .6), w = l * .36;
      const out = unit(n[0] * .75 + side[0] * Math.sin(turn) * .9, n[1] * .6 + Math.cos(turn) * .75, n[2] * .75 + side[2] * Math.sin(turn) * .9), across = unit(out[1] * side[2] - out[2] * side[1], out[2] * side[0] - out[0] * side[2], out[0] * side[1] - out[1] * side[0]);
      const light = paint((n[1] + 1) / 2 + .1 + (this.random() - .5) * .3), dark = blend(light, [light[0] * .72, light[1] * .78, light[2] * .8], 1), normal = unit(n[0], n[1] + .3, n[2]);
      const corner = (s: number, f: number, c: Rgb) => this.point([at[0] + out[0] * l * f + across[0] * w * s, at[1] + out[1] * l * f + across[1] * w * s, at[2] + out[2] * l * f + across[2] * w * s], normal, c);
      const foot = corner(0, -.25, dark), left = corner(-1, .4, light), tip = corner(0, 1, light), right = corner(1, .4, light);
      this.indices.push(foot, left, tip, foot, tip, right);
    }
    return this;
  }

  /** A skirt of drooping boughs round a trunk: a cone whose rim goes in and out. */
  skirt(y: number, radius: number, high: number, boughs: number, low: Rgb, high_: Rgb, jag = .3): this {
    const turn = this.random() * 6.3, slope = unit(high, radius, 0);
    for (let i = 0; i < boughs * 2; i++) {
      const at = (j: number): Point => { const a = turn + j / (boughs * 2) * Math.PI * 2, out = j % 2 === 0; const r = radius * (out ? 1 : 1 - jag); return [Math.cos(a) * r, y - (out ? high * .16 : 0), Math.sin(a) * r]; };
      const a = at(i), b = at(i + 1), mid = turn + (i + .5) / (boughs * 2) * Math.PI * 2, n: Point = [Math.cos(mid) * slope[0], slope[1], Math.sin(mid) * slope[0]];
      const p = this.point([0, y + high, 0], [n[0] * .5, .85, n[2] * .5], high_), q = this.point(a, n, i % 2 === 0 ? blend(low, high_, .35) : low), r = this.point(b, n, i % 2 === 1 ? blend(low, high_, .35) : low);
      this.indices.push(p, q, r);
    }
    return this;
  }

  /** One blade or frond, bending over as it goes. */
  blade(foot: Point, turn: number, lean: number, length: number, width: number, low: Rgb, high: Rgb, steps = 2): this {
    const first = this.positions.length / 3, ox = Math.cos(turn), oz = Math.sin(turn);
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, w = width / 2 * (i === steps ? 0 : Math.sin((t * .8 + .2) * Math.PI) + .15), out = lean * length * t * t, y = length * t * (1 - lean * t * .45), color = blend(low, high, t);
      for (const s of i === steps ? [0] : [-1, 1]) this.point([foot[0] + ox * out - oz * w * s, foot[1] + y, foot[2] + oz * out + ox * w * s], [ox * .25, .95, oz * .25], color);
    }
    for (let i = 0; i < steps; i++) { const a = first + i * 2; if (i === steps - 1) this.indices.push(a, a + 1, a + 2); else this.indices.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
    return this;
  }

  /** A many-sided prism with flat, sharp-edged faces, straight up or leaning; `point` is how much of its height is its tip. */
  prism(foot: Point, top: Point, radius: number, sides: number, tip: number, low: Rgb, high: Rgb, cap: Rgb = high): this {
    const turn = this.random() * 6.3, along = (t: number): Point => [foot[0] + (top[0] - foot[0]) * t, foot[1] + (top[1] - foot[1]) * t, foot[2] + (top[2] - foot[2]) * t], rim = (i: number, t: number): Point => { const a = turn + i / sides * Math.PI * 2, c = along(t); return [c[0] + Math.cos(a) * radius, c[1], c[2] + Math.sin(a) * radius]; };
    for (let i = 0; i < sides; i++) {
      const mid = turn + (i + .5) / sides * Math.PI * 2, n: Point = [Math.cos(mid), .08, Math.sin(mid)], shade = .86 + .28 * this.random(), tint = (c: Rgb): Rgb => [c[0] * shade, c[1] * shade, c[2] * shade];
      const a = this.point(rim(i, 0), n, tint(low)), b = this.point(rim(i + 1, 0), n, tint(low)), c = this.point(rim(i, 1 - tip), n, tint(high)), d = this.point(rim(i + 1, 1 - tip), n, tint(high));
      this.indices.push(a, b, c, b, d, c);
      const over: Point = tip > 0 ? unit(n[0], .6, n[2]) : [0, 1, 0], e = this.point(rim(i, 1 - tip), over, tint(cap)), f = this.point(rim(i + 1, 1 - tip), over, tint(cap)), g = this.point(along(1), over, cap);
      this.indices.push(e, f, g);
    }
    return this;
  }

  /** The shape as a mesh that is only a pattern for others: it is not drawn itself. */
  build(scene: Scene, name: string, material: Material): Mesh {
    const mesh = new Mesh(name, scene), data = new VertexData();
    data.positions = new Float32Array(this.positions); data.normals = new Float32Array(this.normals); data.colors = new Float32Array(this.colors); data.indices = this.indices;
    data.applyToMesh(mesh); mesh.useVertexColors = true; mesh.hasVertexAlpha = false; mesh.material = material; mesh.isVisible = false; mesh.isPickable = false;
    return mesh;
  }
}
