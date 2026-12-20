import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {createHash} from 'node:crypto';
test('selected weapon recordings are pinned Ogg assets with intact provenance',()=>{
 const root=new URL('../../public/audio/weapons/',import.meta.url),manifest=JSON.parse(fs.readFileSync(new URL('provenance.json',root)));assert.equal(manifest.files.length,6);assert.match(manifest.commit,/^[a-f0-9]{40}$/);
 for(const entry of manifest.files){assert.notEqual(entry.file,'remington_shot.ogg');const file=fs.readFileSync(new URL(entry.file,root));assert.equal(file.subarray(0,4).toString(),'OggS');assert.equal(createHash('sha256').update(file).digest('hex'),entry.sha256);assert.ok(file.length<100000);}
 assert.match(fs.readFileSync(new URL('LICENSE-CC0.txt',root),'utf8'),/CC0 1.0 Universal/);
});
