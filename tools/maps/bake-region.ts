import {Engine} from '@babylonjs/core/Engines/engine';
import {Scene} from '@babylonjs/core/scene';
import {Color4} from '@babylonjs/core/Maths/math.color';
import {createRegionScene,type RegionScene} from '../../src/presentation/region/regionScene';
import {REGION_BOUNDS} from '../../src/domain/region/regionLayout';
import {atlasCaptureBounds,continentCaptureBounds,createAtlasCamera} from '../../src/presentation/region/regionAtlasCapture';
const canvas=document.querySelector('canvas')!,status=document.querySelector('#status')!,metadata=document.querySelector('#metadata')!;
const generate=document.querySelector<HTMLButtonElement>('#generate')!,generateContinent=document.querySelector<HTMLButtonElement>('#generate-continent')!,png=document.querySelector<HTMLButtonElement>('#png')!,manifest=document.querySelector<HTMLButtonElement>('#manifest')!;
const engine=new Engine(canvas,true,{preserveDrawingBuffer:true});engine.setHardwareScalingLevel(1);engine.setSize(1024,1024);
let region:RegionScene|undefined,receipt:object={},live=true,name='white-tide-atlas';
function download(blob:Blob,name:string){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),15000);}
// The city's atlas, or the whole continent's, drawn under the city's at a coarser scale.
const bake=async(continent:boolean)=>{
 name=continent?'continent-atlas':'white-tide-atlas';
 generate.disabled=true;generateContinent.disabled=true;png.disabled=true;manifest.disabled=true;status.textContent='正在載入場景與建築…';
 region?.dispose();region=undefined;
 try{
  const built=await createRegionScene(engine,canvas);if(!live){built.dispose();return;}region=built;built.suspendInput(true);built.audio.dispose();
  const scene=built.scene;scene.physicsEnabled=false;scene.animationsEnabled=false;scene.particlesEnabled=false;scene.fogMode=Scene.FOGMODE_NONE;
  built.player.root.setEnabled(false);for(const mesh of scene.meshes)if(mesh.infiniteDistance)mesh.setEnabled(false);
  // The city map is drawn over the continent's, so on it the sea must stop at the city's own shore: west of
  // that the continent's map shows through. The continent map keeps the whole sea round the island.
  if(!continent){const sea=scene.getMeshByName('region-sea')!;sea.scaling.x=2;sea.position.x=-1630;}
  if(continent)built.revealContinent();
  const bounds=continent?continentCaptureBounds():atlasCaptureBounds();scene.activeCamera=createAtlasCamera(scene,bounds);
  // Where the city's scene has no ground its map is empty, so the continent's map under it shows.
  scene.clearColor=continent?Color4.FromHexString('#253c53ff'):new Color4(0,0,0,0);
  scene.imageProcessingConfiguration.applyByPostProcess=false;
  scene.imageProcessingConfiguration.exposure=1;scene.imageProcessingConfiguration.contrast=1;
  await scene.whenReadyAsync();if(!live)return;
  // Build shader variants for the capture camera without running a permanent second render loop.
  engine.setSize(1024,1024);
  for(let i=0;i<4;i++){scene.render();await new Promise<void>(r=>requestAnimationFrame(()=>r()));}
  receipt={image:`/maps/${name}.png`,size:1024,bounds,generatedAt:new Date().toISOString(),orientation:'north:+Z,east:-X',source:'createRegionScene'};
  metadata.textContent=JSON.stringify(receipt,null,2);status.textContent='生成完成 · 1024 × 1024 · 北方朝上';png.disabled=false;manifest.disabled=false;
 }catch(error){console.error(error);status.textContent='生成失敗，可以重新生成。';}finally{generate.disabled=false;generateContinent.disabled=false;}
};
generate.onclick=()=>bake(false);
generateContinent.onclick=()=>bake(true);
// Babylon follows the canvas's CSS size when the page resizes; the capture is always 1024.
const capture=()=>{engine.setSize(1024,1024);region!.scene.render();};
// North and south of the region only the sea's square reaches into the city's frame, over the continent's coast.
const clearMargins=(ctx:CanvasRenderingContext2D)=>{
 const b=atlasCaptureBounds(),px=1024/(b.maxZ-b.minZ),north=Math.ceil((b.maxZ-REGION_BOUNDS.maxZ)*px),south=Math.ceil((REGION_BOUNDS.minZ-b.minZ)*px);
 ctx.clearRect(0,0,1024,north);ctx.clearRect(0,1024-south,1024,south);
};
png.onclick=()=>{if(!region)return;capture();const out=document.createElement('canvas');out.width=out.height=1024;const ctx=out.getContext('2d')!;ctx.drawImage(canvas,0,0);if(name==='white-tide-atlas')clearMargins(ctx);out.toBlob(blob=>{if(blob)download(blob,`${name}.png`);},'image/png');};
manifest.onclick=()=>download(new Blob([JSON.stringify(receipt,null,2)],{type:'application/json'}),`${name}.json`);
window.addEventListener('pagehide',()=>{live=false;region?.dispose();engine.dispose();});
