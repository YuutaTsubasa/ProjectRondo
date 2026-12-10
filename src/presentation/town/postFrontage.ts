import type {Scene} from '@babylonjs/core/scene';
import {Mesh} from '@babylonjs/core/Meshes/mesh';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode';
import {CreateBox} from '@babylonjs/core/Meshes/Builders/boxBuilder';
import {CreateCylinder} from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import {CreateSphere} from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import {CreatePlane} from '@babylonjs/core/Meshes/Builders/planeBuilder';
import {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial';
import {Color3} from '@babylonjs/core/Maths/math.color';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import {PhysicsAggregate} from '@babylonjs/core/Physics/v2/physicsAggregate';
import {PhysicsShapeType} from '@babylonjs/core/Physics/v2/IPhysicsEnginePlugin';
import {drawSign} from '../parlor/parlorSign';
import {POST_FRONT,POST_OFFICE,POST_OFFICE_NAME} from '../../domain/post/postOffice';

/** How far the counter step stands out from the shop's wall (cityDressing's door reach past the model's face). */
const DOOR_GAP=.9;

/**
 * Marks 白石郵政 on the shop by the gate: a hanging signboard like the parlor's, a red pillar box on one side of
 * the shop window and a letter counter under the sign; the shop's door, off to one side, stays clear. Both collide.
 */
export async function createPostFrontage(scene:Scene):Promise<{casters:Mesh[]}>{
 const material=(name:string,hex:string,roughness=.7,metallic=0)=>{const m=new PBRMaterial('post-front-'+name,scene);m.albedoColor=Color3.FromHexString(hex).toLinearSpace();m.roughness=roughness;m.metallic=metallic;m.environmentIntensity=.18;return m;};
 const navy=material('navy','#23406e',.55),bronze=material('bronze','#a68b58',.4,.7),red=material('red','#b0302a',.45),wood=material('wood','#7d5f42',.6),paper=material('paper','#f4efe2',.8);
 // Built around a facade at local x 0 that faces +x, then turned onto the real wall.
 const root=new TransformNode('post-front',scene),meshes:Mesh[]=[];
 root.position.set(POST_OFFICE.x-POST_FRONT.x*DOOR_GAP,POST_OFFICE.y,POST_OFFICE.z-POST_FRONT.z*DOOR_GAP);
 root.rotation.y=-Math.atan2(POST_FRONT.z,POST_FRONT.x);
 const keep=<T extends Mesh>(mesh:T,mat:PBRMaterial)=>{mesh.material=mat;mesh.isPickable=false;meshes.push(mesh);return mesh;};
 const box=(name:string,x:number,y:number,z:number,w:number,h:number,d:number,mat:PBRMaterial)=>{const m=keep(CreateBox(name,{width:w,height:h,depth:d},scene),mat);m.position.set(x,y,z);return m;};
 const disc=(name:string,x:number,y:number,z:number,diameter:number,height:number,mat:PBRMaterial)=>{const m=keep(CreateCylinder(name,{diameter,height,tessellation:20},scene),mat);m.position.set(x,y,z);return m;};

 box('post-front-bracket',.45,4.6,0,.9,.08,.08,navy);
 for(const z of [-.7,.7])box('post-front-chain',.75,4.4,z,.03,.4,.03,bronze);
 box('post-front-board',.75,3.8,0,.08,.86,1.95,navy);
 const texture=await drawSign(scene,'post-front-sign',[POST_OFFICE_NAME],1024,384);
 const face=material('sign','#ffffff',.75);face.albedoTexture=texture;
 for(const side of [-1,1]){
  const plane=keep(CreatePlane('post-front-sign',{width:1.8,height:.68,sideOrientation:Mesh.BACKSIDE},scene),face);
  plane.position.set(.75+side*.045,3.8,0);plane.rotation.y=side*Math.PI/2;
 }

 // The pillar box: a red post on a stone-coloured foot, a gold band, a domed cap and a dark slot facing the street.
 const boxAt={x:.55,z:2.3};
 disc('post-box-foot',boxAt.x,.06,boxAt.z,.62,.12,bronze);
 disc('post-box-body',boxAt.x,.72,boxAt.z,.5,1.2,red);
 disc('post-box-band',boxAt.x,1.2,boxAt.z,.53,.07,bronze);
 const cap=keep(CreateSphere('post-box-cap',{diameter:.56,slice:.5,segments:14},scene),red);cap.position.set(boxAt.x,1.32,boxAt.z);
 box('post-box-slot',boxAt.x+.25,1.05,boxAt.z,.02,.05,.24,navy);

 // The counter: a wooden desk with a tray of letters.
 const deskAt={x:.6,z:.4};
 box('post-desk',deskAt.x,.5,deskAt.z,.62,1,1.3,wood);
 box('post-desk-top',deskAt.x,1.02,deskAt.z,.72,.05,1.42,navy);
 box('post-desk-tray',deskAt.x,1.08,deskAt.z-.25,.42,.06,.5,bronze);
 for(const [i,dy] of [.02,.05,.08].entries())box('post-desk-letter',deskAt.x+(i-1)*.02,1.11+dy,deskAt.z-.25+(i-1)*.03,.3,.02,.42,paper);

 for(const mesh of meshes){mesh.parent=root;mesh.computeWorldMatrix(true);}
 for(const [x,z,w,h,d] of [[boxAt.x,boxAt.z,.56,1.4,.56],[deskAt.x,deskAt.z,.72,1.1,1.42]] as const){
  // Each body is placed in world space rather than under the turned root, so the physics engine sees no parent.
  const body=CreateBox('post-front-body',{width:w,height:h,depth:d},scene);
  body.position.copyFrom(Vector3.TransformCoordinates(new Vector3(x,h/2,z),root.computeWorldMatrix(true)));body.rotation.y=root.rotation.y;
  body.isVisible=body.isPickable=false;
  new PhysicsAggregate(body,PhysicsShapeType.BOX,{mass:0,friction:.8},scene);
 }
 for(const mesh of meshes)mesh.freezeWorldMatrix();
 return {casters:meshes};
}
