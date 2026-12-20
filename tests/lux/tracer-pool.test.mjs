import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {TracerPool} from '../../src/render/TracerPool.js';
const a=new THREE.Vector3(1,2,3),b=new THREE.Vector3(4,5,6);
test('trails reuse the same geometry and material without changing visible properties',()=>{
 const scene=new THREE.Scene(),pool=new TracerPool(scene);
 const first=pool.spawn(a,b);const geometry=first.geometry,material=first.material;
 pool.update(.06);assert.equal(scene.children.length,0);
 const second=pool.spawn(b,a,0xe8c66e,.85,.075);
 assert.equal(first,second);assert.equal(second.geometry,geometry);assert.equal(second.material,material);
 assert.deepEqual(Array.from(geometry.attributes.position.array),[4,5,6,1,2,3]);
 assert.equal(material.color.getHex(),0xe8c66e);assert.equal(material.opacity,.85);
 pool.update(.055);assert.equal(pool.active.length,1);pool.update(.021);assert.equal(pool.active.length,0);
 pool.dispose();assert.equal(pool.idle.length,0);
});
test('idle cache is bounded without dropping active trails and dispose releases all resources',()=>{
 const scene=new THREE.Scene(),pool=new TracerPool(scene,2);let geometries=0,materials=0;
 for(let i=0;i<10;i++){const line=pool.spawn(a,b);line.geometry.addEventListener('dispose',()=>geometries++);line.material.addEventListener('dispose',()=>materials++);}
 assert.equal(pool.active.length,10);assert.equal(scene.children.length,10);
 pool.update(NaN);assert.equal(pool.active.length,10);
 pool.update(.1);assert.equal(pool.idle.length,2);assert.equal(geometries,8);
 pool.spawn(a,b);pool.dispose();assert.equal(geometries,10);assert.equal(materials,10);assert.equal(scene.children.length,0);
 pool.dispose();assert.equal(geometries,10);
});
