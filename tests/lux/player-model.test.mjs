import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
const root=new URL('../../public/models/player/',import.meta.url);
function glbJSON(bytes){return JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString());}
test('player asset is CC0, locally complete and within download/triangle budgets',()=>{
 const source=JSON.parse(fs.readFileSync(new URL('sources.json',root)));
 assert.equal(source.license,'CC0-1.0');
 let bytes=0;for(const file of source.files){const b=fs.readFileSync(new URL(file.file,root));assert.equal(createHash('sha256').update(b).digest('hex'),file.sha256);bytes+=b.length;}
 assert.ok(bytes<1500000);
 const g=JSON.parse(fs.readFileSync(new URL('Superhero_Male_FullBody.gltf',root)));
 for(const image of g.images)assert.ok(fs.existsSync(new URL(image.uri,root)));
 const triangles=g.meshes.flatMap(m=>m.primitives).reduce((n,p)=>n+g.accessors[p.indices].count/3,0);
 assert.ok(triangles<40000);assert.ok(triangles>2000);
 const anim=glbJSON(fs.readFileSync(new URL('locomotion.glb',root)));
 assert.deepEqual(anim.animations.map(a=>a.name).sort(),['Idle_Loop','Sprint_Loop','Walk_Loop']);
 assert.ok(anim.animations.every(a=>a.channels.every(c=>c.target.path==='rotation')));
});
test('skeleton parses and all locomotion rotation tracks bind to the hero',async()=>{
 const g=JSON.parse(fs.readFileSync(new URL('Superhero_Male_FullBody.gltf',root)));
 // Isolate geometry/animation verification from browser-only image decoding.
 g.materials=g.materials.map(m=>({name:m.name,pbrMetallicRoughness:{metallicFactor:0,roughnessFactor:1}}));delete g.textures;delete g.images;
 g.buffers[0].uri='data:application/octet-stream;base64,'+fs.readFileSync(new URL(g.buffers[0].uri,root)).toString('base64');
 globalThis.ProgressEvent??=class ProgressEvent{constructor(type,properties){this.type=type;Object.assign(this,properties);}};
 const model=await new GLTFLoader().parseAsync(JSON.stringify(g),'');
 const bytes=fs.readFileSync(new URL('locomotion.glb',root));
 const animation=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
 let skinned=0;model.scene.traverse(o=>{if(o.isSkinnedMesh)skinned++;});assert.ok(skinned>0);
 const mixer=new THREE.AnimationMixer(model.scene);
 for(const clip of animation.animations){for(const track of clip.tracks){const {nodeName}=THREE.PropertyBinding.parseTrackName(track.name);assert.ok(THREE.PropertyBinding.findNode(model.scene,nodeName),track.name);}mixer.clipAction(clip).play();mixer.update(.1);mixer.stopAllAction();}
});
