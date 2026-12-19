import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {architectureFit} from '../../src/render/architecture-fit.js';
const base=new URL('../../public/models/architecture/',import.meta.url);
const box=(w,d,angle=0)=>[[-w/2,-d/2],[w/2,-d/2],[w/2,d/2],[-w/2,d/2]].map(([x,z])=>({x:100+x*Math.cos(angle)-z*Math.sin(angle),z:200+x*Math.sin(angle)+z*Math.cos(angle)}));

test('authored architecture kit has MIT provenance, bounded downloads and real coarse geometry',async()=>{
 const source=JSON.parse(fs.readFileSync(new URL('sources.json',base)));assert.equal(source.license,'MIT');assert.equal(source.commit.length,40);assert.match(fs.readFileSync(new URL('STRADA-LICENSE.txt',base),'utf8'),/Copyright \(c\) 2026 Leonxlnx/);
 let total=0,models=0;
 for(const f of source.files){
  const b=fs.readFileSync(new URL(f.file,base));total+=b.length;assert.equal(createHash('sha256').update(b).digest('hex'),f.sha256);
  if(!f.file.endsWith('.glb'))continue;
  models++;
  const model=await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');
  const high=model.scene.getObjectByName('high'),low=model.scene.getObjectByName('low');assert.ok(high.isMesh&&low.isMesh);
  const tris=o=>o.geometry.index.count/3;assert.ok(tris(high)<3500);assert.ok(tris(low)<tris(high)*.2);assert.deepEqual([tris(high),tris(low)],f.triangles);
  for(const mesh of [high,low]){
   assert.ok(mesh.geometry.attributes._tile);assert.ok(mesh.geometry.attributes.color);
   assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite));
   assert.ok(mesh.geometry.attributes._tile.array.every(t=>t<24||t>=40),'No invented Italian shop sign tiles');
  }
 }
 assert.equal(models,6);assert.ok(total<2400000);
});
test('architectural fit follows rotated map footprint and keeps overhang inside collision envelope',()=>{
 for(const angle of [0,.4,1.6,-.7]){
  const fit=architectureFit(box(18,12,angle),19);assert.ok(fit);assert.ok(Math.abs(fit.x-100)<1e-8&&Math.abs(fit.z-200)<1e-8);assert.ok(Math.abs(fit.width-17.28)<1e-8);assert.ok(Math.abs(fit.depth-11.52)<1e-8);assert.ok(Math.abs(Math.sin(fit.angle-angle))<1e-8);
 }
});
test('irregular, named, retail, heritage, tiny and high-rise buildings retain mapped fallback',()=>{
 const p=box(18,12);
 for(const tags of [{name:'Landmark'},{shop:'supermarket'},{heritage:'yes'},{historic:'building'},{building:'church'},{amenity:'school'}])assert.equal(architectureFit(p,19,tags),null);
 for(const height of [0,4,40,NaN])assert.equal(architectureFit(p,height),null);
 assert.equal(architectureFit(box(5,5),10),null);
 assert.equal(architectureFit([{x:0,z:0},{x:20,z:0},{x:20,z:6},{x:6,z:6},{x:6,z:20},{x:0,z:20}],15),null);
});
