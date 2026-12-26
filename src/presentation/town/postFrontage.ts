import type {Scene} from '@babylonjs/core/scene';
import {Mesh} from '@babylonjs/core/Meshes/mesh';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode';
import {CreateBox} from '@babylonjs/core/Meshes/Builders/boxBuilder';
import type {AbstractMesh} from '@babylonjs/core/Meshes/abstractMesh';
import {CreatePlane} from '@babylonjs/core/Meshes/Builders/planeBuilder';
import {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial';
import {Color3} from '@babylonjs/core/Maths/math.color';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import {PhysicsAggregate} from '@babylonjs/core/Physics/v2/physicsAggregate';
import {PhysicsShapeType} from '@babylonjs/core/Physics/v2/IPhysicsEnginePlugin';
import {drawSign} from '../parlor/parlorSign';
import {loadUnitModel} from '../city/townModels';
import {createShopFront} from './shopFront';
import {POST_FRONT,POST_OFFICE,POST_OFFICE_NAME} from '../../domain/post/postOffice';

/** How far the counter step stands out from the shop's wall (cityDressing's door reach past the model's face). */
const DOOR_GAP=.9;

export const POST_PROPS=['post-box','post-counter'] as const;
/**
 * Marks 白石郵政 on the shop by the gate: a signboard hung on chains from two iron arms like the parlor's, a red pillar
 * box on one side of the shop window and a letter counter under the sign; the shop's door, off to one side, stays clear.
 * The box and the counter are Tripo models, and both collide.
 */
export async function createPostFrontage(scene:Scene):Promise<{casters:AbstractMesh[]}>{
 const material=(name:string,hex:string,roughness=.7,metallic=0)=>{const m=new PBRMaterial('post-front-'+name,scene);m.albedoColor=Color3.FromHexString(hex).toLinearSpace();m.roughness=roughness;m.metallic=metallic;m.environmentIntensity=.18;return m;};
 const navy=material('navy','#23406e',.55),bronze=material('bronze','#a68b58',.4,.7);
 // Built around a facade at local x 0 that faces +x, then turned onto the real wall.
 const root=new TransformNode('post-front',scene),meshes:Mesh[]=[];
 root.position.set(POST_OFFICE.x-POST_FRONT.x*DOOR_GAP,POST_OFFICE.y,POST_OFFICE.z-POST_FRONT.z*DOOR_GAP);
 root.rotation.y=-Math.atan2(POST_FRONT.z,POST_FRONT.x);
 const keep=<T extends Mesh>(mesh:T,mat:PBRMaterial)=>{mesh.material=mat;mesh.isPickable=false;meshes.push(mesh);return mesh;};
 const box=(name:string,x:number,y:number,z:number,w:number,h:number,d:number,mat:PBRMaterial)=>{const m=keep(CreateBox(name,{width:w,height:h,depth:d},scene),mat);m.position.set(x,y,z);return m;};

 box('post-front-board',.75,3.8,0,.08,.86,1.95,navy);
 const texture=await drawSign(scene,'post-front-sign',[POST_OFFICE_NAME],1024,384);
 const face=material('sign','#ffffff',.75);face.albedoTexture=texture;
 for(const side of [-1,1]){
  const plane=keep(CreatePlane('post-front-sign',{width:1.8,height:.68,sideOrientation:Mesh.BACKSIDE},scene),face);
  plane.position.set(.75+side*.045,3.8,0);plane.rotation.y=side*Math.PI/2;
 }

 // Two iron arms carry the board on chains, as at the parlor.
 const iron=material('iron','#2c3035',.45,.6);
 createShopFront(scene,'post-front',meshes,iron,bronze).signArms(4.62,.85,.7,4.23);
 // The pillar box and the letter counter are Tripo models, fronts to the street (local +x).
 const [pillar,counter]=await Promise.all(POST_PROPS.map(kind=>loadUnitModel(scene,`/continent/${kind}.glb`,kind)));
 const boxAt={x:.55,z:2.3,tall:1.45},deskAt={x:.55,z:.4,tall:1.5};
 const models:AbstractMesh[]=[];
 for(const mesh of meshes){mesh.parent=root;mesh.computeWorldMatrix(true);}
 const world=root.computeWorldMatrix(true);
 for(const [model,{x,z,tall}] of [[pillar,boxAt],[counter,deskAt]] as const){
  const at=Vector3.TransformCoordinates(new Vector3(x,0,z),world);
  models.push(model.place(at.x,at.y,at.z,tall,root.rotation.y+Math.PI/2));
 }
 for(const [x,z,w,h,d] of [[boxAt.x,boxAt.z,pillar.width*boxAt.tall,boxAt.tall,pillar.depth*boxAt.tall],[deskAt.x,deskAt.z,counter.depth*deskAt.tall,1.05,counter.width*deskAt.tall]] as const){
  // Each body is placed in world space rather than under the turned root, so the physics engine sees no parent.
  const body=CreateBox('post-front-body',{width:w,height:h,depth:d},scene);
  body.position.copyFrom(Vector3.TransformCoordinates(new Vector3(x,h/2,z),root.computeWorldMatrix(true)));body.rotation.y=root.rotation.y;
  body.isVisible=body.isPickable=false;
  new PhysicsAggregate(body,PhysicsShapeType.BOX,{mass:0,friction:.8},scene);
 }
 for(const mesh of meshes)mesh.freezeWorldMatrix();
 return {casters:[...meshes,...models]};
}
