import {describe,it,expect} from 'vitest';
import {readFileSync,readdirSync} from 'node:fs';
import sharp from 'sharp';
import {readGlb,replaceViews,shrinkSurfaceMaps,surfaceImages} from '../../tools/town/shrink-surface-maps.mjs';

const image=(size:number,colour:{r:number;g:number;b:number})=>sharp({create:{width:size,height:size,channels:3,background:colour}}).png().toBuffer();
/** A model with nothing but its images and one odd-length block standing for the geometry. */
async function model(size:number,material:object){
 const blocks=[Buffer.from([1,2,3,4,5]),await image(size,{r:128,g:128,b:255}),await image(size,{r:0,g:200,b:10}),await image(size,{r:90,g:60,b:30})];
 let at=0;const bufferViews=blocks.map(b=>{const v={buffer:0,byteOffset:at,byteLength:b.length};at+=b.length;return v;});
 const json={asset:{version:'2.0'},buffers:[{byteLength:at}],bufferViews,textures:[{source:0},{source:1},{source:2}],images:[1,2,3].map(bufferView=>({bufferView,mimeType:'image/png'})),materials:[material]};
 return replaceViews(json,Buffer.concat(blocks),new Map()) as Buffer;
}
const block=(bytes:Buffer,i:number)=>{const {json,bin}=readGlb(bytes),v=json.bufferViews[i];return bin.subarray(v.byteOffset,v.byteOffset+v.byteLength) as Buffer;};
const stone={normalTexture:{index:0},pbrMetallicRoughness:{metallicRoughnessTexture:{index:1},baseColorTexture:{index:2}}};

describe('shrinking the maps that only shape the light',()=>{
 it('caps the normal and metal/roughness maps, and leaves geometry and colour as they were',async()=>{
  const before=await model(64,stone),after=await shrinkSurfaceMaps(before,32) as Buffer;
  expect(after.readUInt32LE(8)).toBe(after.length);
  expect(block(after,0).equals(block(before,0))).toBe(true);
  expect(block(after,3).equals(block(before,3))).toBe(true);
  for(const i of [1,2])expect(await sharp(block(after,i)).metadata()).toMatchObject({width:32,height:32,format:'jpeg'});
  expect(readGlb(after).json.images.map((x:{mimeType:string})=>x.mimeType)).toEqual(['image/jpeg','image/jpeg','image/png']);
  const rough=await sharp(block(after,2)).raw().toBuffer();
  expect(Math.abs(rough[0])).toBeLessThan(4);expect(Math.abs(rough[1]-200)).toBeLessThan(4);expect(Math.abs(rough[2]-10)).toBeLessThan(4);
 });
 it('does nothing to a model already under the cap',async()=>{
  expect(await shrinkSurfaceMaps(await model(32,stone),32)).toBeNull();
 });
 it('leaves a map alone that also gives the colour',()=>{
  const json={textures:[{source:0}],materials:[{normalTexture:{index:0},pbrMetallicRoughness:{baseColorTexture:{index:0}}}]};
  expect(surfaceImages(json).size).toBe(0);
 });
 it.each([['town',1024],['continent',512]] as const)('ships %s models with those maps no larger than %i px',async(folder,cap)=>{
  const root=new URL(`../../public/${folder}/`,import.meta.url);let checked=0;
  for(const file of readdirSync(root).filter(f=>f.endsWith('.glb'))){
   const bytes=readFileSync(new URL(file,root)),{json}=readGlb(bytes);
   for(const i of surfaceImages(json).keys()){const {width,height}=await sharp(block(bytes,json.images[i].bufferView)).metadata();expect(Math.max(width!,height!),file).toBeLessThanOrEqual(cap);checked++;}
  }
  expect(checked).toBeGreaterThan(0);
 });
});
