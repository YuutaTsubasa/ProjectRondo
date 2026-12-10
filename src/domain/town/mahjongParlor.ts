import {CITY_MARKERS} from '../city/cityPlan';
import type {RegionPoint} from '../region/regionObjectives';

/** 白石台麻館 opens onto South Street, in the block just inside the gate. */
export const PARLOR_NAME='白石台麻館';
const marker=CITY_MARKERS.find(m=>m.id==='parlor')!;
/** Unit direction from the facade to the street, in X/Z. The spot stands PARLOR_DOOR_GAP out from the wall. */
export const PARLOR_FRONT={x:19/Math.hypot(19,4),z:4/Math.hypot(19,4)} as const;
export const PARLOR_DOOR_GAP=.95;
export const PARLOR_ENTRANCE={id:'parlor',x:marker.x,y:marker.y,z:marker.z} as const;
export const PARLOR_RETURN={x:marker.x+PARLOR_FRONT.x*.8,y:marker.y+1.3,z:marker.z+PARLOR_FRONT.z*.8} as const;
/** Leaving faces along the facade toward the gate, so the camera has room behind the player. */
export const PARLOR_RETURN_FACING={x:0,z:-1} as const;

/**
 * Room coordinates: metres, origin at the floor centre, door on -z. Side names here
 * are the room's own ('east' is its +x), not the world's compass. The room is built inside the region
 * world at PARLOR_ORIGIN, behind the western ridges where nothing in the city can see it, so entering is a short fade and
 * a teleport rather than a scene load.
 */
export const PARLOR_ROOM={minX:-6,maxX:6,minZ:-5,maxZ:5,height:4.2} as const;
export const PARLOR_SPAWN={x:0,y:1.2,z:-3.6} as const;
export const PARLOR_EXIT={x:0,z:-4.3} as const;
export const PARLOR_ORIGIN={x:1700,y:0,z:-150} as const;
export const toParlorRoom=(p:RegionPoint):RegionPoint=>({x:p.x-PARLOR_ORIGIN.x,y:p.y-PARLOR_ORIGIN.y,z:p.z-PARLOR_ORIGIN.z});
export const fromParlorRoom=(p:RegionPoint):RegionPoint=>({x:p.x+PARLOR_ORIGIN.x,y:p.y+PARLOR_ORIGIN.y,z:p.z+PARLOR_ORIGIN.z});
/** Where entering places the player, in world coordinates, facing into the room. */
export const PARLOR_ARRIVAL=fromParlorRoom({...PARLOR_SPAWN,y:1.3});
export const PARLOR_ARRIVAL_FACING={x:0,z:1} as const;
/** True when a world position is inside the parlor room. */
export const inParlor=(world:RegionPoint):boolean=>!outsideParlor(toParlorRoom(world));

export type ParlorSide='north'|'south'|'east'|'west';
export interface ParlorTable {readonly id:string;readonly x:number;readonly z:number}
export interface ParlorChair {readonly tableId:string;readonly side:ParlorSide;readonly x:number;readonly z:number;readonly yaw:number}
export const PARLOR_TABLE_SIZE=1;
export const PARLOR_TABLES:readonly ParlorTable[]=[
 {id:'south-west',x:-3,z:-.6},{id:'south-east',x:3,z:-.6},
 {id:'north-west',x:-3,z:2.8},{id:'north-east',x:3,z:2.8},
];
const SEAT_DISTANCE=.95;
const SIDES:readonly (readonly [ParlorSide,number,number])[]=[['north',0,1],['south',0,-1],['east',1,0],['west',-1,0]];
/** 一目元 hovers in the aisle seat of the back table, turned toward the aisle and the door (yaw: +z forward). */
export const PARLOR_HOST={tableId:'north-east',x:3-SEAT_DISTANCE,z:2.8,hover:.85,yaw:-.75*Math.PI} as const;

/** Chairs face their table; the host's seat stays empty for it to float in. */
export function parlorChairs():ParlorChair[]{
 return PARLOR_TABLES.flatMap(table=>SIDES
  .filter(([side])=>!(table.id===PARLOR_HOST.tableId&&side==='west'))
  .map(([side,dx,dz])=>({tableId:table.id,side,x:table.x+dx*SEAT_DISTANCE,z:table.z+dz*SEAT_DISTANCE,yaw:Math.atan2(-dx,-dz)})));
}

export type ParlorSpot='host'|'exit';
const finite=(p:RegionPoint)=>[p.x,p.y,p.z].every(Number.isFinite);
/** Like the outdoor interactions, a jump high above a spot does not reach it. */
export function nearbyParlorSpot(position:RegionPoint):ParlorSpot|undefined{
 if(!finite(position)||Math.abs(position.y-1.2)>1.5)return;
 const host=Math.hypot(position.x-PARLOR_HOST.x,position.z-PARLOR_HOST.z),exit=Math.hypot(position.x-PARLOR_EXIT.x,position.z-PARLOR_EXIT.z);
 if(host<=2.2&&host<exit)return 'host';
 if(exit<=1.6)return 'exit';
}
export function outsideParlor(position:RegionPoint):boolean{
 return !finite(position)||position.y< -1||position.y>PARLOR_ROOM.height+2
  ||position.x<PARLOR_ROOM.minX||position.x>PARLOR_ROOM.maxX||position.z<PARLOR_ROOM.minZ||position.z>PARLOR_ROOM.maxZ;
}

export const PARLOR_TALKS=['ichimoku_first','ichimoku_rules','ichimoku_bluff','ichimoku_nap'] as const;
export type ParlorTalkId=typeof PARLOR_TALKS[number];
/** The first conversation is the introduction; later visits cycle through the other topics. */
export function parlorTalk(previousTalks:number):ParlorTalkId{
 if(!Number.isInteger(previousTalks)||previousTalks<=0)return PARLOR_TALKS[0];
 return PARLOR_TALKS[1+(previousTalks-1)%(PARLOR_TALKS.length-1)];
}
