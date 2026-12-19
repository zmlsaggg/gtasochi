import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
const base=new URL('../../public/models/',import.meta.url);
test('near actor library is local, attributed and fits a bounded download budget',()=>{
 const source=JSON.parse(fs.readFileSync(new URL('near-actors-sources.json',base)));let total=0;
 assert.equal(source.files.length,4);
 for(const f of source.files){
  assert.ok(['CC-BY-4.0','CC0-1.0'].includes(f.license));assert.ok(f.author&&f.source&&f.mirror);
  const b=fs.readFileSync(new URL(f.file,base));total+=b.length;assert.equal(createHash('sha256').update(b).digest('hex'),f.sha256);
  const g=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)));
  assert.ok(!g.buffers.some(b=>b.uri));assert.ok(g.images.every(i=>i.bufferView!==undefined));
  assert.ok(!g.extensionsRequired?.some(e=>/draco|meshopt/.test(e)));
 }
 assert.ok(total<3000000);
});
test('both near crowd skeletons bind every shared locomotion track',async()=>{
 globalThis.ProgressEvent??=class{constructor(t,p){Object.assign(this,p)}};
 const anim=fs.readFileSync(new URL('player/locomotion.glb',base));
 const clips=(await new GLTFLoader().parseAsync(anim.buffer.slice(anim.byteOffset,anim.byteOffset+anim.byteLength),'')).animations;
 for(const sex of ['male','female']){
  const b=fs.readFileSync(new URL(`player/crowd-${sex}.glb`,base)),n=b.readUInt32LE(12),g=JSON.parse(b.subarray(20,20+n));
  g.materials=g.materials.map(m=>({name:m.name}));delete g.textures;delete g.images;g.extensionsRequired=[];
  g.buffers[0].uri='data:application/octet-stream;base64,'+b.subarray(28+n).toString('base64');
  const model=await new GLTFLoader().parseAsync(JSON.stringify(g),'');
  for(const clip of clips)for(const track of clip.tracks){const {nodeName}=THREE.PropertyBinding.parseTrackName(track.name);assert.ok(THREE.PropertyBinding.findNode(model.scene,nodeName),`${sex}: ${track.name}`);}
 }
});
