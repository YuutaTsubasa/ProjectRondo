import { SWORD_ACTIVE_END, SWORD_ACTIVE_START, SWORD_DURATION } from '../hub/character/swordAttack';
import { PALACE_LAYOUT, palaceHazardBody, palaceMovingPlatformAt, type PalaceLayout, type PalacePlatform, type PalacePoint } from './palaceLayout';

export const PALACE_BODY_WIDTH = .8;
export const PALACE_BODY_HEIGHT = 1.9;
const HALF = PALACE_BODY_WIDTH / 2;
const EPS = 1e-6;
export interface PalacePlayer extends PalacePoint {
  vx:number; vy:number; facing:1|-1; grounded:boolean; airJumpSpent:boolean;
  jumpBuffer:number; coyote:number; health:number; invulnerable:number; hurt:number; deadFor:number;
  swordSeconds:number|null; swordHits:string[];
  homing:{targetId:string;seconds:number;lastClear:PalacePoint}|null; airJumped:boolean; bounced:boolean;
}
export interface PalaceGuard extends PalacePoint { id:string; kind?:'guard'|'azure-core'; direction:1|-1; defeated:boolean; defeatedFor:number }
export interface PalaceRun {
  player:PalacePlayer; guards:PalaceGuard[]; collected:number[]; checkpoint:number;
  elapsed:number; deaths:number; damageTaken:number; falls:number; reachedCheckpoints:number[]; finished:boolean;
}
export interface PalaceInput { axis:number; jump:boolean; attack:boolean; dt:number }
function playerAt(point:PalacePoint):PalacePlayer {
  return {...point,vx:0,vy:0,facing:1,grounded:true,airJumpSpent:false,jumpBuffer:0,coyote:.12,
    health:3,invulnerable:0,hurt:0,deadFor:0,swordSeconds:null,swordHits:[],homing:null,airJumped:false,bounced:false};
}
export function createPalaceRun(layout:PalaceLayout=PALACE_LAYOUT):PalaceRun {
  const player=playerAt(layout.spawn); player.grounded=supported(player,palaceSolids(layout,0)); player.coyote=player.grounded?.12:0;
  return {player,guards:layout.guards.map(g=>({id:g.id,kind:g.kind,x:g.x,y:g.y,direction:1,defeated:false,defeatedFor:0})),
    collected:[],checkpoint:-1,elapsed:0,deaths:0,damageTaken:0,falls:0,reachedCheckpoints:[],finished:false};
}
/** Every solid at a run time: static platforms first, then moving ones where the clock puts them. */
export function palaceSolids(l:PalaceLayout,elapsed:number):readonly PalacePlatform[] {
  const moving=l.movingPlatforms;
  return moving?.length?[...l.platforms,...moving.map(m=>palaceMovingPlatformAt(m,elapsed))]:l.platforms;
}
function overlapsX(p:PalacePoint,b:PalacePlatform):boolean {return p.x+HALF>b.x+EPS && p.x-HALF<b.x+b.width-EPS;}
function supported(p:PalacePlayer,solids:readonly PalacePlatform[]):boolean {
  return solids.some(b=>Math.abs(p.y-b.y)<EPS && overlapsX(p,b));
}
/**
 * Moving platforms act before the player does: a rider (standing on the top, not rising) is
 * carried by the platform's step, and a platform that sweeps into the body pushes it out on the
 * side it came from. Carrying never drags the rider into a static wall.
 */
function carry(p:PalacePlayer,l:PalaceLayout,from:number,to:number):void {
  for(const m of l.movingPlatforms!) {
    const a=palaceMovingPlatformAt(m,from),b=palaceMovingPlatformAt(m,to),dx=b.x-a.x,dy=b.y-a.y;
    if(!dx && !dy)continue;
    if(p.vy<=0 && Math.abs(p.y-a.y)<EPS && overlapsX(p,a)) {
      p.y=b.y;p.x+=dx;
      for(const wall of l.platforms) {
        if(!overlapsX(p,wall) || p.y>=wall.y-EPS || p.y+PALACE_BODY_HEIGHT<=wall.y-wall.height+EPS)continue;
        p.x=dx>0?wall.x-HALF:wall.x+wall.width+HALF;
      }
      continue;
    }
    if(!overlapsX(p,b) || p.y>=b.y-EPS || p.y+PALACE_BODY_HEIGHT<=b.y-b.height+EPS)continue;
    if(p.y>=a.y-EPS || (!dx && dy>0)) {p.y=b.y;p.vy=Math.max(0,p.vy);}
    else if(p.y+PALACE_BODY_HEIGHT<=a.y-a.height+EPS || !dx) {p.y=b.y-b.height-PALACE_BODY_HEIGHT;p.vy=Math.min(0,p.vy);}
    else p.x=dx>0?b.x+b.width+HALF:b.x-HALF;
  }
}
/** Sword attacks retain solid occlusion; Homing intentionally phases through solids. */
function clearLine(a:PalacePoint,b:PalacePoint,solids:readonly PalacePlatform[]):boolean {
  return !solids.some(box=>{
    let near=0,far=1;
    for(const [origin,delta,min,max] of [[a.x,b.x-a.x,box.x+EPS,box.x+box.width-EPS],[a.y,b.y-a.y,box.y-box.height+EPS,box.y-EPS]]) {
      if(Math.abs(delta)<EPS) { if(origin<=min || origin>=max) return false; }
      else { const t1=(min-origin)/delta,t2=(max-origin)/delta; near=Math.max(near,Math.min(t1,t2));far=Math.min(far,Math.max(t1,t2));if(near>=far)return false; }
    }
    return near<far && far>0 && near<1;
  });
}
function center(p:PalacePoint):PalacePoint {return {x:p.x,y:p.y+PALACE_BODY_HEIGHT/2};}
/** Enemy storage uses feet for guards, centers for floating cores. */
export function palaceTargetPoint(g:PalaceGuard):PalacePoint {return {x:g.x,y:g.kind==='azure-core'?g.y-PALACE_BODY_HEIGHT/2:g.y};}
export function palaceEnemyScore(state:PalaceRun,layout:PalaceLayout=PALACE_LAYOUT):{defeated:number;target:number} {
 const scored=layout.guards.filter(g=>g.countsForScore!==false);
 return {target:scored.length,defeated:scored.filter(g=>state.guards.some(s=>s.id===g.id&&s.defeated)).length};
}
function targetFor(p:PalacePlayer,guards:PalaceGuard[]):PalaceGuard|undefined {
  return guards.filter(g=>!g.defeated && (g.x-p.x)*p.facing>0 && Math.hypot(g.x-p.x,palaceTargetPoint(g).y-p.y)<=12)
    .sort((a,b)=>Math.hypot(a.x-p.x,palaceTargetPoint(a).y-p.y)-Math.hypot(b.x-p.x,palaceTargetPoint(b).y-p.y))[0];
}
/** The reticle and attack input share this exact eligibility decision. */
export function selectPalaceTarget(state:PalaceRun,_layout:PalaceLayout=PALACE_LAYOUT):string|null {
  const p=state.player;
  if(state.finished || p.health<=0 || p.grounded || p.hurt>0 || p.swordSeconds!==null)return null;
  if(p.homing)return state.guards.some(g=>g.id===p.homing!.targetId && !g.defeated)?p.homing.targetId:null;
  return targetFor(p,state.guards)?.id??null;
}
function insideSolid(p:PalacePoint,solids:readonly PalacePlatform[]):boolean {
  return solids.some(b=>p.x+HALF>b.x+EPS && p.x-HALF<b.x+b.width-EPS
    && p.y<b.y-EPS && p.y+PALACE_BODY_HEIGHT>b.y-b.height+EPS);
}
function move(p:PalacePlayer,solids:readonly PalacePlatform[],dt:number):boolean {
  let blocked=false;
  const oldX=p.x,nextX=p.x+p.vx*dt;
  p.x=nextX;
  for(const b of solids) {
    if(p.y>=b.y-EPS || p.y+PALACE_BODY_HEIGHT<=b.y-b.height+EPS)continue;
    if(p.vx>0 && oldX+HALF<=b.x+EPS && p.x+HALF>=b.x) {p.x=b.x-HALF;p.vx=0;blocked=true;}
    else if(p.vx<0 && oldX-HALF>=b.x+b.width-EPS && p.x-HALF<=b.x+b.width) {p.x=b.x+b.width+HALF;p.vx=0;blocked=true;}
  }
  const oldY=p.y; p.y+=p.vy*dt;p.grounded=false;
  for(const b of solids) {
    if(p.x+HALF<=b.x+EPS || p.x-HALF>=b.x+b.width-EPS)continue;
    if(p.vy<=0 && oldY>=b.y-EPS && p.y<=b.y) {p.y=b.y;p.vy=0;p.grounded=true;blocked=true;}
    else if(p.vy>0 && oldY+PALACE_BODY_HEIGHT<=b.y-b.height+EPS && p.y+PALACE_BODY_HEIGHT>=b.y-b.height) {p.y=b.y-b.height-PALACE_BODY_HEIGHT;p.vy=0;blocked=true;}
  }
  p.grounded ||= supported(p,solids) && p.vy<=0;
  return blocked;
}
function defeat(g:PalaceGuard):void {g.defeated=true;g.defeatedFor=0;}
function die(s:PalaceRun):void {s.player.health=0;s.player.deadFor=.7;s.player.homing=null;s.player.swordSeconds=null;s.player.vx=0;s.player.vy=0;s.deaths++;}
/** Guards and thorns hurt alike: one health, knockback away from the source, a short invulnerability. */
function hurt(s:PalaceRun,fromX:number):void {
  const p=s.player;
  s.damageTaken++;p.health--;p.invulnerable=.9;p.hurt=.42;p.vx=(p.x<fromX?-1:1)*7;p.vy=6;p.grounded=false;p.swordSeconds=null;if(p.health<=0)die(s);
}
function approach(value:number,target:number,amount:number):number {return value<target?Math.min(target,value+amount):Math.max(target,value-amount);}
/** Pure fixed-substep simulation. Jump and attack are press edges supplied by the input adapter. */
export function stepPalaceRun(state:PalaceRun,input:PalaceInput,layout:PalaceLayout=PALACE_LAYOUT):PalaceRun {
  const dt=Number.isFinite(input.dt)?Math.min(.05,Math.max(0,input.dt)):0;
  if(dt===0 || state.finished)return state;
  const s:PalaceRun={...state,player:{...state.player,swordHits:[...state.player.swordHits],homing:state.player.homing?{...state.player.homing}:null,airJumped:false,bounced:false},
    guards:state.guards.map(g=>({...g})),collected:[...state.collected],reachedCheckpoints:[...state.reachedCheckpoints]};
  const axis=Number.isFinite(input.axis)?Math.max(-1,Math.min(1,input.axis)):0;
  if(s.player.health>0) {
    if(input.jump)s.player.jumpBuffer=.14;
    if(axis && !s.player.homing && s.player.hurt<=0)s.player.facing=axis>0?1:-1;
    if(input.attack && !s.player.homing && s.player.swordSeconds===null && s.player.hurt<=0) {
      const targetId=selectPalaceTarget(s,layout);
      const target=targetId?s.guards.find(g=>g.id===targetId):undefined;
      if(target) {s.player.homing={targetId:target.id,seconds:0,lastClear:{x:s.player.x,y:s.player.y}};s.player.swordHits=[];}
      else {s.player.swordSeconds=0;s.player.swordHits=[];}
    }
  }
  const count=Math.ceil(dt/(1/120)),h=dt/count;
  for(let i=0;i<count && !s.finished;i++)simulate(s,axis,h,layout);
  return s;
}
function simulate(s:PalaceRun,axis:number,dt:number,l:PalaceLayout):void {
  const p=s.player,before=s.elapsed;s.elapsed+=dt;
  const solids=palaceSolids(l,s.elapsed);
  for(const g of s.guards) {
    const patrol=l.guards.find(spawn=>spawn.id===g.id);if(!patrol)continue;
    if(g.defeated) {
      g.defeatedFor+=dt;
      if(patrol.respawnSeconds!==undefined&&g.defeatedFor>=patrol.respawnSeconds&&p.health>0
        &&Math.hypot(p.x-g.x,p.y+PALACE_BODY_HEIGHT/2-g.y)>=2.8){g.defeated=false;g.defeatedFor=0;}
      continue;
    }
    if(g.kind==='azure-core')continue;
    g.x+=g.direction*1.6*dt;
    if(g.x>=patrol.maxX){g.x=patrol.maxX;g.direction=-1;}
    if(g.x<=patrol.minX){g.x=patrol.minX;g.direction=1;}
  }
  if(p.health<=0) {
    p.deadFor=Math.max(0,p.deadFor-dt);
    if(p.deadFor<=EPS){const cp=l.checkpoints[s.checkpoint];s.player=playerAt(cp?{x:cp.spawnX,y:cp.spawnY}:l.spawn);s.player.invulnerable=.9;}
    return;
  }
  p.invulnerable=Math.max(0,p.invulnerable-dt);p.hurt=Math.max(0,p.hurt-dt);
  if(l.movingPlatforms?.length && !p.homing)carry(p,l,before,s.elapsed);
  p.grounded=supported(p,solids) && p.vy<=0;
  p.coyote=p.grounded?.12:Math.max(0,p.coyote-dt);
  if(p.jumpBuffer>0 && !p.homing && p.hurt<=0) {
    if(p.grounded || p.coyote>0) {p.vy=12.8;p.grounded=false;p.coyote=0;p.jumpBuffer=0;}
    else if(!p.airJumpSpent) {p.vy=12.8;p.airJumpSpent=true;p.airJumped=true;p.jumpBuffer=0;}
  }
  p.jumpBuffer=Math.max(0,p.jumpBuffer-dt);
  let dashTarget=p.homing?s.guards.find(g=>g.id===p.homing!.targetId && !g.defeated):undefined;
  if(p.homing && (!dashTarget || p.homing.seconds>=.65)) {
    if(insideSolid(p,solids)) {p.x=p.homing.lastClear.x;p.y=p.homing.lastClear.y;p.vx=0;p.vy=0;}
    p.homing=null;dashTarget=undefined;
  }
  if(p.homing && dashTarget) {
    p.homing.seconds+=dt;
    const destination=palaceTargetPoint(dashTarget);
    const dx=destination.x-p.x,dy=destination.y-p.y,distance=Math.hypot(dx,dy);
    p.vx=distance>EPS?dx/distance*24:0;p.vy=distance>EPS?dy/distance*24:0;
    // Homing alone bypasses solid movement; retain a safe cancellation point.
    p.x+=p.vx*dt;p.y+=p.vy*dt;p.grounded=false;p.coyote=0;
    if(!insideSolid(p,solids))p.homing.lastClear={x:p.x,y:p.y};
    if(Math.hypot(destination.x-p.x,destination.y-p.y)<.8) {
      // Approaching from below can reach hit radius while still inside the target's platform.
      p.x=destination.x;p.y=destination.y;
      if(dashTarget.kind==='azure-core')p.airJumpSpent=false;
      defeat(dashTarget);p.homing=null;p.vy=12.8;p.vx=p.facing*10;p.grounded=false;p.coyote=0;p.bounced=true;
    }
  } else {
    if(p.hurt<=0)p.vx=approach(p.vx,axis*10,(axis?19:30)*dt);
    p.vy-=30*dt;move(p,solids,dt);
    if(p.grounded){p.airJumpSpent=false;p.coyote=.12;}
  }
  if(p.swordSeconds!==null) {
    p.swordSeconds+=dt;
    if(p.swordSeconds>=SWORD_DURATION){p.swordSeconds=null;p.swordHits=[];}
    else if(p.swordSeconds>=SWORD_ACTIVE_START && p.swordSeconds<=SWORD_ACTIVE_END) {
      for(const g of s.guards) {
        const dx=(g.x-p.x)*p.facing;
        if(!g.defeated && !p.swordHits.includes(g.id) && dx>=0 && dx<=2.2 && Math.abs(palaceTargetPoint(g).y-p.y)<=1.5 && clearLine(center(p),center(palaceTargetPoint(g)),solids)) {defeat(g);p.swordHits.push(g.id);}
      }
    }
  }
  l.coins.forEach((coin,index)=>{
    const nearestY=Math.max(p.y,Math.min(p.y+PALACE_BODY_HEIGHT,coin.y));
    if(!s.collected.includes(index) && Math.hypot(Math.max(0,Math.abs(coin.x-p.x)-HALF),coin.y-nearestY)<=.7)s.collected.push(index);
  });
  // Allow jumps and shield dashes through the beacon; keep below-floor and high flyovers outside.
  l.checkpoints.forEach((cp,index)=>{
    const height=p.y-cp.y;
    if(Math.abs(p.x-cp.x)<1.4 && height>=-.15 && height<=4) {
      if(!s.reachedCheckpoints.includes(index))s.reachedCheckpoints.push(index);
      if(index>s.checkpoint)s.checkpoint=index;
    }
  });
  if(!p.homing && !p.bounced && p.invulnerable<=0) {
    const contact=s.guards.find(g=>!g.defeated && Math.abs(g.x-p.x)<.8 && Math.abs(palaceTargetPoint(g).y-p.y)<(g.kind==='azure-core'?PALACE_BODY_HEIGHT/2+.58:PALACE_BODY_HEIGHT));
    if(contact)hurt(s,contact.x);
  }
  // Thorns ignore the bounce grace a guard stomp gives, but not a homing dash already under way.
  if(!p.homing && p.invulnerable<=0 && p.health>0 && l.hazards?.length) {
    const thorns=l.hazards.find(h=>{const b=palaceHazardBody(h);return p.x+HALF>b.left && p.x-HALF<b.right && p.y<b.top && p.y+PALACE_BODY_HEIGHT>b.bottom;});
    if(thorns)hurt(s,thorns.x);
  }
  if(p.y< -12 && p.health>0){s.falls++;die(s);}
  if(p.health>0 && p.grounded && Math.abs(p.x-l.goal.x)<1.1 && Math.abs(p.y-l.goal.y)<.15)s.finished=true;
}
