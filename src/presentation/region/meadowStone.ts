import type { Scene } from '@babylonjs/core/scene';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { rng } from '../../domain/math/rng';

type P3 = readonly [number, number, number];
const clamp = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a: P3, b: P3, t: number): P3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const unit = ([x, y, z]: P3): P3 => { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };

const WARM: P3 = [.80, .73, .61], COOL: P3 = [.62, .63, .63], WORN: P3 = [.97, .93, .84], DEEP: P3 = [.40, .41, .44], MOSS: P3 = [.44, .63, .24], FRESH: P3 = [.62, .77, .32];
const STONE_SHADE = new Color3(.34, .4, .48);

const hash = (x: number, y: number, z: number) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1440662683); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** Smooth noise from 0 to 1; asked a million times while the level loads, so it makes no garbage. */
function noise(x: number, y: number, z: number): number {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
  let u = x - i, v = y - j, w = z - k; u *= u * (3 - 2 * u); v *= v * (3 - 2 * v); w *= w * (3 - 2 * w);
  const row = (b: number, c: number) => { const a = hash(i, b, c); return a + (hash(i + 1, b, c) - a) * u; };
  const near = row(j, k) + (row(j + 1, k) - row(j, k)) * v, far = row(j, k + 1) + (row(j + 1, k + 1) - row(j, k + 1)) * v;
  return near + (far - near) * w;
}

/**
 * How far a stone's skin lies from its middle in each direction. It comes about as a stone does: planes cut a block,
 * steep at the sides and leaning at the top; flakes are knocked off it everywhere; and layers run through it at one
 * slant, some standing back behind the others.
 */
function stoneShape(seed: number, squash: number) {
  const random = rng(seed), between = (a: number, b: number) => a + (b - a) * random();
  const planes: [number, number, number, number][] = [], face = (turn: number, tilt: number, out: number) =>
    planes.push([Math.cos(turn) * Math.cos(tilt), Math.sin(tilt), Math.sin(turn) * Math.cos(tilt), out]);
  const long = between(1.05, 1.35), axis = random() * Math.PI, sides = 6;
  const reach = (turn: number) => { const c = Math.cos(turn - axis) * long, s = Math.sin(turn - axis) / Math.sqrt(long); return .5 * Math.hypot(c, s); };
  for (let i = 0; i < sides; i++) {
    const turn = (i + between(-.3, .3)) / sides * Math.PI * 2;
    face(turn, random() < .3 ? between(.35, .6) : between(.05, .24), reach(turn) * between(.88, 1.02));
  }
  face(random() * Math.PI * 2, Math.PI / 2 - between(.08, .34), .42 * squash);
  for (let i = 0; i < 5; i++) { const turn = (i + between(-.4, .4)) / 5 * Math.PI * 2, tilt = between(.6, 1.1); face(turn, tilt, (reach(turn) * Math.cos(tilt) + .42 * squash * Math.sin(tilt)) * between(.76, .9)); }
  const block = planes.length;
  const cut = (d: P3, count: number) => {
    let first = Infinity, second = Infinity, which = 0;
    for (let i = 0; i < count; i++) {
      const [a, b, c, out] = planes[i], facing = a * d[0] + b * d[1] + c * d[2];
      if (facing < .05) continue;
      const r = out / facing;
      if (r < first) { second = first; first = r; which = i; } else if (r < second) second = r;
    }
    return { first, second, which };
  };
  // Flakes: small shallow cuts across the block's own skin.
  for (let i = 0; i < 30; i++) {
    const turn = random() * Math.PI * 2, tilt = between(-.2, 1.2), d: P3 = [Math.cos(turn) * Math.cos(tilt), Math.sin(tilt), Math.sin(turn) * Math.cos(tilt)];
    const p = cut(d, block), n = planes[p.which], lean = unit([n[0] + between(-.36, .36), n[1] + between(-.36, .36), n[2] + between(-.36, .36)]);
    planes.push([...lean, (lean[0] * d[0] + lean[1] * d[1] + lean[2] * d[2]) * p.first * between(.94, .985)]);
  }
  const slant = unit([between(-.32, .32), 1, between(-.32, .32)]), thick = between(.13, .18), shift = random() * 50;
  const layer = (p: P3) => (p[0] * slant[0] + p[1] * slant[1] + p[2] * slant[2]) / thick + .3 * noise(p[0] * 2.4 + shift, p[1] * 1.5 + 9, p[2] * 2.4) + 20;
  const back = (n: number) => .035 * noise(n * 3.7 + shift, 4, 2);
  const at = (d: P3) => {
    const { first, second, which } = cut(d, planes.length);
    // Edges are worn round, not knife sharp.
    const worn = Math.max(0, .03 - (second - first)) / .03;
    let r = first - worn * worn * .0075;
    const p: P3 = [d[0] * r, d[1] * r, d[2] * r], l = layer(p), n = Math.floor(l), up = l - n;
    r -= (back(n) + (back(n + 1) - back(n)) * smooth(.8, 1, up)) * (1 - Math.abs(d[1]) * .7);
    r -= .012 * Math.exp(-(((up - .88) / .06) ** 2));
    return { r: r + .006 * (noise(p[0] * 11 + shift, p[1] * 11 + 7, p[2] * 11) - .5), edge: second - first, which, n, up };
  };
  return at;
}

/** How closely a stone is worked: its grid round and from top to bottom, and how many texels lie between two points of it. */
export interface StoneDetail { readonly round: number; readonly tall: number; readonly texels: number }
export const BOULDER: StoneDetail = { round: 52, tall: 26, texels: 6 }, PEBBLE: StoneDetail = { round: 14, tall: 8, texels: 4 };

/**
 * An anime stone about a metre across: broad cut faces, ledges, pale worn edges, and moss on whatever faces up.
 * Its shape is a grid of points; its paint is a small texture on the same grid, several texels to a point, so cracks and
 * the moss's edge stay crisp where the points are far apart. The method follows the rocks of Anime Meadow
 * by Andrew DiZenzo (MIT, https://github.com/andrewtdiz/anime-meadow), in a form light enough to run while the level loads.
 */
export function createMeadowStone(scene: Scene, seed: number, squash: number, { round, tall, texels }: StoneDetail): Mesh {
  const width = round * texels, height = tall * texels, shape = stoneShape(seed, squash), random = rng(seed + 1), tones = Array.from({ length: 64 }, () => random());
  const direction = (c: number, r: number): P3 => { const turn = c / width * Math.PI * 2, down = r / height * Math.PI; return [Math.cos(turn) * Math.sin(down), Math.cos(down), Math.sin(turn) * Math.sin(down)]; };
  // Below this row the stone is in the ground: it only closes up, with nothing worked on it.
  const sunk = Math.round(height * .68), at = (c: number, r: number) => r * width + (c + width) % width;
  // Every texel's place in space; one row more than the texture has, so both poles are there.
  const cuts: ReturnType<typeof shape>[] = [], points: P3[] = [];
  for (let r = 0; r <= height; r++) for (let c = 0; c < width; c++) { const d = direction(c, r), cut = r > sunk ? cuts[at(c, sunk)] : shape(d); cuts.push(cut); points.push([d[0] * cut.r, d[1] * cut.r, d[2] * cut.r]); }
  // The slope comes from this fine grid and not from the triangles, so an edge catches the light wherever the triangles lie.
  const slope = (c: number, r: number, reach: number): P3 => {
    if (r < reach) return [0, 1, 0]; if (r > height - reach) return [0, -1, 0];
    const e = points[at(c + reach, r)], w = points[at(c - reach, r)], n = points[at(c, r - reach)], s = points[at(c, r + reach)];
    const a = [e[0] - w[0], e[1] - w[1], e[2] - w[2]], b = [n[0] - s[0], n[1] - s[1], n[2] - s[2]];
    return unit([b[1] * a[2] - b[2] * a[1], b[2] * a[0] - b[0] * a[2], b[0] * a[1] - b[1] * a[0]]);
  };
  const paint = new Uint8Array(width * height * 4);
  for (let r = 0; r < height; r++) for (let c = 0; c < width; c++) {
    const i = at(c, r);
    if (r > sunk) { paint.copyWithin(i * 4, at(c, sunk) * 4, at(c, sunk) * 4 + 4); continue; }
    const cut = cuts[i], p = points[i], n = slope(c, r, 1);
    let color = mix(COOL, WARM, clamp(.2 + tones[cut.which % 64] * .7 + (noise(p[0] * 4 + seed, p[1] * 4, p[2] * 4) - .5) * .4));
    // Each layer is its own bed of stone, and the gap under it is dark.
    const bed = .9 + noise(cut.n * 5.3, seed, 1) * .16 + (noise(p[0] * 26, p[1] * 9 + seed, p[2] * 26) - .5) * .1;
    color = [color[0] * bed, color[1] * bed, color[2] * bed];
    color = mix(color, DEEP, .7 * Math.exp(-(((cut.up - .88) / .07) ** 2)) * (1 - clamp(n[1])) * smooth(.3, .55, noise(p[0] * 3, cut.n * 2.3, p[2] * 3 + seed)));
    color = mix(color, WORN, .75 * smooth(.022, .004, cut.edge) * smooth(.25, .6, noise(p[0] * 5 + 7, p[1] * 5, p[2] * 5)));
    // Darker toward the foot, where the grass keeps the light out.
    color = mix(color, DEEP, .3 * smooth(.14, -.05, p[1]));
    const grown = n[1] + (noise(p[0] * 4 + 3, seed, p[2] * 4) - .5) * .9 + (noise(p[0] * 19, seed, p[2] * 19) - .5) * .35;
    color = mix(color, mix(MOSS, FRESH, noise(p[0] * 9, 2, p[2] * 9 + seed)), smooth(.86, .95, grown));
    paint.set([color[0] * 255, color[1] * 255, color[2] * 255, 255], i * 4);
  }
  const positions: number[] = [], normals: number[] = [], uvs: number[] = [], indices: number[] = [];
  for (let r = 0; r <= tall; r++) for (let c = 0; c <= round; c++) {
    const p = points[at(c * texels, r * texels)];
    // The underside is in the ground.
    positions.push(p[0], p[1] < 0 ? p[1] * .7 : p[1], p[2]); normals.push(...slope(c * texels, r * texels, Math.max(1, texels >> 2))); uvs.push(c / round, r / tall);
    if (r < tall && c < round) { const a = r * (round + 1) + c, b = a + 1, d = a + round + 1, e = d + 1; indices.push(a, d, b, b, d, e); }
  }
  const mesh = new Mesh('meadow-stone-' + seed, scene), data = new VertexData();
  Object.assign(data, { positions, normals, uvs, indices }); data.applyToMesh(mesh);
  const material = new StandardMaterial('meadow-stone-' + seed, scene), texture = RawTexture.CreateRGBATexture(paint, width, height, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  texture.wrapV = Texture.CLAMP_ADDRESSMODE; texture.wrapU = Texture.WRAP_ADDRESSMODE;
  material.diffuseTexture = texture; material.diffuseColor.setAll(.6); material.specularColor = Color3.Black(); material.emissiveColor = STONE_SHADE;
  mesh.material = material;
  return mesh;
}
