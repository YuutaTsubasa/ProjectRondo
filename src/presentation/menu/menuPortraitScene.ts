import {Scene} from '@babylonjs/core/scene';
import type {AbstractEngine} from '@babylonjs/core/Engines/abstractEngine';
import {FreeCamera} from '@babylonjs/core/Cameras/freeCamera';
import {Color3,Color4} from '@babylonjs/core/Maths/math.color';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import {DirectionalLight} from '@babylonjs/core/Lights/directionalLight';
import {HemisphericLight} from '@babylonjs/core/Lights/hemisphericLight';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode';
import {LoadAssetContainerAsync} from '@babylonjs/core/Loading/sceneLoader';
import type {AssetContainer} from '@babylonjs/core/assetContainer';
import '@babylonjs/loaders/glTF';
import {HEROES,type Hero} from '../../domain/hero';
import {PLAYER_HERO,PLAYER_MODELS} from '../babylon/playerModel';
import {waitForSceneReadiness} from '../babylon/sceneReadiness';
import {applyPlayerMaterials} from '../babylon/playerMaterials';
import {applyPortraitPainting} from './portraitPainting';
import {attachPlayerBlink} from '../babylon/playerBlink';
import {attachSecondaryMotion} from '../babylon/secondaryMotion';
import {attachRigidSkinnedMeshes} from '../babylon/rigidAttachments';
import {measureSkinnedSole} from '../babylon/skinnedSole';

/** `choose` stands both knights side by side for a new journey to pick one. */
export type PortraitPose='menu'|'loading'|'choose';
/** A warm-up that has not compiled by then is dropped and retried by the next portrait screen. */
const PRIME_TIMEOUT_MS=30_000;
/** Where each knight stands while a journey is choosing, and how far one not being looked at turns away. */
const CHOOSE_X:Readonly<Record<Hero,number>>={male:-.33,female:.33};
const LOOK_AWAY=.85;

interface Figure {
 readonly hero:Hero;readonly holder:TransformNode;readonly ready:Promise<void>;
 container?:AssetContainer;releaseBlink?:()=>void;releaseSecondary?:()=>void;releasePainting?:()=>void;
 loaded:boolean;dropped:boolean;
 /** Stood in its place at least once: a knight that has just appeared is put there, not slid in. */
 placed:boolean;
}

/** A presentation-only scene: no physics, gameplay input or camera controls. */
export function createMenuPortraitScene(engine:AbstractEngine,initial:Hero=PLAYER_HERO){
 const scene=new Scene(engine);scene.useRightHandedSystem=true;
 scene.clearColor=new Color4(0,0,0,0);
 const camera=new FreeCamera('portraitCamera',new Vector3(2.2,1.45,3.4),scene);
 camera.minZ=.02;camera.maxZ=20;camera.fov=.42;scene.activeCamera=camera;
 const key=new DirectionalLight('portraitSun',new Vector3(-.5,-.65,-1),scene);
 key.intensity=1.5;key.diffuse=new Color3(1,.96,.89);
 const fill=new HemisphericLight('portraitFill',new Vector3(0,1,0),scene);
 fill.intensity=.8;fill.diffuse=new Color3(.83,.91,1);fill.groundColor=new Color3(.35,.4,.52);
 let disposed=false,active=false,reduced=false,dirty=true,snap=false,pose:PortraitPose='menu';
 let hero=initial,focus:Hero|null=null;
 const target=new Vector3(0,1.03,0);
 const positions={menu:new Vector3(2.2,1.45,3.4),loading:new Vector3(-1.65,1.64,1.02),choose:new Vector3(.45,1.25,7)};
 const targets={menu:new Vector3(0,1.03,0),loading:new Vector3(0,1.57,0),choose:new Vector3(.17,.8,0)};
 camera.setTarget(target);
 const figures=new Map<Hero,Figure>();
 /** A framing set by `aim`, in place of the pose's; only the portrait render tool uses it. */
 let aimed:{position:Vector3;target:Vector3}|undefined;

 function drop(figure:Figure){
  if(figure.dropped)return;figure.dropped=true;figures.delete(figure.hero);
  figure.releaseBlink?.();figure.releaseSecondary?.();figure.releasePainting?.();
  figure.container?.dispose();figure.holder.dispose();
 }
 function dispose(){
  if(disposed)return;disposed=true;
  for(const figure of [...figures.values()])drop(figure);
  scene.dispose();
 }
 function load(next:Hero):Figure{
  const existing=figures.get(next);if(existing)return existing;
  const model=PLAYER_MODELS[next],holder=new TransformNode(`portrait:${next}`,scene);
  holder.setEnabled(false);
  const figure:Figure={hero:next,holder,loaded:false,dropped:false,placed:false,ready:LoadAssetContainerAsync(model.url,scene).then(asset=>{
   if(disposed||figure.dropped){asset.dispose();return;}
   figure.container=asset;asset.addAllToScene();
   const roots=[...asset.meshes,...asset.transformNodes].filter(node=>!node.parent);
   for(const root of roots)root.parent=holder;
   for(const mesh of asset.meshes)mesh.alwaysSelectAsActiveMesh=true;
   applyPlayerMaterials(asset.meshes,scene);
   figure.releasePainting=applyPortraitPainting(scene,camera,asset.meshes);
   holder.setEnabled(true);
   const bounds=holder.getHierarchyBoundingVectors(true),height=bounds.max.y-bounds.min.y;
   if(height>0)holder.scaling.setAll(model.height/height);
   for(const animation of asset.animationGroups)animation.stop();
   const idle=asset.animationGroups.find(group=>/idle/i.test(group.name));
   if(!idle)throw new Error('Player portrait requires an Idle animation');
   idle.play(true);idle.goToFrame(idle.from);
   const skinned=asset.meshes.filter(mesh=>mesh.skeleton&&mesh.getTotalVertices()>0);
   holder.position.y-=skinned.length?measureSkinnedSole(skinned):holder.getHierarchyBoundingVectors(true).min.y;
   attachRigidSkinnedMeshes(asset.meshes);
   figure.releaseBlink=attachPlayerBlink(scene,asset.meshes);
   figure.releaseSecondary=attachSecondaryMotion(scene,asset.transformNodes,model.secondaryMotion,()=>({offGround:false,verticalSpeed:0}),undefined,holder);
   figure.loaded=true;dirty=true;settle();
  })};
  figures.set(next,figure);
  return figure;
 }
 /** A knight neither shown nor being chosen is let go, so the portrait holds one model outside the choice. */
 function settle(){
  if(pose==='choose'){for(const each of HEROES)load(each).ready.catch(error=>console.warn(`3D portrait of the ${each} knight is unavailable.`,error));return;}
  const shown=load(hero);
  if(shown.loaded)for(const figure of [...figures.values()])if(figure!==shown)drop(figure);
 }
 const first=load(initial);
 const ready=first.ready.catch(error=>{if(!disposed)dispose();throw error;});

 /** Each frame: who stands where, and which way each faces. Facing eases like the camera does. */
 function place(blend:number){
  for(const figure of figures.values()){
   if(!figure.loaded)continue;
   const choosing=pose==='choose',shown=choosing||figure.hero===hero;
   figure.holder.setEnabled(shown);if(!shown)continue;
   const x=choosing?CHOOSE_X[figure.hero]:0,ease=figure.placed?blend:1;figure.placed=true;
   figure.holder.position.x+=(x-figure.holder.position.x)*ease;
   const toCamera=Math.atan2(positions.choose.x-x,positions.choose.z);
   const away=x<0?-LOOK_AWAY:LOOK_AWAY;
   const yaw=!choosing?0:focus===figure.hero?toCamera:toCamera+(focus===null?away*.55:away);
   figure.holder.rotation.y+=(yaw-figure.holder.rotation.y)*ease;
  }
 }

 return {scene,ready,dispose,
  setPresentation(next:PortraitPose,visible:boolean,reduceMotion:boolean){
   if(disposed)return;
   if(pose!==next||active!==visible||reduced!==reduceMotion)dirty=true;
   if(active!==visible||reduced!==reduceMotion)scene.resetLastAnimationTimeFrame();
   pose=next;active=visible;reduced=reduceMotion;scene.animationsEnabled=!reduced;
   settle();
  },
  /** The knight the menu, loading screen and results show: the saved journey's, or the one just chosen. */
  setHero(next:Hero){if(disposed||hero===next)return;hero=next;dirty=true;settle();},
  /** While choosing, the knight being pointed at turns to look at the player; null when neither is. */
  setFocus(next:Hero|null){if(disposed||focus===next)return;focus=next;dirty=true;},
  invalidate(){dirty=true;},
  /** Frames the camera at `position` looking at `target`, instead of the pose's framing, from the next render.
   * For tools/portrait, which renders the HUD and dialogue portraits from the knights. */
  aim(position:Vector3,target:Vector3){aimed={position:position.clone(),target:target.clone()};snap=true;dirty=true;},
  /** Released by its screen: the next show must restart the animation clock, not catch up the gap. */
  hide(){if(disposed)return;active=false;},
  /** A new screen took the portrait over: frame its pose at once instead of gliding from the last screen's. */
  snapToPose(){snap=true;dirty=true;},
  /** Compile the portrait's effects while hidden, before a screen shows it. Asynchronous (parallel
   * shader compile where available) rather than a blocking render, since a warm-up runs during play. */
  async prime(){
   if(disposed||![...figures.values()].some(figure=>figure.loaded))return;
   // Babylon's own wait never settles once the scene is disposed or never becomes ready; this one
   // resolves on dispose and rejects after its timeout, so a warm-up always finishes.
   const released=new AbortController(),watch=scene.onDisposeObservable.addOnce(()=>released.abort());
   try{await waitForSceneReadiness(scene,released.signal,'3D portrait shaders were not ready before the warm-up timeout.',PRIME_TIMEOUT_MS);}
   finally{scene.onDisposeObservable.remove(watch);}
   dirty=true;
  },
  render(){
   if(disposed||!active||reduced&&!dirty)return;
   if(![...figures.values()].some(figure=>figure.loaded))return;
   const blend=reduced||snap?1:1-Math.exp(-Math.min(.05,engine.getDeltaTime()/1000)*9);snap=false;
   Vector3.LerpToRef(camera.position,aimed?.position??positions[pose],blend,camera.position);
   Vector3.LerpToRef(target,aimed?.target??targets[pose],blend,target);camera.setTarget(target);
   place(blend);
   // A reduced-motion render is a still pose, including the independently driven blink.
   for(const figure of figures.values()){
    if(!figure.container)continue;
    if(reduced){figure.releaseBlink?.();figure.releaseBlink=undefined;}
    else if(!figure.releaseBlink)figure.releaseBlink=attachPlayerBlink(scene,figure.container.meshes);
   }
   scene.render();dirty=false;
  },
 };
}
