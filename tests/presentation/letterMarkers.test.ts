// @vitest-environment jsdom
import {expect,it} from 'vitest';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine';
import {Scene} from '@babylonjs/core/scene';
import {createLetterMarkers} from '../../src/presentation/region/letterMarkers';
import {MAX_LETTERS} from '../../src/domain/post/letterRound';
import {formatLetterTime} from '../../src/presentation/region/letterTime';
it('stands a beam and an envelope on each door still waiting, and clears them',()=>{
 const engine=new NullEngine(),scene=new Scene(engine);
 try{
  const markers=createLetterMarkers(scene),root=(i:number)=>scene.getTransformNodeByName(`letter-marker-${i}`)!;
  expect(Array.from({length:MAX_LETTERS},(_,i)=>root(i).isEnabled())).toEqual(Array(MAX_LETTERS).fill(false));
  markers.show([{x:3,y:12,z:140},{x:-30,y:2,z:96}]);
  expect([0,1,2].map(i=>root(i).isEnabled())).toEqual([true,true,false]);
  expect(root(1).position.asArray()).toEqual([-30,2,96]);
  expect(scene.getMeshByName('letter-marker-envelope-0')).not.toBeNull();
  expect(root(0).getChildMeshes().every(m=>!m.isPickable&&!m.checkCollisions)).toBe(true);
  markers.show([]);expect(root(0).isEnabled()).toBe(false);
 }finally{scene.dispose();engine.dispose();}
});
it('shows the round clock in minutes, seconds and tenths',()=>{
 expect(formatLetterTime(0)).toBe('0:00.0');
 expect(formatLetterTime(65.37)).toBe('1:05.3');
 expect(formatLetterTime(9.99)).toBe('0:09.9');
});
