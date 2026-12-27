import {bindDisplayPreferences} from '../settings/bindDisplayPreferences';
import { Scene } from '@babylonjs/core/scene';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { ColorCurves } from '@babylonjs/core/Materials/colorCurves';
import { SSAO2RenderingPipeline } from '@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/ssao2RenderingPipeline';
// SSAO2 reads depth and normals from the geometry buffer (or the prepass renderer on WebGL2).
import '@babylonjs/core/Rendering/geometryBufferRendererSceneComponent';
import '@babylonjs/core/Rendering/prePassRendererSceneComponent';
import type { Camera } from '@babylonjs/core/Cameras/camera';
import { DefaultRenderingPipeline } from '@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/defaultRenderingPipeline';
import { ImageProcessingConfiguration } from '@babylonjs/core/Materials/imageProcessingConfiguration';
// Belt-and-braces: in Babylon 9.21 PostProcessRenderPipeline's own constructor registers this scene
// component, so the import is redundant today. It is kept because that is an implementation detail
// we do not control, and because every other deep-import side effect in this codebase is explicit.
import '@babylonjs/core/PostProcesses/RenderPipeline/postProcessRenderPipelineManagerSceneComponent';

import { HORIZON_HEX } from './atmosphereColors';
import { drawOutlinesInColourOnly } from './outlineAttachments';

/**
 * Fog colour — shared with the sky's horizon stop; see `atmosphereColors.ts` for why.
 *
 * This module owns distance fog and the camera's rendering pipeline: the frame-level half of the
 * atmosphere, as opposed to `environment.ts`, which builds the lights and the sky themselves.
 */
const FOG_COLOR = Color3.FromHexString(HORIZON_HEX);

/** Light distance haze leaves the play area clear and unifies the layered backdrop. */
const FOG_DENSITY = 0.0076;

/** The meadow palette uses a broad ambient fill, so a gentle grade preserves greens and steel. */
const EXPOSURE = 1.25;
const CONTRAST = 1.05;

/** Only pixels above this luminance bloom, so the effect finds highlights rather than the whole image. */
const BLOOM_THRESHOLD = 0.85;
/** How much of the blurred highlight is added back. Low: this is a sheen, not a glow. */
const BLOOM_WEIGHT = 0.08;
/** Blur radius in pixels. */
const BLOOM_KERNEL = 32;
/** Resolution the bloom is computed at, as a fraction of the frame. Half-res is the usual trade. */
const BLOOM_SCALE = 0.5;

/**
 * Ambient occlusion darkens where surfaces meet: wall feet, stair risers, the gap under an arch,
 * the knight's soles. It is what makes the greybox read as solid rather than as flat cards.
 * Radius is in metres (scene units). Kept small on purpose: at 1 m and up the long city walls
 * streak vertically and the knight gets a dark halo wherever a wall is behind him.
 */
const AO_RADIUS = 0.7;
const AO_STRENGTH = 1.3;
const AO_BASE = 0.1;
/** Depth bias against self-occlusion on flat walls seen at a grazing angle. */
const AO_EPSILON = 0.02;
const AO_SAMPLES = 16;
/** Occlusion is computed at half resolution and blurred back up; full-res costs twice for little. */
const AO_RATIO = 0.5;
/** Beyond this distance (m) there is no occlusion: far detail is fogged, and depth precision falls off. */
const AO_MAX_Z = 120;

/**
 * Grade: warm sunlit highlights against slightly cool shadows, the classic sunny-day split.
 * Densities are small (0-100 scale) so stone stays white and armour stays steel.
 */
const HIGHLIGHT_HUE = 40, HIGHLIGHT_DENSITY = 16, HIGHLIGHT_SATURATION = 12;
/** Heavier cool shadows read as a grey wash over the whole white city, so this stays a hint. */
const SHADOW_HUE = 215, SHADOW_DENSITY = 6, SHADOW_SATURATION = 0;
/** A soft, warm-dark vignette that draws the eye to the middle of the frame without a visible ring. */
const VIGNETTE_WEIGHT = 1.0;
const VIGNETTE_COLOR = new Color4(0.12, 0.09, 0.07, 0);

/** Applies the scene's atmosphere. Call once, after the camera exists. */
export function createAtmosphere(scene: Scene, camera: Camera): void {
  scene.fogMode = Scene.FOGMODE_EXP2;
  scene.fogColor = FOG_COLOR.clone(); // clone: the scene may mutate its copy; the constant must not move
  scene.fogDensity = FOG_DENSITY;

  // Before the default pipeline, so occlusion darkens the scene colour that is then graded,
  // bloomed and tone-mapped, rather than darkening the finished frame.
  // Depth and normals from the prepass renderer (WebGL2), not the separate geometry buffer: with the
  // geometry buffer the city gate's columns came out blotched black, and the prepass shares the
  // scene's own draw. On WebGL1 Babylon falls back to the geometry buffer by itself.
  const ao = new SSAO2RenderingPipeline('contact-shade', scene, { ssaoRatio: AO_RATIO, blurRatio: 1 }, [camera], false);
  ao.radius = AO_RADIUS;
  ao.totalStrength = AO_STRENGTH;
  ao.base = AO_BASE;
  ao.samples = AO_SAMPLES;
  ao.maxZ = AO_MAX_Z;
  ao.minZAspect = 0.5;
  ao.epsilon = AO_EPSILON;
  ao.expensiveBlur = true;
  drawOutlinesInColourOnly(scene);

  const pipeline = new DefaultRenderingPipeline('atmosphere', true, scene, [camera]);

  pipeline.imageProcessingEnabled = true;
  pipeline.imageProcessing.toneMappingEnabled = true;
  pipeline.imageProcessing.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
  pipeline.imageProcessing.exposure = EXPOSURE;
  pipeline.imageProcessing.contrast = CONTRAST;
  const curves = new ColorCurves();
  curves.highlightsHue = HIGHLIGHT_HUE;
  curves.highlightsDensity = HIGHLIGHT_DENSITY;
  curves.highlightsSaturation = HIGHLIGHT_SATURATION;
  curves.shadowsHue = SHADOW_HUE;
  curves.shadowsDensity = SHADOW_DENSITY;
  curves.shadowsSaturation = SHADOW_SATURATION;
  pipeline.imageProcessing.colorCurves = curves;
  pipeline.imageProcessing.colorCurvesEnabled = true;
  pipeline.imageProcessing.vignetteEnabled = true;
  pipeline.imageProcessing.vignetteWeight = VIGNETTE_WEIGHT;
  pipeline.imageProcessing.vignetteColor = VIGNETTE_COLOR;
  pipeline.imageProcessing.vignetteBlendMode = ImageProcessingConfiguration.VIGNETTEMODE_MULTIPLY;

  // Restrained on purpose: a high threshold with a low weight lets only the brightest sky and the
  // sunlit tips of grass bleed. A cohesion pass does not want a glowing field.
  pipeline.bloomEnabled = true;
  pipeline.bloomThreshold = BLOOM_THRESHOLD;
  pipeline.bloomWeight = BLOOM_WEIGHT;
  pipeline.bloomKernel = BLOOM_KERNEL;
  pipeline.bloomScale = BLOOM_SCALE;
  // Everything the pipeline can do that this scene did not ask for. Each one left enabled would cost
  // a render target for an effect nobody wants. Listed exhaustively rather than left to defaults, so
  // that a Babylon upgrade turning one of them on by default is a merge conflict here rather than a
  // silent extra pass.
  pipeline.depthOfFieldEnabled = false;
  pipeline.chromaticAberrationEnabled = false;
  pipeline.grainEnabled = false;
  pipeline.sharpenEnabled = false;
  pipeline.glowLayerEnabled = false;

  // MSAA on the pipeline's render target. NOT optional: the engine is created with `antialias: true`
  // (hubScene.ts), but that only anti-aliases the default framebuffer, and attaching a pipeline
  // redirects the scene into an offscreen target where it no longer applies. Babylon defaults
  // `samples` to 1, so without this line adding post-processing would silently make the image more
  // aliased than before it — worst on the tree canopies, grass billboards and the mountain ridge,
  // which are the highest-frequency edges in the frame.
  //
  // Measured at the 'across the field' viewpoint: 4x turns hard adjacent-pixel luma steps into
  // gradients (hard edges -3.0 %, soft edges +15.4 %). 8x measured no better (-3.4 % / +15.8 %) for
  // roughly double the cost. The cost of 4x is under 0.4 ms — the medians could not separate it from
  // samples 1 at all — against a 16.7 ms vsync budget.
  pipeline.samples = 4;
  // FXAA would be the cheaper alternative, but MSAA is geometric and this scene's aliasing is almost
  // entirely geometric edges rather than shader aliasing.
  pipeline.fxaaEnabled = false;
  bindDisplayPreferences(scene,pipeline,EXPOSURE,CONTRAST,{pipeline:ao,camera});
}
