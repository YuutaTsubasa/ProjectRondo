import {expect,it} from 'vitest';
import {buildCityGeometry,type Triangles} from '../../src/presentation/city/cityGeometry';

type Flat={readonly y:(x:number,z:number)=>number|null;readonly color:string;readonly lean:readonly[number,number];readonly box:readonly number[]};
/** Upward faces as height functions over the map. */
function floors({positions:p,normals,colors}:Triangles):Flat[]{
 const result:Flat[]=[];
 for(let i=0;i<p.length;i+=9){
  if(normals[i+1]<.8)continue;
  const [ax,ay,az,bx,by,bz,cx,cy,cz]=p.slice(i,i+9),area=(bz-cz)*(ax-cx)+(cx-bx)*(az-cz);
  if(Math.abs(area)<1e-6)continue;
  result.push({lean:[normals[i],normals[i+2]],color:String(colors.slice(i/9*12,i/9*12+3)),box:[Math.min(ax,bx,cx),Math.max(ax,bx,cx),Math.min(az,bz,cz),Math.max(az,bz,cz)],
   y:(x,z)=>{const u=((bz-cz)*(x-cx)+(cx-bx)*(z-cz))/area,v=((cz-az)*(x-cx)+(ax-cx)*(z-cz))/area;return u<0||v<0||u+v>1?null:u*ay+v*by+(1-u-v)*cy;}});
 }
 return result;
}
/** Places, half a metre apart, where two differently coloured floors lie in the same plane and would flicker. A slope rising out of a floor only crosses it along a line, which does not flicker. */
export function flicker(source:Triangles,gap=.012):string[]{
 const STEP=.5,cells=new Map<string,Flat[]>(),found=new Map<string,number>();
 for(const flat of floors(source))for(let x=Math.ceil(flat.box[0]/STEP);x*STEP<=flat.box[1];x++)for(let z=Math.ceil(flat.box[2]/STEP);z*STEP<=flat.box[3];z++){const key=`${x},${z}`,list=cells.get(key);if(list)list.push(flat);else cells.set(key,[flat]);}
 for(const [key,list] of cells){
  const [x,z]=key.split(',').map(v=>Number(v)*STEP+.013),at=list.map(f=>({y:f.y(x,z),color:f.color,lean:f.lean})).filter(f=>f.y!==null) as {y:number;color:string;lean:readonly[number,number]}[];
  const clash=at.find((a,i)=>at.slice(i+1).some(b=>a.color!==b.color&&Math.abs(a.y-b.y)<gap&&Math.hypot(a.lean[0]-b.lean[0],a.lean[1]-b.lean[1])<.03)&&!at.some(c=>c.y>a.y+gap&&c.y<a.y+1));
  if(clash){const where=`${Math.round(x/8)*8},${Math.round(z/8)*8} y${clash.y.toFixed(1)}`;found.set(where,(found.get(where)??0)+1);}
 }
 return [...found].map(([where,count])=>`${where} x${count}`);
}

it('lays no two street surfaces in the same plane',()=>{
 const {solid,paint}=buildCityGeometry(false,true);
 expect(flicker({positions:[...solid.positions,...paint.positions],normals:[...solid.normals,...paint.normals],colors:[...solid.colors,...paint.colors]})).toEqual([]);
},30_000);
