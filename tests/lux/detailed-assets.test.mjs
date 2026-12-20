import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import ts from 'typescript';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {makeCar} from '../../src/lux/render/car.js';
import {createCarVisual,updateCarVisual} from '../../src/lux/game/carvisual.js';
async function loadTS(path){
 let code=ts.transpileModule(fs.readFileSync(new URL(path,import.meta.url),'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;
 code=code.replace(/from ['"](three[^'"]*)['"]/g,(_,specifier)=>`from '${import.meta.resolve(specifier)}'`);
 code=code.replace(/from ['"](\.[^'"]*)['"]/g,(_,specifier)=>`from '${new URL(specifier,new URL(path,import.meta.url)).href}'`);
 return import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
}
function checksum(b){return createHash('sha256').update(b).digest('hex');}
test('detailed car has attribution, bounded download/triangles, local embedded textures',()=>{
 const base=new URL('../../public/models/vehicles/',import.meta.url),source=JSON.parse(fs.readFileSync(new URL('sources.json',base)));
 assert.equal(source.license,'CC-BY-4.0');assert.ok(source.author);const b=fs.readFileSync(new URL(source.file,base));assert.equal(checksum(b),source.sha256);assert.ok(b.length<4500000);
 const g=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)));assert.ok(g.images.every(i=>Number.isInteger(i.bufferView)));assert.ok(!g.extensionsRequired?.length);
 const tris=g.meshes.flatMap(m=>m.primitives).reduce((sum,p)=>sum+g.accessors[p.indices].count/3,0);assert.ok(tris>40000&&tris<60000);
});
test('imported car preserves animated pivots, batches body materials and normalizes bounds',async()=>{
 const b=fs.readFileSync(new URL('../../public/models/vehicles/skoda-octavia.glb',import.meta.url));const n=b.readUInt32LE(12),g=JSON.parse(b.subarray(20,20+n));
 // Node has no DOM image decoder: validate meshes/pivots with equivalent untextured materials.
 g.materials=g.materials.map(m=>({name:m.name}));g.images=[];g.textures=[];
 g.buffers[0].uri='data:application/octet-stream;base64,'+b.subarray(n+28).toString('base64');
 globalThis.ProgressEvent??=class{constructor(t,p){Object.assign(this,p);}};
 const model=await new GLTFLoader().parseAsync(JSON.stringify(g),'');
 const {buildVehicleAsset}=await loadTS('../../src/render/VehicleAsset.ts');const car=makeCar(0xff0000),visual=createCarVisual(car);
 buildVehicleAsset(car,model.scene);assert.ok(car.userData.importedVehicle);
 const bounds=new THREE.Box3();let count=0,triangles=0;
 car.updateMatrixWorld(true);car.traverse(o=>{if(o.isMesh&&o.visible){bounds.union(new THREE.Box3().setFromObject(o));count++;triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;}});
 assert.ok(Math.abs(bounds.getSize(new THREE.Vector3()).z-4.4)<.001);assert.ok(Math.abs(bounds.min.y)<.001);assert.ok(count<=41,`Door-separated draw budget exceeded: ${count}`);assert.ok(car.userData.doorRig);assert.equal(car.userData.doorRig.doors.size,2);assert.equal(triangles,51136);
 for(const name of ['wheelFL','wheelFR','wheelRL','wheelRR'])assert.ok(car.getObjectByName(name).children.some(o=>o.isMesh&&o.visible));
 updateCarVisual(visual,{x:0,y:0,heading:0,elevation:0,speed:10,steer:.2,lateral:0},1/60);
 for(const pivot of visual.wheels)assert.ok(pivot.position.toArray().every(Number.isFinite)&&pivot.rotation.toArray().slice(0,3).every(Number.isFinite));
});
test('vegetation maps are local CC0 assets within a small shared texture budget',()=>{
 const base=new URL('../../public/textures/vegetation/',import.meta.url),source=JSON.parse(fs.readFileSync(new URL('sources.json',base)));assert.equal(source.license,'CC0-1.0');let total=0;
 for(const f of source.files){const b=fs.readFileSync(new URL(f.file,base));assert.equal(checksum(b),f.sha256);total+=b.length;}assert.ok(total<320000);
});

test('traffic shares the detailed player sedan, preserves triangles and fits both passenger hull lengths',async()=>{
 const b=fs.readFileSync(new URL('../../public/models/vehicles/skoda-octavia.glb',import.meta.url)),n=b.readUInt32LE(12),g=JSON.parse(b.subarray(20,20+n));
 g.materials=g.materials.map(m=>({name:m.name}));g.images=[];g.textures=[];g.buffers[0].uri='data:application/octet-stream;base64,'+b.subarray(n+28).toString('base64');
 globalThis.ProgressEvent??=class{constructor(t,p){Object.assign(this,p);}};
 const model=await new GLTFLoader().parseAsync(JSON.stringify(g),'');
 const {detailedTrafficBatches}=await import('../../src/render/traffic-asset.js');
 for(const length of [4.4,4.6]){
  const batches=detailedTrafficBatches(model.scene,16,length),bounds=new THREE.Box3();let triangles=0;
  for(const {mesh}of batches){mesh.geometry.computeBoundingBox();bounds.union(mesh.geometry.boundingBox);triangles+=(mesh.geometry.index?.count??mesh.geometry.attributes.position.count)/3;assert.equal(mesh.instanceMatrix.count,16);assert.ok(mesh.userData.detailedTraffic);mesh.geometry.dispose();}
  assert.equal(triangles,51136);assert.ok(batches.length<=30);assert.ok(Math.abs(bounds.getSize(new THREE.Vector3()).z-length)<.001);assert.ok(Math.abs(bounds.min.y)<.001);
 }
});
