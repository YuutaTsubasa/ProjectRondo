import type { Scene } from '@babylonjs/core/scene';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import { ShaderStore } from '@babylonjs/core/Engines/shaderStore';
import { Constants } from '@babylonjs/core/Engines/constants';
import { Vector3, Vector4 } from '@babylonjs/core/Maths/math.vector';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { SEA_Y } from '../../domain/city/cityPlan';
import { MAX_ALOFT, burstLife, shell, type BurstKind, type Shell } from '../../domain/sky/fireworksShow';
import { MIRRORED, skyState } from './skyState';

/** The middle of the show: out at sea, east of the quay. */
export const SHOW_AT = { x: -290, z: 92 } as const;
const SOUND_SPEED = 340;

// A spark is a streak from where it is to where it was a moment ago. Its whole flight is worked out from the burst's age.
ShaderStore.ShadersStore['fireworkVertexShader'] = `precision highp float;
attribute vec3 position; attribute vec3 normal; attribute vec2 uv;
uniform mat4 viewProjection; uniform vec3 origin; uniform vec4 burst; uniform vec4 shape; uniform float aspect;
varying vec2 vAt; varying float vLight; varying float vHeart; varying float vHot;
// burst: age, climb, life, reach. shape: tilt, gravity, streak seconds, height of the climb.
vec3 flown(vec3 way, float t) {
  float gone = 1. - exp(-2.5 * t);
  return origin + way * burst.w * gone - vec3(0., shape.y * (t - gone / 2.5), 0.);
}
void main() {
  float age = burst.x, random = uv.x; vAt = vec2(position.x, position.y); vHeart = uv.y; vHot = 0.; vLight = 0.;
  vec3 head, tail; float wide = .5;
  gl_Position = vec4(2., 2., 2., 1.);
  if (uv.y > 1.5) {
    // The glow at the heart of the burst.
    if (age < 0.) return;
    vec4 middle = viewProjection * vec4(origin, 1.); float across = burst.w * 1.9 * (.55 + .45 * (1. - exp(-6. * age)));
    vLight = .55 * exp(-age * 1.5) + 1.6 * exp(-age * 9.); vHot = .7 * exp(-age * 9.);
    vec4 up = viewProjection * vec4(origin + vec3(0., across, 0.), 1.); float tall = length(up.xy / up.w - middle.xy / middle.w);
    if (middle.w <= 0.) return;
    gl_Position = middle; gl_Position.xy += vec2(position.x * 2. - 1., position.y) * vec2(tall / aspect, tall) * middle.w;
    return;
  }
  if (age < 0.) {
    // The climb: a few of the sparks follow one another up.
    if (random > .16) return;
    float late = random * 1.6, p = clamp(1. + (age - late) / burst.y, 0., 1.), q = clamp(p - .035, 0., 1.);
    if (1. + age / burst.y < late / burst.y) return;
    vec3 sway = vec3(sin(random * 90. + age * 5.), 0., cos(random * 70. + age * 4.)) * random * 2.2;
    head = origin - vec3(0., shape.w * (1. - p) * (1. - p), 0.) + sway; tail = origin - vec3(0., shape.w * (1. - q) * (1. - q), 0.) + sway;
    vLight = (1. - random / .16) * 4.; vHot = .35; wide = .3;
  } else {
    float own = burst.z * (.72 + .28 * random); if (age > own) return;
    float c = cos(shape.x), s = sin(shape.x); vec3 way = vec3(normal.x * c - normal.y * s, normal.x * s + normal.y * c, normal.z);
    head = flown(way, age); tail = flown(way, max(0., age - shape.z));
    float left = 1. - age / own;
    vLight = 6.5 * pow(left, .85) * (.2 + .8 * smoothstep(0., .5, age));
    // Half of them crackle before they go out.
    if (random > .5) vLight *= mix(1., step(.45, fract(sin(floor(age * 18.) * 12.9 + random * 431.) * 4375.5)) * 1.7, smoothstep(.55, .75, age / own));
    vHot = .3 * exp(-age * 5.);
  }
  vec4 a = viewProjection * vec4(tail, 1.), b = viewProjection * vec4(head, 1.);
  if (a.w <= .1 || b.w <= .1) return;
  vec2 along = (b.xy / b.w - a.xy / a.w) * vec2(aspect, 1.); float far = length(along); along = far > 1e-5 ? along / far : vec2(0., 1.);
  gl_Position = mix(a, b, position.x);
  // Never thinner than a pixel or so, however far the show.
  float half_ = max(wide * 1.2 / gl_Position.w, .0026);
  vec2 off = vec2(-along.y, along.x) * position.y * half_ + along * (position.x * 2. - 1.) * half_;
  gl_Position.xy += off / vec2(aspect, 1.) * gl_Position.w;
}`;
ShaderStore.ShadersStore['fireworkFragmentShader'] = `precision highp float;
varying vec2 vAt; varying float vLight; varying float vHeart; varying float vHot;
uniform vec3 color; uniform vec3 heart;
void main() {
  vec3 tint = vHeart > .5 && vHeart < 1.5 ? heart : color;
  float shape;
  if (vHeart > 1.5) { float r = length(vec2(vAt.x * 2. - 1., vAt.y)); shape = pow(max(0., 1. - r), 2.4); }
  else shape = (1. - vAt.y * vAt.y) * mix(.12, 1., vAt.x * vAt.x);
  gl_FragColor = vec4(mix(pow(tint, vec3(2.3)), vec3(1., .93, .8), clamp(vHot, 0., .8)) * vLight * shape, 1.);
}`;

/** The way every spark of a burst flies, as a share of its reach, and whether it is one of the inner ones. */
export function sparks(kind: BurstKind): (readonly [x: number, y: number, z: number, inner: 0 | 1])[] {
  const hash = (n: number) => { const v = Math.sin(n * 53.7) * 43758.5453; return v - Math.floor(v); };
  const round = (count: number, size: number, rough: number, inner: 0 | 1) => Array.from({ length: count }, (_, i) => {
    const y = 1 - (i + .5) * 2 / count, r = Math.sqrt(1 - y * y), a = i * 2.39996, s = size * (1 - rough * hash(i + size * 99));
    return [Math.cos(a) * r * s, y * s, Math.sin(a) * r * s, inner] as const;
  });
  if (kind === 'ball') return round(380, 1, .16, 0);
  if (kind === 'willow') return round(300, 1, .34, 0);
  if (kind === 'double') return [...round(280, 1, .08, 0), ...round(130, .48, .1, 1)];
  if (kind === 'ring') return [...Array.from({ length: 80 }, (_, i) => { const a = i / 80 * Math.PI * 2; return [Math.cos(a), Math.sin(a) * .34, Math.sin(a) * .94, 0] as const; }), ...round(60, .42, .1, 1)];
  // A five-pointed star that faces the harbour, traced point to point.
  const corner = (i: number) => { const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? .42 : 1; return [Math.cos(a) * r, Math.sin(a) * r] as const; };
  return Array.from({ length: 120 }, (_, i) => { const at = i / 12, k = Math.floor(at), t = at - k, [z, y] = corner(k), [w, v] = corner(k + 1); return [(hash(i) - .5) * .06, y + (v - y) * t, z + (w - z) * t, 0] as const; });
}
/** One quad a spark, and one more for the glow. */
function burstData(kind: BurstKind): VertexData {
  const data = new VertexData(), positions: number[] = [], normals: number[] = [], uvs: number[] = [], indices: number[] = [], all = sparks(kind);
  [...all, [0, 0, 0, 2] as const].forEach(([x, y, z, part], i) => {
    const random = (i * .61803) % 1;
    for (const [end, side] of [[0, -1], [0, 1], [1, 1], [1, -1]]) { positions.push(end, side, 0); normals.push(x, y, z); uvs.push(random, part); }
    indices.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  });
  return Object.assign(data, { positions, normals, uvs, indices });
}

export interface Fireworks {
  /** Runs the show, or lets the last sparks fall when it is off. `flash` receives the light it throws on the city. */
  update(dt: number, on: boolean, flash: Color3): void;
}
/** `boom` is told of each burst when its sound arrives, with how loud it is, 0 to 1. */
export function createFireworks(scene: Scene, boom: (loudness: number) => void): Fireworks {
  const state = skyState(scene);
  const slots = Array.from({ length: MAX_ALOFT }, (_, i) => {
    const material = new ShaderMaterial(`firework-${i}`, scene, 'firework', { attributes: ['position', 'normal', 'uv'], uniforms: ['viewProjection', 'origin', 'burst', 'shape', 'aspect', 'color', 'heart'], needAlphaBlending: true });
    material.alphaMode = Constants.ALPHA_ADD; material.disableDepthWrite = true; material.backFaceCulling = false;
    return { material, shell: null as Shell | null, mesh: null as Mesh | null, opened: false };
  });
  // Every slot can wear any kind's mesh: clones share the vertices.
  const kinds = new Map<BurstKind, Mesh>();
  const meshOf = (kind: BurstKind, slot: typeof slots[number], i: number) => {
    let source = kinds.get(kind);
    if (!source) { source = new Mesh(`firework-${kind}`, scene); burstData(kind).applyToMesh(source); source.isVisible = false; source.isPickable = false; kinds.set(kind, source); }
    slot.mesh?.dispose();
    const mesh = source.clone(`firework-${i}`, null, true); mesh.isVisible = true; mesh.isPickable = false; mesh.alwaysSelectAsActiveMesh = true; mesh.material = slot.material;
    return mesh;
  };
  const place = (s: Shell) => new Vector3(SHOW_AT.x + s.out, SEA_Y + s.up, SHOW_AT.z + s.along);
  const booms: { due: number; loudness: number }[] = [], light = new Color3();
  let clock = 0, next = 0, running = false;
  return {
    update(dt, on, flash) {
      flash.set(0, 0, 0); state.bursts.fill(0); state.burstLight.fill(0);
      if (on && !running) { clock = 0; next = 0; }
      running = on;
      if (!on && slots.every(s => !s.shell) && !booms.length) return;
      clock += dt;
      while (on && shell(next).at <= clock) {
        const s = shell(next++), i = slots.findIndex(slot => !slot.shell);
        if (i < 0) continue;
        const slot = slots[i]; slot.shell = s; slot.opened = false; slot.mesh = meshOf(s.kind, slot, i);
        const { material } = slot, to = (c: Shell['color']) => new Color3(...c);
        material.setVector3('origin', place(s)); material.setColor3('color', to(s.color)); material.setColor3('heart', to(s.heart));
        material.setVector4('shape', new Vector4(s.kind === 'star' ? 0 : s.tilt, s.kind === 'willow' ? 8 : 3.4, s.kind === 'willow' ? .8 : .34, s.up));
      }
      const camera = scene.activeCamera, engine = scene.getEngine(), aspect = engine.getRenderWidth() / engine.getRenderHeight(), open: { at: Vector3; reach: number; light: Color3; power: number }[] = [];
      for (const slot of slots) {
        const s = slot.shell;
        if (!s) continue;
        const age = clock - s.at - s.climb, life = burstLife(s.kind);
        if (age > life) { slot.shell = null; slot.mesh?.dispose(); slot.mesh = null; continue; }
        slot.material.setVector4('burst', new Vector4(age, s.climb, life, s.reach)); slot.material.setFloat('aspect', aspect);
        if (age < 0) continue;
        const at = place(s), away = camera ? Vector3.Distance(at, camera.globalPosition) : 0;
        if (!slot.opened) { slot.opened = true; booms.push({ due: clock + away / SOUND_SPEED, loudness: Math.max(0, 1 - away / 900) ** 1.5 }); }
        const power = (1 - age / life) ** 1.6 * Math.min(1, age * 12) + .9 * Math.exp(-age * 9);
        light.set(...s.color).scaleInPlace(power); flash.addInPlace(light.scale(1 / (1 + (away / 320) ** 2)));
        open.push({ at, reach: s.reach, light: light.clone(), power });
      }
      open.sort((a, b) => b.power - a.power).slice(0, MIRRORED).forEach((b, i) => { state.bursts.set([b.at.x, b.at.y, b.at.z, b.reach], i * 4); state.burstLight.set([b.light.r, b.light.g, b.light.b, 0], i * 4); });
      for (let i = booms.length - 1; i >= 0; i--) if (booms[i].due <= clock) { const [b] = booms.splice(i, 1); if (b.loudness > .02) boom(b.loudness); }
    },
  };
}
