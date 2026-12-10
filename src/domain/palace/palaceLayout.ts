import source from '../../../public/palace/stage-1-1.json';
export interface PalacePoint { x: number; y: number }
export interface PalacePlatform extends PalacePoint { id: string; width: number; height: number }
/**
 * A solid that ping-pongs along one axis on the run clock. `x`/`y`/`width`/`height` describe the
 * rest position (progress 0); `travel` is the offset at progress 1, in metres with y up.
 */
export interface PalaceMovingPlatform extends PalacePlatform {
  travel: PalacePoint; seconds: number; phase: number;
}
/** Floor thorns: `x` is the centre, `y` the surface they grow from. Touching the body costs one health. */
export interface PalaceHazard extends PalacePoint { id: string; width: number; height: number }
export interface PalaceGuardSpawn extends PalacePoint {
 id:string; minX:number; maxX:number; kind?:'guard'|'azure-core';
 countsForScore?:boolean; respawnSeconds?:number;
}
export interface PalaceCheckpoint extends PalacePoint { id: string; spawnX: number; spawnY: number }
export interface PalaceLayout {
  width: number;
  platforms: readonly PalacePlatform[];
  /** World 2 only; absent or empty everywhere else. */
  movingPlatforms?: readonly PalaceMovingPlatform[];
  hazards?: readonly PalaceHazard[];
  guards: readonly PalaceGuardSpawn[];
  coins: readonly PalacePoint[];
  checkpoints: readonly PalaceCheckpoint[];
  goal: PalacePoint;
  spawn: PalacePoint;
}
/** Pinned ProjectAlmost runtime data: source pixels, grounded feet and airborne centers. */
export interface PalaceStageSource {
 id:string;rankTargets:{sTime:number;aTime:number;bTime:number;cTime:number};
 world:{width:number;height:number;tileSize:number};
 platforms:readonly {col:number;row:number;width:number;height:number}[];
 movingPlatforms?:readonly {id:string;col:number;row:number;width:number;height:number;axis:string;distance:number;durationMs:number;phase?:number}[];
 hazards?:readonly {id:string;type:string;x:number;surfaceY:number;width:number;height:number;orientation?:string}[];
 enemies:readonly {id:string;type?:string;x:number;y?:number;surfaceY?:number;patrolMinX:number;patrolMaxX:number;countsForScore?:boolean;respawnPolicy?:string;respawnDelayMs?:number}[];
 coins:readonly PalacePoint[];
 checkpoints:readonly {id:string;x:number;surfaceY:number;spawnX:number;spawnSurfaceY:number}[];
 goal:{x:number;surfaceY:number};playerSpawn:{x:number;surfaceY:number};
}
const scale=50;
/** ProjectAlmost's spike sprite sinks this many source pixels below the surface it stands on. */
const HAZARD_SINK=14;
/**
 * Heights are measured from the spawn surface, so every stage starts at y=0, where the side camera,
 * mist and backdrops are framed. World 1 always spawns at 512 px (the old fixed offset); World 2
 * spawns at 640 or 704 px.
 */
export function convertPalaceLayout(source:PalaceStageSource):PalaceLayout {
 const base=source.playerSpawn.surfaceY,tile=source.world.tileSize;
 const y=(sourceY:number)=>(base-sourceY)/scale;
 return {
  width:source.world.width/scale,
  platforms:source.platforms.map((p,i)=>({id:`platform-${i}`,x:p.col*tile/scale,y:y(p.row*tile),width:p.width*tile/scale,height:p.height*tile/scale})),
  movingPlatforms:(source.movingPlatforms??[]).map(p=>{
   if(p.axis!=='x'&&p.axis!=='y')throw new Error(`Invalid moving platform axis: ${p.id}`);
   if(!(p.durationMs>0)||!Number.isFinite(p.distance))throw new Error(`Invalid moving platform path: ${p.id}`);
   const travel=p.distance/scale,given=p.phase??0;
   const phase=!Number.isFinite(given)?0:given>=0&&given<1?given:(given%1+1)%1;
   // Source y grows downward: a positive vertical distance sinks.
   return {id:p.id,x:p.col*tile/scale,y:y(p.row*tile),width:p.width*tile/scale,height:p.height*tile/scale,
    travel:{x:p.axis==='x'?travel:0,y:p.axis==='y'?-travel:0},seconds:p.durationMs/1000,phase};
  }),
  hazards:(source.hazards??[]).map(h=>{
   if(h.type!=='spikes'||(h.orientation??'floor')!=='floor')throw new Error(`Unsupported palace hazard: ${h.id}`);
   return {id:h.id,x:h.x/scale,y:y(h.surfaceY),width:h.width/scale,height:h.height/scale};
  }),
  guards:source.enemies.map(g=>{
   const core=g.type==='azure-core',sourceY=core?g.y:g.surfaceY;
   if(!Number.isFinite(sourceY))throw new Error(`Invalid palace enemy coordinate: ${g.id}`);
   return {id:g.id,kind:core?'azure-core':'guard',x:g.x/scale,y:y(sourceY!),minX:g.patrolMinX/scale,maxX:g.patrolMaxX/scale,
    countsForScore:g.countsForScore??!core,respawnSeconds:(g.respawnPolicy??(core?'regenerate':'persistent'))==='regenerate'?(g.respawnDelayMs??1400)/1000:undefined};
  }),
  coins:source.coins.map(c=>({x:c.x/scale,y:y(c.y)})),
  checkpoints:source.checkpoints.map(c=>({id:c.id,x:c.x/scale,y:y(c.surfaceY),spawnX:clearOfThorns(c.spawnX/scale,y(c.spawnSurfaceY),source,y),spawnY:y(c.spawnSurfaceY)})),
  goal:{x:source.goal.x/scale,y:y(source.goal.surfaceY)},spawn:{x:source.playerSpawn.x/scale,y:y(source.playerSpawn.surfaceY)},
 };
}
/**
 * Three World 2 checkpoints respawn the player inside a thorn bed (2-2 late-ferry, 2-4 high-canopy,
 * 2-5 gauntlet-a). Step the respawn to the near side of the thorns, a body's width clear of them.
 */
function clearOfThorns(x:number,surface:number,source:PalaceStageSource,y:(sourceY:number)=>number):number {
 const half=.4,gap=.1; // PALACE_BODY_WIDTH/2 in palaceRun
 for(const raw of source.hazards??[]) {
  const h={id:raw.id,x:raw.x/scale,y:y(raw.surfaceY),width:raw.width/scale,height:raw.height/scale},body=palaceHazardBody(h);
  if(Math.abs(h.y-surface)>1e-9 || x+half<=body.left || x-half>=body.right)continue;
  x=x<h.x?body.left-half-gap:body.right+half+gap;
 }
 return x;
}
/** Ping-pong 0 → 1 → 0 over one period, offset by the platform's phase (ProjectAlmost's movingPlatform rule). */
export function palaceMovingProgress(platform:PalaceMovingPlatform,elapsed:number):number {
 const cycle=((Math.max(0,elapsed)/platform.seconds+platform.phase)%1+1)%1;
 return cycle<=.5?cycle*2:(1-cycle)*2;
}
/** The platform's box at a run time. */
export function palaceMovingPlatformAt(platform:PalaceMovingPlatform,elapsed:number):PalacePlatform {
 const progress=palaceMovingProgress(platform,elapsed);
 return {id:platform.id,x:platform.x+platform.travel.x*progress,y:platform.y+platform.travel.y*progress,width:platform.width,height:platform.height};
}
/**
 * The damaging part of floor thorns, as ProjectAlmost's hazard body: 86% of the width, and the band
 * from 36% to 92% down the sprite, whose bottom sinks HAZARD_SINK px under the surface.
 */
export function palaceHazardBody(h:PalaceHazard):{left:number;right:number;bottom:number;top:number} {
 const sink=HAZARD_SINK/scale,spriteTop=h.y+h.height-sink;
 return {left:h.x-h.width*.43,right:h.x+h.width*.43,top:spriteTop-h.height*.36,bottom:spriteTop-h.height*.92};
}
/** How far the thorns visibly rise above their surface. */
export function palaceHazardRise(h:PalaceHazard):number {return h.height-HAZARD_SINK/scale;}
/** Original 1-1 remains the default for existing entries and callers. */
export const PALACE_LAYOUT=convertPalaceLayout(source);
