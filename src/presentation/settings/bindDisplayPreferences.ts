import type {Scene} from '@babylonjs/core/scene';
import type {DefaultRenderingPipeline} from '@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/defaultRenderingPipeline';
import type {SSAO2RenderingPipeline} from '@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/ssao2RenderingPipeline';
import type {Camera} from '@babylonjs/core/Cameras/camera';
import {displayPreferences,type DisplaySettings} from './displayPreferences';
/**
 * Apply at render boundaries: a paused scene must retain its frozen framebuffer.
 * `occlusion`, built attached to `camera` ahead of `pipeline`, is detached while its setting is off
 * so it costs nothing then.
 */
export function bindDisplayPreferences(scene:Scene,pipeline:DefaultRenderingPipeline,exposure:number,contrast:number,occlusion?:{pipeline:SSAO2RenderingPipeline;camera:Camera}){
 let pending:Readonly<DisplaySettings>|undefined;
 let lastScale:number|undefined;
 let occlusionOn=true;
 const unsubscribe=displayPreferences.subscribe(value=>{pending=value;});
 function apply(){
  if(!pending)return;const value=pending;pending=undefined;
  if(lastScale!==value.renderScale){scene.getEngine().setHardwareScalingLevel(1/value.renderScale);lastScale=value.renderScale;}
  pipeline.imageProcessing.exposure=exposure*value.brightness/100;
  pipeline.imageProcessing.contrast=contrast*value.contrast/100;
  pipeline.bloomEnabled=value.bloom;pipeline.samples=value.samples;scene.shadowsEnabled=value.shadows;
  if(!occlusion)return;
  // While occlusion is on, the scene renders into its first pass rather than the default
  // pipeline's, so that pass needs the MSAA setting too.
  occlusion.pipeline.textureSamples=value.samples;
  if(value.occlusion===occlusionOn)return;
  const manager=scene.postProcessRenderPipelineManager,{camera}=occlusion;
  if(value.occlusion){
   // Attaching appends, so the default pipeline comes off and back on to keep occlusion ahead of
   // the grade, bloom and tone mapping.
   manager.detachCamerasFromRenderPipeline(pipeline.name,camera);
   manager.attachCamerasToRenderPipeline(occlusion.pipeline.name,camera);
   manager.attachCamerasToRenderPipeline(pipeline.name,camera);
  }else manager.detachCamerasFromRenderPipeline(occlusion.pipeline.name,camera);
  occlusionOn=value.occlusion;
 }
 apply();
 const observer=scene.onBeforeRenderObservable.add(apply);
 scene.onDisposeObservable.addOnce(()=>{unsubscribe();scene.onBeforeRenderObservable.remove(observer);});
}
