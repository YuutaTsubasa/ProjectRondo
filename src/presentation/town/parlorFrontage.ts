import type {Scene} from '@babylonjs/core/scene';
import {Mesh} from '@babylonjs/core/Meshes/mesh';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode';
import {CreateBox} from '@babylonjs/core/Meshes/Builders/boxBuilder';
import {CreatePlane} from '@babylonjs/core/Meshes/Builders/planeBuilder';
import {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial';
import {Color3} from '@babylonjs/core/Maths/math.color';
import {drawSign} from '../parlor/parlorSign';
import {createShopFront} from './shopFront';
import {PARLOR_DOOR_GAP,PARLOR_ENTRANCE,PARLOR_FRONT,PARLOR_NAME} from '../../domain/town/mahjongParlor';

/** Marks the parlor's door from the street: a signboard hung on chains from two iron arms, and a red lantern either side of the modelled door. */
export async function createParlorFrontage(scene:Scene):Promise<{casters:Mesh[]}>{
 const material=(name:string,hex:string,roughness=.7,metallic=0)=>{const m=new PBRMaterial('parlor-front-'+name,scene);m.albedoColor=Color3.FromHexString(hex).toLinearSpace();m.roughness=roughness;m.metallic=metallic;m.environmentIntensity=.18;return m;};
 const wood=material('wood','#4b3524',.55),bronze=material('bronze','#a68b58',.4,.7);
 // Built around a facade at local x 0 that faces +x, then turned onto the real wall.
 // The house's front stands .28 m out of that line: its pilasters, and its wall just behind them.
 const root=new TransformNode('parlor-front',scene),facadeX=.25,z=0,meshes:Mesh[]=[];
 root.position.set(PARLOR_ENTRANCE.x-PARLOR_FRONT.x*PARLOR_DOOR_GAP,PARLOR_ENTRANCE.y,PARLOR_ENTRANCE.z-PARLOR_FRONT.z*PARLOR_DOOR_GAP);
 root.rotation.y=-Math.atan2(PARLOR_FRONT.z,PARLOR_FRONT.x);
 const box=(name:string,x:number,y:number,dz:number,w:number,h:number,d:number,mat:PBRMaterial)=>{const m=CreateBox(name,{width:w,height:h,depth:d},scene);m.position.set(x,y,z+dz);m.material=mat;m.isPickable=false;meshes.push(m);return m;};
 box('parlor-front-board',facadeX+.75,3.8,0,.08,.86,1.95,wood);
 const texture=await drawSign(scene,'parlor-front-sign',[PARLOR_NAME],1024,384);
 const face=material('sign','#ffffff',.75);face.albedoTexture=texture;
 for(const side of [-1,1]){
  const plane=CreatePlane('parlor-front-sign',{width:1.8,height:.68,sideOrientation:Mesh.BACKSIDE},scene);
  plane.position.set(facadeX+.75+side*.045,3.8,z);plane.rotation.y=side*Math.PI/2;plane.material=face;plane.isPickable=false;meshes.push(plane);
 }
 const iron=material('iron','#2c3035',.45,.6),front=createShopFront(scene,'parlor-front',meshes,iron,bronze,facadeX);
 // Two iron arms carry the board on chains; a lantern hangs either side of the door.
 front.signArms(4.62,.85,.7,4.23);
 for(const dz of [-1.15,1.15])front.lantern(dz,2.7,.42);
 for(const mesh of meshes){mesh.parent=root;mesh.freezeWorldMatrix();}
 return {casters:meshes};
}
