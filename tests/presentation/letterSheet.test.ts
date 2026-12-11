import {expect,it} from 'vitest';
import {letterSheetFrame} from '../../src/presentation/region/letterSheet';

const inside=(f:ReturnType<typeof letterSheetFrame>,p:{x:number;z:number},margin:number)=>
 -p.x-f.x>=margin-1e-9&&f.x+f.width-(-p.x)>=margin-1e-9&&-p.z-f.y>=margin-1e-9&&f.y+f.height-(-p.z)>=margin-1e-9;

it('keeps every stop on the sheet with room around it, at the sheet\'s shape',()=>{
 const points=[{x:1,z:22},{x:-60,z:180},{x:40,z:-30},{x:-20,z:90}];
 const f=letterSheetFrame(points,1.4,18);
 expect(f.width/f.height).toBeCloseTo(1.4);
 for(const p of points)expect(inside(f,p,18)).toBe(true);
});

it('draws north up: a stop further north sits higher on the sheet',()=>{
 const f=letterSheetFrame([{x:0,z:0},{x:0,z:100}],1);
 expect(-100-f.y).toBeLessThan(0-f.y);
});

it('does not zoom into a single street when the stops are close together',()=>{
 const f=letterSheetFrame([{x:0,z:0},{x:3,z:2}],1.5,18,90);
 expect(f.width).toBeCloseTo(90);
 expect(f.height).toBeCloseTo(60);
 expect(f.x+f.width/2).toBeCloseTo(-1.5);
});
