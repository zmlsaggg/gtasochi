import test from 'node:test';import assert from 'node:assert/strict';
import {AutoGraphics,assessGraphicsDevice} from '../../src/render/auto-graphics.js';
function frames(controller,seconds,count){const results=[];for(let i=0;i<count;i++){const r=controller.record(seconds);if(r)results.push(r);}return results;}
test('four threads or reported 4 GB do not override a real discrete GPU',()=>{
 assert.equal(assessGraphicsDevice({cores:4,memory:4,gpu:'ANGLE NVIDIA GeForce GTX 1660'}).quality,'high');
 assert.equal(assessGraphicsDevice({cores:4,memory:4}).quality,'medium');
 assert.equal(assessGraphicsDevice({cores:16,memory:16,gpu:'SwiftShader'}).quality,'low');
});
test('fast measured frames can promote unknown desktop GPU, with warmup and multi-window hysteresis',()=>{
 const c=new AutoGraphics('medium','high');assert.equal(frames(c,1/60,240).length,0);assert.equal(c.quality,'medium');
 const results=frames(c,1/60,1500);assert.ok(results.some(r=>r.changed&&r.quality==='high'));assert.equal(c.quality,'high');assert.ok(results.every(r=>r.samples>=90&&Math.abs(r.p75Ms-1000/60)<.001));
});
test('one slow window cannot downgrade and sustained poor actual frames do',()=>{
 const c=new AutoGraphics('high');frames(c,.04,130);frames(c,.04,151);assert.equal(c.quality,'high');
 const r=frames(c,.04,160);assert.equal(c.quality,'medium');assert.ok(r.some(r=>r.changed));
 frames(c,.04,700);assert.equal(c.quality,'low');
});
test('paused/hidden/loading interruption is not counted and software ceiling never promotes',()=>{
 const c=new AutoGraphics('low','low');frames(c,1/120,5000);assert.equal(c.quality,'low');
 c.record(8);assert.equal(c.samples.length,0);c.record(.04,false);assert.equal(c.samples.length,0);assert.ok(c.warmup>=2);
});
