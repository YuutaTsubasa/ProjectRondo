import type { Scene } from '@babylonjs/core/scene';
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture';
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer';
import type { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { Camera } from '@babylonjs/core/Cameras/camera';
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder';
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { MIRRORED, skyState } from '../sky/skyState';
import { SHORE_REACH, type ShoreMap } from '../../domain/region/shoreMap';

const SIZE = 256;
/** Seconds after which every movement in the shader repeats; keeps the float32 uniform precise. */
const PERIOD = 1000;

/** Tileable waves: slope in red and green, height in alpha. */
export function rippleData(size = SIZE): Uint8Array {
  const height = new Float32Array(size * size), data = new Uint8Array(size * size * 4);
  const hash = (x: number, y: number, seed: number) => { let h = Math.imul(x + 71, 374761393) ^ Math.imul(y + seed * 131, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  for (let octave = 0, cells = 6, weight = .5; octave < 4; octave++, cells *= 2, weight *= .52) for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size * cells, v = y / size * cells, ix = Math.floor(u), iy = Math.floor(v), tx = (u - ix) ** 2 * (3 - 2 * (u - ix)), ty = (v - iy) ** 2 * (3 - 2 * (v - iy));
    const at = (a: number, b: number) => hash((ix + a) % cells, (iy + b) % cells, octave);
    const n = (at(0, 0) * (1 - tx) + at(1, 0) * tx) * (1 - ty) + (at(0, 1) * (1 - tx) + at(1, 1) * tx) * ty;
    // Ridged: water has sharp crests and round troughs.
    height[y * size + x] += (1 - Math.abs(n * 2 - 1)) * weight;
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const at = (a: number, b: number) => height[(b + size) % size * size + (a + size) % size];
    data.set([128 + (at(x + 1, y) - at(x - 1, y)) * 700, 128 + (at(x, y + 1) - at(x, y - 1)) * 700, 255, at(x, y) * 255].map(value => Math.max(0, Math.min(255, value))), (y * size + x) * 4);
  }
  return data;
}

/** Colours the sea: ripples, sky and sun on the surface, pale shallows and foam along the shore. */
class SeaPlugin extends MaterialPluginBase {
  time = 0;
  constructor(material: StandardMaterial, private readonly scene: Scene, private readonly ripple: BaseTexture, private readonly shore: BaseTexture, private readonly area: readonly [number, number, number, number]) {
    super(material, 'Sea', 200, { SEA: true });
    this._enable(true);
  }
  getClassName() { return 'SeaPlugin'; }
  getSamplers(samplers: string[]) { samplers.push('seaRipple', 'seaShore'); }
  getActiveTextures(textures: BaseTexture[]) { textures.push(this.ripple, this.shore); }
  hasTexture(texture: BaseTexture) { return texture === this.ripple || texture === this.shore; }
  isReadyForSubMesh() { return this.ripple.isReady() && this.shore.isReady(); }
  dispose() { this.ripple.dispose(); this.shore.dispose(); }
  getUniforms() {
    return {
      ubo: [{ name: 'seaArea', size: 4, type: 'vec4' }, { name: 'seaSun', size: 4, type: 'vec4' }, { name: 'seaSky', size: 4, type: 'vec4' }, { name: 'seaLight', size: 4, type: 'vec4' }, { name: 'seaOrb', size: 4, type: 'vec4' }, { name: 'seaGlint', size: 4, type: 'vec4' }, { name: 'seaBursts', size: 4, type: 'vec4', arraySize: MIRRORED }, { name: 'seaBurstLight', size: 4, type: 'vec4', arraySize: MIRRORED }],
      fragment: `uniform vec4 seaArea; uniform vec4 seaSun; uniform vec4 seaSky; uniform vec4 seaLight; uniform vec4 seaOrb; uniform vec4 seaGlint; uniform vec4 seaBursts[${MIRRORED}]; uniform vec4 seaBurstLight[${MIRRORED}];`,
    };
  }
  bindForSubMesh(buffer: UniformBuffer) {
    const sky = skyState(this.scene), sun = (this.scene.getLightByName('sun') as DirectionalLight | null)?.direction.normalizeToNew(), { r, g, b } = this.scene.fogColor;
    buffer.updateFloat4('seaArea', ...this.area);
    buffer.updateFloat4('seaSun', 0, 0, 0, this.time);
    buffer.updateFloat4('seaOrb', ...(sky.orb ?? [-(sun?.x ?? 0), -(sun?.y ?? -1), -(sun?.z ?? 0), 0] as const)); buffer.updateFloat4('seaGlint', ...sky.glint, 0);
    // The map is taken straight down with an orthographic camera, where the sun's glare would bleach the sea.
    buffer.updateFloat4('seaSky', r, g, b, this.scene.activeCamera?.mode === Camera.ORTHOGRAPHIC_CAMERA ? 0 : 1);
    buffer.updateFloat4('seaLight', ...sky.sea); buffer.updateFloatArray('seaBursts', sky.bursts); buffer.updateFloatArray('seaBurstLight', sky.burstLight);
    buffer.setTexture('seaRipple', this.ripple); buffer.setTexture('seaShore', this.shore);
  }
  getCustomCode(shaderType: string) {
    if (shaderType !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: 'uniform sampler2D seaRipple; uniform sampler2D seaShore;',
      // Every speed is a multiple of 1 / PERIOD, so the wrap of the clock cannot be seen.
      CUSTOM_FRAGMENT_BEFORE_FOG: `vec3 seaRoad = vec3(0.);
{
  vec2 at = vPositionW.xz; float t = seaSun.w;
  vec3 eye = vEyePosition.xyz - vPositionW; float away = length(eye); eye /= away;
  // Small waves fade out before their tiles can line up towards the horizon.
  float fine = 1. / (1. + away * away / 4900.), middle = 1. / (1. + away * away / 40000.), broad = 1. / (1. + away * away / 250000.);
  vec4 swell = texture2D(seaRipple, at / 97. + vec2(.004, .002) * t);
  vec4 wave = texture2D(seaRipple, vec2(at.x * .8 + at.y * .6, at.y * .8 - at.x * .6) / 29. + vec2(-.012, .009) * t);
  vec4 chop = texture2D(seaRipple, vec2(at.x * .6 - at.y * .8, at.y * .6 + at.x * .8) / 9.7 + vec2(.021, .026) * t);
  vec2 slope = (swell.xy - .5) * .16 * broad + (wave.xy - .5) * .30 * middle + (chop.xy - .5) * .26 * fine;
  vec3 n = normalize(vec3(-slope.x, 1., -slope.y));
  float shore = texture2D(seaShore, (at - seaArea.xy) / seaArea.zw).r * ${SHORE_REACH.toFixed(1)};
  float crest = mix(.5, wave.a, middle) * .6 + mix(.5, chop.a, fine) * .4, patches = texture2D(seaRipple, at / 610. + .001 * t).a;
  vec3 body = mix(vec3(.03, .33, .55), vec3(.05, .44, .66), clamp(patches * 1.6 - .45, 0., 1.));
  body = mix(body, vec3(.24, .72, .74), exp(-shore / 6.) * .9) * (.72 + crest * .55) * seaLight.rgb;
  float fresnel = .03 + .97 * pow(1. - max(dot(n, eye), 0.), 5.);
  vec3 up = reflect(-eye, n);
  vec3 sky = mix(seaSky.rgb, seaSky.rgb * vec3(.32, .58, .88), clamp(abs(up.y) * 1.7, 0., 1.));
  vec3 sea = mix(body, sky, fresnel * .72);
  float sparkle = pow(max(dot(n, normalize(eye + seaOrb.xyz)), 0.), 260.);
  sea += seaGlint.rgb * sparkle * 1.1 * seaSky.w * seaLight.w;
  // A low sun: a road of broken light from the horizon to the viewer. Haze does not dim it, so it reaches the sun.
  if (seaOrb.w > 0.) {
    vec3 back = normalize(vec3(up.x, abs(up.y), up.z));
    float aside = length(normalize(back.xz + 1e-5) - normalize(seaOrb.xz)), over = back.y - max(seaOrb.y, 0.);
    float road = exp(-aside * aside * 38. - over * over * 7.) * smoothstep(-.035, .01, seaOrb.y), warm = exp(-aside * aside * 3.5) * .16;
    float glints = smoothstep(.42, .74, crest + (1. - middle) * .1);
    seaRoad = seaGlint.rgb * seaOrb.w * seaSky.w * (road * (.16 + glints * 1.15) + warm);
  }
  // Fireworks: each open burst lies on the water as a broken streak of its own colour.
  for (int i = 0; i < ${MIRRORED}; i++) if (seaBursts[i].w > 0.) {
    vec3 to = seaBursts[i].xyz - vPositionW; float off = length(to); to /= off;
    vec2 miss = vec2(length(normalize(up.xz + 1e-5) - normalize(to.xz)), (abs(up.y) - to.y) * .42) * off / seaBursts[i].w;
    sea += seaBurstLight[i].rgb * exp(-dot(miss, miss) * 1.6) * (.25 + fresnel) * (.35 + crest) * 1.5;
  }
  // Foam: a ragged line where water meets stone or sand, and thin waves rolling in towards it.
  float ragged = chop.a * 1.3 + wave.a * .9 - 1.;
  float edge = 1. - smoothstep(.2, 1.5, shore + ragged);
  float roll = smoothstep(.86, 1., sin(shore * 1.15 + wave.a * 3. + t * ${(2 * Math.PI * 111 / PERIOD).toFixed(9)})) * smoothstep(.45, .75, chop.a) * (1. - smoothstep(2., 9., shore));
  color.rgb = mix(sea, vec3(.90, .96, .98) * seaLight.rgb, clamp(edge * .8 + roll * .5, 0., .85));
}`,
      CUSTOM_FRAGMENT_BEFORE_FRAGCOLOR: 'color.rgb += seaRoad;',
    };
  }
}

/** A single opaque ocean surface: no reflection targets or transparent sorting. Without a shore map it is open water. */
export function createTownSea(scene: Scene, shore?: ShoreMap) {
  const sea = CreateGround('town-sea', { width: 1600, height: 1800 }, scene);
  sea.position.set(-839, -3.5, 0); sea.isPickable = false;
  const material = new StandardMaterial('town-sea-material', scene);
  material.disableLighting = true;
  const ripple = RawTexture.CreateRGBATexture(rippleData(), SIZE, SIZE, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  ripple.gammaSpace = false; ripple.wrapU = ripple.wrapV = Texture.WRAP_ADDRESSMODE; ripple.anisotropicFilteringLevel = 8;
  const { data, width, height, area } = shore ?? { data: new Uint8Array([255]), width: 1, height: 1, area: [0, 0, 1, 1] as const };
  const texels = new Uint8Array(data.length * 4);
  data.forEach((value, i) => texels.fill(value, i * 4, i * 4 + 4));
  const map = RawTexture.CreateRGBATexture(texels, width, height, scene, false, false, Texture.BILINEAR_SAMPLINGMODE);
  map.gammaSpace = false; map.wrapU = map.wrapV = Texture.CLAMP_ADDRESSMODE;
  const plugin = new SeaPlugin(material, scene, ripple, map, area);
  sea.material = material;
  scene.onBeforeRenderObservable.add(() => { plugin.time = (plugin.time + Math.min(scene.getEngine().getDeltaTime() / 1000, .05)) % PERIOD; });
  return sea;
}
