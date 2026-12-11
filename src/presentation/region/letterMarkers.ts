import type {Scene} from '@babylonjs/core/scene';
import {Mesh} from '@babylonjs/core/Meshes/mesh';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode';
import {CreateCylinder} from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import {CreatePlane} from '@babylonjs/core/Meshes/Builders/planeBuilder';
import {CreateTorus} from '@babylonjs/core/Meshes/Builders/torusBuilder';
import {DynamicTexture} from '@babylonjs/core/Materials/Textures/dynamicTexture';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial';
import {Color3} from '@babylonjs/core/Maths/math.color';
import {VertexBuffer} from '@babylonjs/core/Buffers/buffer';
import {Constants} from '@babylonjs/core/Engines/constants';
import {MAX_LETTERS} from '../../domain/post/letterRound';

/** Where the envelope floats over a door, and how tall the beam is. */
const BADGE_Y=3.4,BEAM_HEIGHT=12;
const ICON_SIZE=256;

/** A white envelope with a red seal on a gold disc: the letter round's own mark, unlike the tracked place's "!". */
function drawEnvelope(scene:Scene):DynamicTexture{
 const texture=new DynamicTexture('letter-marker-icon',{width:ICON_SIZE,height:ICON_SIZE},scene,true);
 texture.hasAlpha=true;
 const ctx=texture.getContext() as CanvasRenderingContext2D|null;
 if(!ctx)return texture;
 const s=ICON_SIZE,mid=s/2;
 ctx.clearRect(0,0,s,s);
 ctx.fillStyle='#f2c64a';ctx.strokeStyle='#fff6d8';ctx.lineWidth=s*.04;
 ctx.beginPath();ctx.arc(mid,mid,s*.45,0,Math.PI*2);ctx.fill();ctx.stroke();
 const w=s*.56,h=s*.38,x=mid-w/2,y=mid-h/2;
 ctx.fillStyle='#fffdf4';ctx.strokeStyle='#23406e';ctx.lineWidth=s*.03;ctx.lineJoin='round';
 ctx.fillRect(x,y,w,h);ctx.strokeRect(x,y,w,h);
 ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(mid,y+h*.58);ctx.lineTo(x+w,y);ctx.stroke();
 ctx.fillStyle='#b0302a';ctx.beginPath();ctx.arc(mid,y+h*.58,s*.05,0,Math.PI*2);ctx.fill();
 texture.update();
 return texture;
}

/**
 * The houses still waiting for a letter: a warm beam and a floating envelope over each door. Depth tested,
 * not pickable, no physics or shadows; one set is built for the most letters a round can hold and reused.
 */
export function createLetterMarkers(scene:Scene){
 const material=(name:string,color:Color3,alpha:number)=>{
  const mat=new StandardMaterial(name,scene);mat.disableLighting=true;mat.emissiveColor=color;
  mat.alpha=alpha;mat.backFaceCulling=false;mat.disableDepthWrite=true;return mat;
 };
 const light=material('letter-marker-light',new Color3(1,.72,.25),.42);light.alphaMode=Constants.ALPHA_ADD;
 const icon=material('letter-marker-icon',Color3.White(),1);
 const texture=drawEnvelope(scene);icon.diffuseTexture=texture;icon.emissiveTexture=texture;icon.useAlphaFromDiffuseTexture=true;
 const beamTemplate=CreateCylinder('letter-marker-beam',{height:BEAM_HEIGHT,diameterBottom:1,diameterTop:1.8,tessellation:24,subdivisions:8,cap:Mesh.NO_CAP},scene);
 const positions=beamTemplate.getVerticesData(VertexBuffer.PositionKind)!;
 // The beam fades out upwards.
 const colors=Array.from({length:positions.length/3},(_,i)=>{const t=positions[i*3+1]/BEAM_HEIGHT+.5;return [1,1,1,Math.pow(1-t,2)*.75];}).flat();
 beamTemplate.setVerticesData(VertexBuffer.ColorKind,colors);beamTemplate.hasVertexAlpha=true;beamTemplate.material=light;beamTemplate.setEnabled(false);
 const markers=Array.from({length:MAX_LETTERS},(_,i)=>{
  const root=new TransformNode(`letter-marker-${i}`,scene);root.setEnabled(false);
  const beam=beamTemplate.clone(`letter-marker-beam-${i}`)!;beam.parent=root;beam.position.y=BEAM_HEIGHT/2;beam.setEnabled(true);
  const halo=CreateTorus(`letter-marker-halo-${i}`,{diameter:1.6,thickness:.04,tessellation:48},scene);halo.parent=root;halo.position.y=.06;halo.material=light;
  const badge=CreatePlane(`letter-marker-envelope-${i}`,{size:1,sideOrientation:Mesh.DOUBLESIDE},scene);
  badge.parent=root;badge.position.y=BADGE_Y;badge.billboardMode=Mesh.BILLBOARDMODE_ALL;badge.material=icon;
  for(const mesh of root.getChildMeshes()){mesh.isPickable=false;mesh.checkCollisions=false;}
  return {root,badge,halo};
 });
 let time=0;
 const observer=scene.onBeforeRenderObservable.add(()=>{
  if(!markers[0].root.isEnabled())return;
  time+=Math.min(.05,scene.getEngine().getDeltaTime()/1000);
  markers.forEach(({badge,halo},i)=>{badge.position.y=BADGE_Y+Math.sin(time*2+i)*.1;halo.scaling.setAll(1+Math.sin(time*1.6+i)*.08);});
 });
 scene.onDisposeObservable.add(()=>scene.onBeforeRenderObservable.remove(observer));
 return {
  /** Shows a marker on each door still waiting, and hides the rest. */
  show(doors:readonly {readonly x:number;readonly y:number;readonly z:number}[]){
   markers.forEach(({root},i)=>{
    const door=doors[i];root.setEnabled(!!door);
    if(door)root.position.set(door.x,door.y,door.z);
   });
  },
 };
}
