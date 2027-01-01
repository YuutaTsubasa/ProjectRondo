import type { Scene } from '@babylonjs/core/scene';
import type { Material } from '@babylonjs/core/Materials/material';
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer';
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Constants } from '@babylonjs/core/Engines/constants';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Matrix, Quaternion, Vector3 as V3 } from '@babylonjs/core/Maths/math.vector';
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import { LIT_LAMPS, skyState, type SkyState } from './skyState';

/** What shines on a model after dark: nothing of its own, its dark blue panes, its painted yellow windows, or its blue caps. */
const SHINES = { stone: 0, panes: 1, painted: 2, caps: 3 } as const;
type Shine = keyof typeof SHINES;
/** By the mesh that wears the material. The white city's Tripo buildings, then the towns'. */
const MODELS: Record<string, Shine> = {
  house: 'panes', shop: 'panes', 'harbour-house': 'panes', townhouse: 'panes', villa: 'panes', 'palace-wing': 'panes', tower: 'panes', gate: 'panes', 'post-office': 'stone',
  'mushroom-house': 'painted', 'timber-house': 'painted', bathhouse: 'painted', 'snow-house': 'painted', 'street-lamp': 'painted', 'glow-mushrooms': 'caps',
};
/** The city's own built stonework and joinery, whose windows are dark blue as well. */
const STONE: Record<string, Shine> = { 'masonry-wall': 'stone', 'masonry-paving': 'stone', 'city-street-paving': 'stone', 'masonry-slate': 'stone', 'masonry-rock': 'stone', 'city-plain': 'panes' };

/** Lights a material after dark: its windows, and the warm pools of the street lamps nearest the player. */
class NightPlugin extends MaterialPluginBase {
  constructor(material: Material, private readonly state: SkyState, private readonly shine: number) {
    super(material, 'Night', 210, { NIGHT: true });
    this._enable(true);
  }
  getClassName() { return 'NightPlugin'; }
  getUniforms() {
    return {
      ubo: [{ name: 'nightLit', size: 2, type: 'vec2' }, { name: 'nightLamps', size: 4, type: 'vec4', arraySize: LIT_LAMPS }],
      fragment: `uniform vec2 nightLit; uniform vec4 nightLamps[${LIT_LAMPS}];`,
    };
  }
  bindForSubMesh(buffer: UniformBuffer) {
    buffer.updateFloat2('nightLit', this.state.lamps, this.shine);
    buffer.updateFloatArray('nightLamps', this.state.near);
  }
  getCustomCode(shaderType: string) {
    if (shaderType !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION: `if (nightLit.x > 0.) {
  vec3 nightUp = normalize(vNormalW), nightWarm = vec3(0.);
  for (int i = 0; i < ${LIT_LAMPS}; i++) {
    vec3 to = nightLamps[i].xyz - vPositionW; float away = dot(to, to);
    nightWarm += nightLamps[i].w * (.35 + .65 * max(dot(nightUp, to / sqrt(away + .01)), 0.)) / (1. + away * .11) * smoothstep(196., 60., away);
  }
  finalEmissive += surfaceAlbedo * nightWarm * vec3(1., .62, .27) * nightLit.x * 3.2;
  float nightLight = max(surfaceAlbedo.r, max(surfaceAlbedo.g, surfaceAlbedo.b));
  if (nightLit.y > .5 && nightLit.y < 1.5) {
    // Panes are bluish, dark and upright: walls are warm, roofs slope, and shutters are a stronger, lighter blue. Each few metres of wall is one household, awake or asleep.
    float blue = surfaceAlbedo.b / max(surfaceAlbedo.r, .002), pane = smoothstep(.95, 1.35, blue) * smoothstep(.42, .2, nightLight) * (1. - smoothstep(1.7, 2.4, blue) * smoothstep(.10, .17, nightLight)) * smoothstep(.35, .2, abs(nightUp.y));
    vec3 room = floor(vec3(vPositionW.x * .37, vPositionW.y * .31, vPositionW.z * .37) + .5);
    float awake = fract(sin(dot(room, vec3(12.99, 78.23, 37.72))) * 43758.55);
    finalEmissive += pane * step(.3, awake) * mix(vec3(1., .40, .10), vec3(1., .56, .22), fract(awake * 7.)) * (.7 + awake * .7) * (.55 + 3. * nightLight) * nightLit.x;
  } else if (nightLit.y > 1.5 && nightLit.y < 2.5) {
    float flame = smoothstep(.42, .7, surfaceAlbedo.r) * smoothstep(1.7, 2.6, surfaceAlbedo.r / max(surfaceAlbedo.b, .01)) * smoothstep(.35, .6, surfaceAlbedo.g / max(surfaceAlbedo.r, .01));
    finalEmissive += flame * vec3(1.7, .95, .36) * nightLit.x;
  } else if (nightLit.y > 2.5) finalEmissive += surfaceAlbedo * smoothstep(1.2, 1.8, surfaceAlbedo.b / max(surfaceAlbedo.r, .01)) * vec3(.7, 1.1, 1.3) * nightLit.x;
}
`,
    };
  }
}

/** A soft round light, bright in the middle. */
export function glowTexture(scene: Scene): DynamicTexture {
  const size = 128, texture = new DynamicTexture('night-glow', { width: size, height: size }, scene, true), ctx = texture.getContext(), r = size / 2;
  const fill = ctx.createRadialGradient(r, r, 0, r, r, r);
  for (const [at, light] of [[0, 1], [.08, .72], [.22, .26], [.5, .07], [1, 0]] as const) { const v = Math.round(light * 255); fill.addColorStop(at, `rgb(${v},${v},${v})`); }
  ctx.fillStyle = fill; ctx.fillRect(0, 0, size, size); texture.update();
  return texture;
}

export interface NightLights {
  /** Lights the lamps nearest what the camera sees and turns their halos to the camera. Call every frame. */
  update(): void;
  /** Gives models that have arrived since the last call their windows. */
  adopt(): void;
}
/** Metres within which a lamp lights the stone at its foot, fading in over the last few. */
const REACH = 46, FADE = 10;

/** Lamps and windows after dark. `lamps` are the lanterns' middles. */
export function createNightLights(scene: Scene, lamps: readonly V3[]): NightLights {
  const state = skyState(scene), done = new WeakSet<Material>();
  const adopt = () => {
    for (const mesh of scene.meshes) {
      const material = mesh.material;
      if (!(material instanceof PBRMaterial) || done.has(material)) continue;
      const model = mesh.name.match(/^town-model-(.+?)(-far)?$/)?.[1], shine = model !== undefined ? MODELS[model] ?? 'stone' : STONE[material.name];
      if (!shine) continue;
      done.add(material); new NightPlugin(material, state, SHINES[shine]);
    }
  };
  const halo = CreatePlane('lamp-halo', { size: 1 }, scene), material = new StandardMaterial('lamp-halo', scene);
  material.disableLighting = true; material.emissiveTexture = glowTexture(scene); material.emissiveColor = Color3.Black(); material.diffuseColor = Color3.Black(); material.specularColor = Color3.Black();
  material.alphaMode = Constants.ALPHA_ADD; material.alpha = .999; material.disableDepthWrite = true; material.backFaceCulling = false; material.fogEnabled = false;
  halo.material = material; halo.isPickable = false; halo.billboardMode = Mesh.BILLBOARDMODE_NONE; halo.alwaysSelectAsActiveMesh = true; halo.setEnabled(false);
  const matrices = new Float32Array(lamps.length * 16), turn = new Quaternion(), size = new V3(), one = new Matrix(), position = new V3(), ahead = V3.Forward(scene.useRightHandedSystem);
  halo.thinInstanceSetBuffer('matrix', matrices, 16, false);
  const colours = new Float32Array(lamps.length * 4).fill(1);
  for (let i = 0; i < lamps.length; i++) colours.set([1, .66, .32, 1], i * 4);
  halo.thinInstanceSetBuffer('color', colours, 4, true);
  adopt();
  return {
    adopt,
    update() {
      halo.setEnabled(state.lamps > .01 && lamps.length > 0);
      const camera = scene.activeCamera;
      if (!halo.isEnabled() || !camera) return;
      camera.getDirectionToRef(ahead, position); position.scaleInPlace(16).addInPlace(camera.globalPosition);
      const nearest = lamps.map(at => ({ at, d: V3.DistanceSquared(at, position) })).sort((a, b) => a.d - b.d).slice(0, LIT_LAMPS + 1);
      // The first lamp left out sets where the others must have faded, so none goes out with a jump.
      const edge = Math.min(REACH, Math.sqrt(nearest[LIT_LAMPS]?.d ?? Infinity));
      for (let i = 0; i < LIT_LAMPS; i++) {
        const lamp = nearest[i];
        state.near.set(lamp ? [lamp.at.x, lamp.at.y, lamp.at.z, Math.max(0, Math.min(1, (edge - Math.sqrt(lamp.d)) / FADE))] : [0, -999, 0, 0], i * 4);
      }
      Quaternion.FromRotationMatrixToRef(camera.getWorldMatrix().getRotationMatrix(), turn);
      lamps.forEach((at, i) => { size.setAll(3.6 * state.lamps); Matrix.ComposeToRef(size, turn, at, one); one.copyToArray(matrices, i * 16); });
      halo.thinInstanceBufferUpdated('matrix');
    },
  };
}
