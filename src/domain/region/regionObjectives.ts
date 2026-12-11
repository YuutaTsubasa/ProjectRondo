export interface RegionPoint {readonly x:number;readonly y:number;readonly z:number}
export interface PlacePoint {readonly id:string;readonly x:number;readonly z:number}
export const explorationObjective={title:'自由探索白色王城',detail:'想去哪就去哪。和接待員交談，就能挑戰 2D／3D 關卡。'};
/** A high flyover must not interact with an object on the ground. */
export function nearbyRegionPlace<T extends PlacePoint>(position:RegionPoint,places:readonly T[],heightAt:(x:number,z:number)=>number):T|undefined{
 if(![position.x,position.y,position.z].every(Number.isFinite))return;
 return places.filter(p=>Math.hypot(p.x-position.x,p.z-position.z)<=4&&Math.abs(position.y-heightAt(p.x,p.z)-1.2)<2.5)
  .sort((a,b)=>Math.hypot(a.x-position.x,a.z-position.z)-Math.hypot(b.x-position.x,b.z-position.z))[0];
}
