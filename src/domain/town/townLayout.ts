import {townSurfaceHeight} from './townTerraces';
export type TownBuildingKind = 'house' | 'shop' | 'tower' | 'gate' | 'arcade';
export interface TownBuilding { readonly id:string; readonly kind:TownBuildingKind; readonly x:number; readonly z:number; readonly yaw:number; readonly height:number; readonly baseY?:number }
/** East (the sea) is -X: scenes are right-handed, so a player facing north (+Z) has -X on their right. */
export const TOWN_BOUNDS={minX:-64,maxX:84,minZ:-63,maxZ:291} as const;
export const TOWN_SPAWN = {x:0,y:1.2,z:-54} as const;
export const TOWN_BUILDINGS:readonly TownBuilding[] = [
 ...[-25,-10,5].flatMap((z,i)=>[
  {id:`west-house-${i}`,kind:'house' as const,x:13,z,yaw:-Math.PI/2,height:9},
  {id:`east-house-${i}`,kind:'house' as const,x:-13,z,yaw:Math.PI/2,height:9},
 ]),
 {id:'plaza-shop-west',kind:'shop',x:16,z:24,yaw:-Math.PI/2,height:9.5},
 {id:'plaza-shop-north',kind:'shop',x:-15,z:40,yaw:Math.PI,height:9.5},
 {id:'city-gate',kind:'gate',x:0,z:-43,yaw:Math.PI,height:11},
 ...[-18,-24,-30].map((x,i)=>({id:'sea-arcade-'+i,kind:'arcade' as const,x,z:24,yaw:0,height:6})),
 ...[56,50,44].map((x,i)=>({id:'upper-arcade-'+i,kind:'arcade' as const,x,z:52,yaw:0,height:5.6,baseY:12})),
 {id:'royal-tower',kind:'tower',x:0,z:43,yaw:Math.PI,height:23},
];
export function outsideTown(x:number,y:number,z:number):boolean {
 return ![x,y,z].every(Number.isFinite)||y < -3||y>100||townSurfaceHeight(x,z)===null;
}
export function townLocation(x:number,z:number):string {
 if(z>=277)return '王宮觀海臺 · PALACE SEA TERRACE';
 if(z>=229)return x<=-18?'海風迴廊 · SEA CLOISTER':'白光大廳 · HALL OF LIGHT';
 if(z>=209)return '王宮中庭 · PALACE COURTYARD';
 if(z>=169)return '王宮前庭 · ROYAL FORECOURT';
 if(z>=115)return '白石居住區 · IVORY QUARTER';
 if(z>=91)return '階庭花園 · TERRACE GARDENS';
 if(z>=57)return '潮光商店街 · TIDELIGHT MARKET';
 return x > 41 ? (z > 44 ? '潮光眺望廊 · SEA OVERLOOK' : '王城階庭 · TERRACE GARDEN') : z < -38 ? '王城入口 · CITY GATE' : x< -27 ? '海風步道 · SEAFRONT' : z>13 ? '白塔廣場 · TOWER SQUARE' : '白石街 · IVORY STREET';
}
