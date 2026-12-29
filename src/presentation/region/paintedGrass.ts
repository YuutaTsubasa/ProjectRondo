import type { Scene } from '@babylonjs/core/scene';
import type { Material } from '@babylonjs/core/Materials/material';
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer';
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { Constants } from '@babylonjs/core/Engines/constants';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import { WIND_DIRECTION_X, WIND_DIRECTION_Z } from '../../domain/hub/windDirection';
import { rng } from '../../domain/math/rng';
import { windTime } from '../babylon/wind';
import { FIELD, FIELD_DEPTH, FIELD_WIDTH } from './fieldTiles';
import type { Rgb } from './groundPaint';

/**
 * The meadow's grass, painted like an anime background: every blade starts in the very colour of the turf it stands
 * on and ends in a sunlit tip, gusts roll over the field and show the blades' pale side, and it parts round your feet.
 *
 * The idea of two small patches that slide along with the camera comes from Anime Meadow by Andrew DiZenzo
 * (MIT, https://github.com/andrewtdiz/anime-meadow). A tuft that leaves one side of a patch comes back on the other,
 * always at the same spots in the world, so the whole field costs no more than what stands near the camera. The
 * shader reads where the ground is, and what grows there, from a map drawn once.
 */

/** Metres between two points of the map. */
const TEXEL = 1;
/** Metres after which the gusts' noise repeats, so its drift can be wrapped and stays exact however long you play. */
const GUST_PERIOD = 256;
const TURN = Math.PI * 2;

export interface GroundMap { readonly width: number; readonly height: number; readonly heights: Float32Array; readonly paint: Uint8Array }

/** What the grass needs to know about the ground: its height, its colour, and in the fourth channel how thickly grass grows, 0 to 255. */
export function groundMap(height: (x: number, z: number) => number, color: (x: number, z: number, y: number) => Rgb, growth: (x: number, z: number) => number): GroundMap {
  const width = Math.ceil(FIELD_WIDTH / TEXEL) + 1, rows = Math.ceil(FIELD_DEPTH / TEXEL) + 1;
  const heights = new Float32Array(width * rows), paint = new Uint8Array(width * rows * 4);
  const byte = (v: number) => Math.round(Math.max(0, Math.min(1, v)) * 255);
  for (let r = 0; r < rows; r++) for (let c = 0; c < width; c++) {
    const x = FIELD.minX + c * TEXEL, z = FIELD.minZ + r * TEXEL, i = r * width + c, y = heights[i] = height(x, z);
    const [red, green, blue] = color(x, z, y);
    // Nothing grows along the map's rim, so nothing is ever read from beyond it.
    const rim = r === 0 || c === 0 || r === rows - 1 || c === width - 1;
    paint.set([byte(red), byte(green), byte(blue), rim ? 0 : byte(growth(x, z))], i * 4);
  }
  return { width, height: rows, heights, paint };
}

/**
 * `blades` in a tuft, set on a spiral so none stand in rows. A vertex is no place yet but what the shader bends into one:
 * position = which edge of the blade (-1 to 1) and how far up it, colour = the blade's foot, turn and seed.
 */
function tuftData(blades: number, rows: number, wide: number): VertexData {
  const positions: number[] = [], normals: number[] = [], colors: number[] = [], indices: number[] = [];
  for (let b = 0; b < blades; b++) {
    const turn = b * 2.399 + .4, r = wide * Math.sqrt((b + .35) / blades), first = positions.length / 3;
    for (let i = 0; i <= rows; i++) for (const edge of i === rows ? [0] : [-1, 1]) {
      positions.push(edge, i / rows, 0); normals.push(0, 1, 0); colors.push(Math.cos(turn) * r, Math.sin(turn) * r, turn * 1.7, (b * .618 + .13) % 1);
    }
    for (let i = 0; i < rows - 1; i++) { const k = first + i * 2; indices.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); }
    const k = first + (rows - 1) * 2;
    indices.push(k, k + 1, k + 2);
  }
  const data = new VertexData();
  data.positions = positions; data.normals = normals; data.colors = colors; data.indices = indices;
  return data;
}

interface Patch {
  readonly name: string; readonly count: number; readonly span: number;
  /** Metres from the camera between which it is drawn. */
  readonly inner: number; readonly outer: number;
  readonly blades: number; readonly rows: number; readonly wide: number; readonly thick: number; readonly tall: number;
}
const NEAR: Patch = { name: 'near', count: 12500, span: 40, inner: 0, outer: 23, blades: 7, rows: 3, wide: .2, thick: .022, tall: .56 };
const FAR: Patch = { name: 'far', count: 15000, span: 128, inner: 16, outer: 68, blades: 6, rows: 1, wide: .48, thick: .062, tall: .6 };

const f = (n: number) => n.toFixed(4);

/** What both patches share from frame to frame. */
interface Field { readonly heights: RawTexture; readonly paint: RawTexture; midX: number; midZ: number; walker: readonly [number, number, number] }

class GrassPlugin extends MaterialPluginBase {
  constructor(material: Material, private readonly patch: Patch, private readonly field: Field) {
    // Added by hand below: Babylon asks for the shader code as it adds the plugin, and that needs the fields set here.
    super(material, 'PaintedGrass', 200, { PAINTEDGRASS: true }, false);
    this._pluginManager._addPlugin(this);
    this._enable(true);
  }

  getClassName(): string { return 'PaintedGrassPlugin'; }

  getSamplers(samplers: string[]): void { samplers.push('grassHeights', 'grassPaint'); }

  getUniforms() {
    const ubo = [{ name: 'grassMid', size: 4, type: 'vec4' }, { name: 'grassWalker', size: 4, type: 'vec4' }, { name: 'grassWind', size: 4, type: 'vec4' }, { name: 'grassPatch', size: 4, type: 'vec4' }, { name: 'grassBlade', size: 4, type: 'vec4' }];
    return { ubo, vertex: ubo.map(u => `uniform vec4 ${u.name};`).join('\n') };
  }

  bindForSubMesh(uniforms: UniformBuffer): void {
    const { field } = this, t = windTime(), camera = this._material.getScene().activeCamera, eye = camera?.globalPosition;
    uniforms.updateFloat4('grassMid', field.midX, field.midZ, eye?.x ?? 0, eye?.z ?? 0);
    uniforms.updateFloat4('grassWalker', ...field.walker, eye?.y ?? 0);
    // Wrapped here, not in the shader: single precision would make the wind stutter after hours of play.
    uniforms.updateFloat4('grassWind', t * WIND_DIRECTION_X * .55 % GUST_PERIOD, t * WIND_DIRECTION_Z * .55 % GUST_PERIOD, t * 2.3 % TURN, t * 1.9 % TURN);
    // Numbers and not text in the code: Babylon would give both patches the shader of the first.
    uniforms.updateFloat4('grassPatch', this.patch.span, this.patch.inner, this.patch.outer, FAR.outer);
    uniforms.updateFloat4('grassBlade', this.patch.thick, this.patch.tall, 0, 0);
    uniforms.setTexture('grassHeights', field.heights); uniforms.setTexture('grassPaint', field.paint);
  }

  getCustomCode(shaderType: string) {
    if (shaderType !== 'vertex') return null;
    const { width, height } = this.field.paint.getSize();
    return {
      CUSTOM_VERTEX_DEFINITIONS: `
uniform highp sampler2D grassHeights;
uniform sampler2D grassPaint;
vec3 grassColor;
vec3 grassNormal;
float grassHash(vec2 p) { p = mod(p, ${f(GUST_PERIOD)}); return fract(sin(dot(p, vec2(12.9898, 78.233))) * 4375.5453); }
float grassNoise(vec2 p) {
  vec2 i = floor(p), t = fract(p); t = t * t * (3.0 - 2.0 * t);
  return mix(mix(grassHash(i), grassHash(i + vec2(1.0, 0.0)), t.x), mix(grassHash(i + vec2(0.0, 1.0)), grassHash(i + vec2(1.0, 1.0)), t.x), t.y);
}
vec2 grassUv(vec2 at) { return ((at - vec2(${f(FIELD.minX)}, ${f(FIELD.minZ)})) / ${f(TEXEL)} + 0.5) / vec2(${f(width)}, ${f(height)}); }
/** Height, and the slope there: blended by hand, since float textures need not support it. */
vec3 grassGround(vec2 at) {
  vec2 p = (at - vec2(${f(FIELD.minX)}, ${f(FIELD.minZ)})) / ${f(TEXEL)}, i = floor(p), t = p - i, texel = 1.0 / vec2(${f(width)}, ${f(height)}), uv = (i + 0.5) * texel;
  float a = textureLod(grassHeights, uv, 0.0).r, b = textureLod(grassHeights, uv + vec2(texel.x, 0.0), 0.0).r;
  float c = textureLod(grassHeights, uv + vec2(0.0, texel.y), 0.0).r, d = textureLod(grassHeights, uv + texel, 0.0).r;
  return vec3(mix(mix(a, b, t.x), mix(c, d, t.x), t.y), mix(b - a, d - c, t.y) / ${f(TEXEL)}, mix(c - a, d - b, t.x) / ${f(TEXEL)});
}`,
      CUSTOM_VERTEX_UPDATE_WORLDPOS: `
{
  // The instance matrix carries the tuft's place in the patch, its turn and its seed.
  vec2 home = vec2(finalWorld[3].x, finalWorld[3].z), mid = home + floor((grassMid.xy - home) / grassPatch.x + 0.5) * grassPatch.x;
  float tuftTurn = finalWorld[0].x, c0 = cos(tuftTurn), s0 = sin(tuftTurn), seed = fract(finalWorld[1].y + color.w * 7.31), up = position.y;
  vec2 at = mid + mat2(c0, s0, -s0, c0) * color.xy, uv = grassUv(at);
  grassColor = vec3(0.0); grassNormal = vec3(0.0, 1.0, 0.0); worldPos = vec4(at.x, -100.0, at.y, 1.0);
  if (all(greaterThan(uv, vec2(0.0))) && all(lessThan(uv, vec2(1.0)))) {
    vec4 turf = textureLod(grassPaint, uv, 0.0);
    vec3 ground = grassGround(at);
    vec3 foot = vec3(at.x, ground.x - 0.03, at.y);
    float away = distance(grassMid.zw, at), rim = max(abs(at.x - grassMid.x), abs(at.y - grassMid.y)) / grassPatch.x * 2.0;
    float size = smoothstep(0.0, 0.35, turf.a - seed * 0.65) * smoothstep(1.0, 0.86, rim)
      * smoothstep(grassPatch.y * 0.72 - 0.01, grassPatch.y, away + seed * 3.0) * (1.0 - smoothstep(grassPatch.z * 0.78, grassPatch.z, away + seed * 4.0));
    // Blades against the lens sink instead of filling the screen.
    size *= smoothstep(0.4, 1.7, distance(vec3(grassMid.z, grassWalker.w, grassMid.w), foot + vec3(0.0, 0.25, 0.0)));
    if (size > 0.03) {
      float high = grassBlade.y * (0.42 + 0.58 * turf.a) * (0.68 + 0.6 * seed) * size;
      // Long slow gusts roll over the field, and each blade trembles on its own.
      float gust = smoothstep(0.46, 0.86, grassNoise((at - grassWind.xy * 11.0) / 11.0));
      vec2 push = vec2(${f(WIND_DIRECTION_X)}, ${f(WIND_DIRECTION_Z)}) * (0.08 + gust * 0.6) + vec2(sin(grassWind.z + at.x * 1.3 + seed * 6.0), cos(grassWind.w + at.y * 1.5 + seed * 5.0)) * (0.05 + 0.07 * gust);
      vec2 off = at - grassWalker.xz; float near = length(off);
      push += off / max(near, 0.05) * smoothstep(0.95, 0.1, near) * 1.25 * smoothstep(0.8, 0.25, abs(grassWalker.y - foot.y));
      float turn = color.z + tuftTurn; vec3 side = vec3(cos(turn), 0.0, sin(turn));
      push += vec2(-side.z, side.x) * (0.14 + 0.32 * fract(seed * 5.7));
      float bent = length(push); push *= min(1.0, 1.25 / max(bent, 0.01)); bent = min(bent, 1.25);
      float width = grassBlade.x * (0.75 + 0.5 * fract(seed * 3.3)) * (1.0 - pow(up, 1.6));
      worldPos.xyz = foot + side * position.x * width + vec3(push.x, 0.0, push.y) * up * up * high + vec3(0.0, up * high * (1.0 - 0.36 * bent * bent * up), 0.0);
      // From the turf's own colour to a sunlit tip; a bent blade shows its pale side, which is what makes a gust visible.
      vec3 tip = mix(turf.rgb * 1.16, vec3(0.80, 0.93, 0.42), 0.34 + (seed - 0.5) * 0.24);
      tip = mix(tip, vec3(0.93, 1.0, 0.56), clamp(gust * 0.55 + bent * 0.08, 0.0, 0.7) * (0.55 + 0.45 * seed));
      // Far off only the turf is left, so the last of the grass has no edge.
      grassColor = mix(turf.rgb, tip, smoothstep(0.05, 0.95, up) * (1.0 - 0.75 * smoothstep(14.0, grassPatch.w, away)));
    }
    // Lit as the ground it grows from: the field stays in clean painted masses.
    grassNormal = normalize(vec3(-ground.y, 1.0, -ground.z));
  }
}`,
      CUSTOM_VERTEX_MAIN_END: `
vNormalW = grassNormal;
vColor = vec4(grassColor, 1.0);`,
    };
  }
}

export interface PaintedGrass {
  readonly meshes: readonly Mesh[];
  /** The grass parts round this point: the feet of whoever walks there. */
  part(x: number, y: number, z: number): void;
}

export function createPaintedGrass(scene: Scene, map: GroundMap, shade: Color3): PaintedGrass {
  const texture = (data: ArrayBufferView, format: number, sampling: number, type: number) => {
    const t = new RawTexture(data, map.width, map.height, format, scene, false, false, sampling, type);
    t.wrapU = t.wrapV = Texture.CLAMP_ADDRESSMODE; return t;
  };
  const field: Field = {
    heights: texture(map.heights, Constants.TEXTUREFORMAT_R, Texture.NEAREST_SAMPLINGMODE, Constants.TEXTURETYPE_FLOAT),
    paint: texture(map.paint, Constants.TEXTUREFORMAT_RGBA, Texture.BILINEAR_SAMPLINGMODE, Constants.TEXTURETYPE_UNSIGNED_BYTE),
    midX: 0, midZ: 0, walker: [0, -1000, 0],
  };
  scene.onDisposeObservable.add(() => { field.heights.dispose(); field.paint.dispose(); });
  const meshes = [NEAR, FAR].map((patch, k) => {
    const random = rng(5087 + k), mesh = new Mesh('region-grass-' + patch.name, scene), material = new StandardMaterial('region-grass-' + patch.name, scene);
    tuftData(patch.blades, patch.rows, patch.wide).applyToMesh(mesh);
    // The same paint as the ground.
    material.diffuseColor.set(.7, .7, .7); material.specularColor = Color3.Black(); material.emissiveColor = shade;
    material.backFaceCulling = false; material.twoSidedLighting = false;
    new GrassPlugin(material, patch, field);
    mesh.material = material; mesh.useVertexColors = true; mesh.hasVertexAlpha = false; mesh.isPickable = false; mesh.alwaysSelectAsActiveMesh = true;
    // A jittered grid has neither gaps nor rows.
    const side = Math.floor(Math.sqrt(patch.count)), cell = patch.span / side, matrices = new Float32Array(side * side * 16);
    for (let i = 0; i < side * side; i++) {
      const m = i * 16;
      matrices[m] = random() * TURN; matrices[m + 5] = random(); matrices[m + 10] = 1; matrices[m + 15] = 1;
      matrices[m + 12] = (i % side + random()) * cell; matrices[m + 14] = (Math.floor(i / side) + random()) * cell;
    }
    mesh.thinInstanceSetBuffer('matrix', matrices, 16, true);
    return mesh;
  });
  const ahead = Vector3.Forward(scene.useRightHandedSystem), look = new Vector3();
  scene.onBeforeRenderObservable.add(() => {
    const camera = scene.activeCamera;
    if (!camera) return;
    camera.getDirectionToRef(ahead, look);
    const eye = camera.globalPosition, flat = Math.hypot(look.x, look.z) || 1;
    meshes.forEach((mesh, k) => {
      const reach = [NEAR, FAR][k].span;
      const near = eye.x > FIELD.minX - reach && eye.x < FIELD.maxX + reach && eye.z > FIELD.minZ - reach && eye.z < FIELD.maxZ + reach;
      if (mesh.isEnabled() !== near) mesh.setEnabled(near);
    });
    // The patches lie ahead, where the grass can be seen.
    field.midX = eye.x + look.x / flat * NEAR.span * .32; field.midZ = eye.z + look.z / flat * NEAR.span * .32;
  });
  return { meshes, part: (x, y, z) => { field.walker = [x, y, z]; } };
}
