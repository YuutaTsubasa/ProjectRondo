import {describe,expect,it} from 'vitest';
import {convertPalaceLayout,palaceHazardBody,palaceMovingPlatformAt,type PalaceLayout,type PalaceMovingPlatform} from '../../src/domain/palace/palaceLayout';
import {PALACE_STAGES,getPalaceStage} from '../../src/domain/palace/palaceStages';
import {createPalaceRun,stepPalaceRun,palaceEnemyScore,palaceSolids,PALACE_BODY_WIDTH,type PalaceRun} from '../../src/domain/palace/palaceRun';
import source from '../../public/palace/stage-2-1.json';

const floor={id:'floor',x:-20,y:0,width:80,height:1.28};
const layout=(over:Partial<PalaceLayout>={}):PalaceLayout=>({width:100,platforms:[floor],guards:[],coins:[],checkpoints:[],goal:{x:70,y:0},spawn:{x:0,y:0},...over});
const tick=(s:PalaceRun,l:PalaceLayout,input={})=>stepPalaceRun(s,{axis:0,jump:false,attack:false,dt:1/60,...input},l);
const advance=(s:PalaceRun,l:PalaceLayout,n:number,input={})=>{for(let i=0;i<n;i++)s=tick(s,l,input);return s;};
const lift=(over:Partial<PalaceMovingPlatform>):PalaceMovingPlatform=>({id:'lift',x:10,y:3,width:5.12,height:1.28,travel:{x:0,y:0},seconds:2,phase:0,...over});
const WORLD_TWO=PALACE_STAGES.filter(s=>s.theme==='emerald-sanctuary');

describe('emerald sanctuary stages',()=>{
 it('adds five forest stages with their source times after the untouched palace',()=>{
  expect(PALACE_STAGES.filter(s=>s.theme==='white-palace').map(s=>s.id)).toEqual(['palace','palace-1-2','palace-1-3','palace-1-4','palace-1-5']);
  expect(WORLD_TWO.map(s=>s.id)).toEqual(['palace-2-1','palace-2-2','palace-2-3','palace-2-4','palace-2-5']);
  expect(WORLD_TWO.map(s=>s.times)).toEqual([[32,44,62,86],[36,50,70,96],[38,52,74,102],[42,58,82,112],[86,116,156,210]]);
  for(const s of WORLD_TWO){expect(s.title).toMatch(/\p{Script=Han}/u);expect(s.description.length).toBeGreaterThan(8);}
  expect(new Set(PALACE_STAGES.map(s=>s.title)).size).toBe(PALACE_STAGES.length);
 });
 it('converts 2-1 from its own spawn surface, with lifts, ferries and floor thorns in metres',()=>{
  const l=convertPalaceLayout(source);
  expect(getPalaceStage('palace-2-1').layout).toEqual(l);
  expect([l.width,l.platforms.length,l.movingPlatforms!.length,l.hazards!.length,l.coins.length,l.guards.length,l.checkpoints.length]).toEqual([172,9,3,5,19,6,2]);
  // Source 640 px is the spawn surface: the same y=0 ground World 1 has at 512 px.
  expect(l.spawn).toEqual({x:5.12,y:0});expect(l.platforms[0]).toMatchObject({x:2.56,y:0,width:15.36,height:1.28});
  expect(l.goal).toEqual({x:164,y:0});
  const [vine,ferry]=l.movingPlatforms!;
  expect(vine).toMatchObject({id:'first-vine-lift',x:33.28,y:1.28,width:5.12,height:1.28,seconds:2.1,phase:0});
  // Source y grows downward, so the 72 px lift sinks.
  expect(vine!.travel.x).toBe(0);expect(vine!.travel.y).toBeCloseTo(-1.44,9);
  expect(ferry).toMatchObject({id:'thorn-gap-ferry',seconds:2.6,phase:.35});expect(ferry!.travel.x).toBeCloseTo(2.24,9);expect(ferry!.travel.y).toBe(0);
  expect(l.hazards![0]).toEqual({id:'first-thorn-bed',x:15.2,y:0,width:3.6,height:1.24});
  const body=palaceHazardBody(l.hazards![0]!);
  expect(body.left).toBeCloseTo(15.2-3.6*.43,9);expect(body.right).toBeCloseTo(15.2+3.6*.43,9);
  expect(body.bottom).toBeLessThan(0);expect(body.top).toBeGreaterThan(.3);expect(body.top).toBeLessThan(1.24);
  expect(l.guards.find(g=>g.id==='thorn-core-a')).toMatchObject({kind:'azure-core',x:35.6,y:2.8,countsForScore:false,respawnSeconds:1.4});
  expect(palaceEnemyScore(createPalaceRun(l),l)).toEqual({defeated:0,target:3});
 });
 it('moves platforms on a ping-pong clock with their phase',()=>{
  const ferry=lift({travel:{x:2,y:0},seconds:2,phase:.25});
  // A quarter phase starts half way out.
  expect(palaceMovingPlatformAt(ferry,0).x).toBeCloseTo(11,9);
  expect(palaceMovingPlatformAt(ferry,.5).x).toBeCloseTo(12,9);
  expect(palaceMovingPlatformAt(ferry,1).x).toBeCloseTo(11,9);
  expect(palaceMovingPlatformAt(ferry,1.5).x).toBeCloseTo(10,9);
  expect(palaceMovingPlatformAt(ferry,4).x).toBeCloseTo(11,9);
  const sink=lift({travel:{x:0,y:-1},seconds:2});
  expect(palaceMovingPlatformAt(sink,1).y).toBeCloseTo(2,9);expect(palaceMovingPlatformAt(sink,1).x).toBe(10);
 });
 it('rejects platforms and hazards it cannot simulate',()=>{
  const bad=(over:object)=>()=>convertPalaceLayout({...source,...over});
  expect(bad({movingPlatforms:[{...source.movingPlatforms[0],axis:'z'}]})).toThrow();
  expect(bad({movingPlatforms:[{...source.movingPlatforms[0],durationMs:0}]})).toThrow();
  expect(bad({hazards:[{...source.hazards[0],orientation:'ceiling'}]})).toThrow();
 });
});

describe('moving platforms',()=>{
 const ride=(platform:PalaceMovingPlatform,frames:number)=>{
  const l=layout({movingPlatforms:[platform]});let s=createPalaceRun(l);
  const start=palaceMovingPlatformAt(platform,0);
  s={...s,player:{...s.player,x:start.x+2.5,y:start.y,grounded:true}};
  s=advance(s,l,frames);
  return {s,at:palaceMovingPlatformAt(platform,s.elapsed),start};
 };
 it('carries a standing rider along x',()=>{
  const {s,at,start}=ride(lift({travel:{x:3,y:0}}),60);
  expect(at.x-start.x).toBeCloseTo(3,6);
  expect(s.player.x).toBeCloseTo(start.x+2.5+3,6);expect(s.player.y).toBeCloseTo(at.y,9);expect(s.player.grounded).toBe(true);
 });
 it('carries a standing rider down and back up along y',()=>{
  const platform=lift({travel:{x:0,y:-2}});
  let {s,at,start}=ride(platform,60);
  expect(at.y).toBeCloseTo(start.y-2,6);expect(s.player.y).toBeCloseTo(at.y,9);expect(s.player.grounded).toBe(true);
  expect(s.player.x).toBeCloseTo(start.x+2.5,9);
  ({s,at}=ride(platform,120));
  expect(at.y).toBeCloseTo(start.y,6);expect(s.player.y).toBeCloseTo(start.y,6);expect(s.player.grounded).toBe(true);
  expect(s.damageTaken).toBe(0);
 });
 it('lets a rider jump off, and lands a falling player on a rising lift without passing through it',()=>{
  const platform=lift({travel:{x:0,y:2}});
  let {s}=ride(platform,10);
  s=tick(s,layout({movingPlatforms:[platform]}),{jump:true});
  expect(s.player.vy).toBeGreaterThan(10);expect(s.player.grounded).toBe(false);
  const l=layout({movingPlatforms:[platform]});
  s=createPalaceRun(l);s={...s,player:{...s.player,x:12.5,y:6,grounded:false}};
  let lowest=Infinity;
  for(let i=0;i<180;i++){s=tick(s,l);lowest=Math.min(lowest,s.player.y-palaceMovingPlatformAt(platform,s.elapsed).y);}
  expect(lowest).toBeGreaterThan(-1e-6);expect(s.player.grounded).toBe(true);
 });
 it('is solid from the side and from below',()=>{
  const wall=lift({x:4,y:1.9,height:1.9,travel:{x:0,y:0}});
  const l=layout({movingPlatforms:[{...wall,travel:{x:0,y:.001}}]});
  let s=advance(createPalaceRun(l),l,90,{axis:1});
  expect(s.player.x).toBeLessThanOrEqual(4-PALACE_BODY_WIDTH/2+1e-6);
  const roof=layout({movingPlatforms:[lift({x:-2,y:3.4,width:4,travel:{x:1,y:0}})]});
  s=tick(createPalaceRun(roof),roof,{jump:true});
  let top=0;for(let i=0;i<40;i++){s=tick(s,roof);top=Math.max(top,s.player.y);}
  expect(top).toBeLessThanOrEqual(3.4-1.28-1.9+1e-6);
 });
 it('pushes a standing player aside when a ferry sweeps into them',()=>{
  const l=layout({movingPlatforms:[lift({x:2,y:1.5,height:1.5,width:2,travel:{x:3,y:0}})]});
  let s=createPalaceRun(l);s={...s,player:{...s.player,x:6}};
  s=advance(s,l,60);
  const at=palaceMovingPlatformAt(l.movingPlatforms![0]!,s.elapsed);
  expect(s.player.x).toBeGreaterThanOrEqual(at.x+at.width+PALACE_BODY_WIDTH/2-1e-6);
 });
 it('keeps the simulation pure and repeatable',()=>{
  const l=getPalaceStage('palace-2-2').layout;
  const run=()=>{let s=createPalaceRun(l);for(let i=0;i<240;i++)s=tick(s,l,{axis:1,jump:i%40===0});return s;};
  const first=run();expect(run()).toEqual(first);
 });
});

describe('floor thorns',()=>{
 const thorns={id:'t',x:4,y:0,width:2,height:1.2};
 it('hurt once, knock back, then wait out invulnerability before hurting again',()=>{
  const l=layout({hazards:[thorns]});
  let s=createPalaceRun(l);
  s=advance(s,l,45,{axis:1});
  expect(s.player.health).toBe(2);expect(s.damageTaken).toBe(1);
  expect(s.player.invulnerable).toBeGreaterThan(0);
  // Standing inside the thorns during invulnerability costs nothing more.
  for(let i=0;i<40;i++){s=tick({...s,player:{...s.player,x:4,y:0,vx:0,vy:0}},l);}
  expect(s.player.health).toBe(2);
  s=advance(s,l,30);
  s=tick({...s,player:{...s.player,x:4,y:0,vx:0,vy:0}},l);
  expect(s.player.health).toBe(1);expect(s.damageTaken).toBe(2);
 });
 it('knock the player away from their centre and spare a jump that clears them',()=>{
  const l=layout({hazards:[thorns]});
  let s=createPalaceRun(l);s={...s,player:{...s.player,x:3.2}};
  s=tick(s,l);expect(s.player.vx).toBeLessThan(0);expect(s.player.vy).toBeGreaterThan(0);
  s=createPalaceRun(l);
  s=advance(s,l,6,{axis:1});s=tick(s,l,{axis:1,jump:true});s=advance(s,l,80,{axis:1});
  expect(s.player.x).toBeGreaterThan(6);expect(s.damageTaken).toBe(0);
 });
 it('kill on the third touch and respawn at the start',()=>{
  const l=layout({hazards:[thorns]});let s=createPalaceRun(l);
  for(let n=0;n<3;n++){s={...s,player:{...s.player,x:4,y:0,invulnerable:0}};s=tick(s,l);}
  expect(s.player.health).toBe(0);expect(s.deaths).toBe(1);
  s=advance(s,l,60);expect(s.player.health).toBe(3);expect(s.player.x).toBe(0);
 });
});

const JUMP_MARGIN=.3;
/** Standing ranges: static tops, ferries' whole sweep, lifts at every height they pass. */
interface Surface {id:string;left:number;right:number;low:number;high:number}
function surfaces(l:PalaceLayout):Surface[] {
 return [
  ...l.platforms.map(p=>({id:p.id,left:p.x,right:p.x+p.width,low:p.y,high:p.y})),
  ...(l.movingPlatforms??[]).map(m=>({id:m.id,left:Math.min(m.x,m.x+m.travel.x),right:Math.max(m.x,m.x+m.travel.x)+m.width,
   low:Math.min(m.y,m.y+m.travel.y),high:Math.max(m.y,m.y+m.travel.y)})),
 ];
}
/** The run's jump (12.8 m/s, gravity 30, one air jump at its best moment) at full run speed. */
function reach(rise:number):number {
 let best=-Infinity;
 for(let second=0;second<=1.2;second+=.01) {
  for(let t=0;t<=3;t+=.002) {
   const a=Math.min(t,second),b=Math.max(0,t-second);
   const y=12.8*a-15*a*a+12.8*b-15*b*b,vy=t<second?12.8-30*t:12.8-30*b;
   if(vy<0&&y<rise)break;
   if(y>=rise)best=Math.max(best,10*t);
  }
 }
 return best;
}
function reachable(l:PalaceLayout,from:Surface,to:Surface):boolean {
 const gap=Math.max(0,to.left-from.right,from.left-to.right)-PALACE_BODY_WIDTH;
 // A small margin: the run needs exact timing for a few of the source's longest jumps.
 return reach(to.low-from.high)>=gap+JUMP_MARGIN || reach(to.high-from.high)>=gap+JUMP_MARGIN;
}
const onSurface=(l:PalaceLayout,p:{x:number;y:number})=>surfaces(l).find(s=>p.x>s.left&&p.x<s.right&&p.y>=s.low-1e-9&&p.y<=s.high+1e-9);
const inThorns=(l:PalaceLayout,p:{x:number;y:number})=>(l.hazards??[]).some(h=>{const b=palaceHazardBody(h);return p.x+.4>b.left&&p.x-.4<b.right&&p.y<b.top&&p.y+1.9>b.bottom;});

describe.each(WORLD_TWO.map(s=>[s.id,s] as const))('%s',(_id,stage)=>{
 const l=stage.layout;
 it('spawns standing on ground and respawns clear of thorns',()=>{
  const s=createPalaceRun(l);expect(s.player.grounded).toBe(true);expect(s.player.y).toBe(0);
  expect(inThorns(l,l.spawn)).toBe(false);
  for(const cp of l.checkpoints) {
   const point={x:cp.spawnX,y:cp.spawnY};
   expect(palaceSolids(l,0).some(b=>Math.abs(b.y-point.y)<1e-9&&point.x>b.x&&point.x<b.x+b.width),cp.id).toBe(true);
   expect(inThorns(l,point),cp.id).toBe(false);
  }
 });
 it('places the goal, guards and thorns on surfaces',()=>{
  expect(onSurface(l,l.goal)).toBeDefined();
  expect(l.platforms.some(b=>Math.abs(b.y-l.goal.y)<1e-9&&l.goal.x>b.x&&l.goal.x<b.x+b.width)).toBe(true);
  for(const g of l.guards.filter(g=>g.kind==='guard'))expect(onSurface(l,g),g.id).toBeDefined();
  for(const h of l.hazards!)expect(onSurface(l,h),h.id).toBeDefined();
 });
 it('links the spawn to the goal through jumps a run can make',()=>{
  const all=surfaces(l),start=onSurface(l,l.spawn)!,goal=onSurface(l,l.goal)!;
  const seen=new Set([start.id]),queue=[start];
  while(queue.length){const from=queue.shift()!;for(const to of all)if(!seen.has(to.id)&&reachable(l,from,to)){seen.add(to.id);queue.push(to);}}
  expect(seen.has(goal.id)).toBe(true);
  // Every solid on the way belongs to the route: nothing is stranded out of reach.
  expect(all.filter(s=>!seen.has(s.id)).map(s=>s.id)).toEqual([]);
 });
});
