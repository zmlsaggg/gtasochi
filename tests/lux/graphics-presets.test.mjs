import test from 'node:test';import assert from 'node:assert/strict';
import {chooseAutoQuality,PRESETS,QUALITY_NAMES} from '../../src/render/graphics-presets.js';
test('auto graphics starts phones on low, never minimum/max, tolerates hidden hardware hints',()=>{
 assert.equal(chooseAutoQuality({mobile:true,memory:16,cores:16,gpu:'RTX 4090'}),'low');
 assert.equal(chooseAutoQuality({cores:2}),'medium');assert.equal(chooseAutoQuality({memory:2}),'medium');assert.equal(chooseAutoQuality({cores:2,memory:2}),'low');assert.equal(chooseAutoQuality({gpu:'SwiftShader'}),'low');
 assert.equal(chooseAutoQuality({}),'medium');assert.equal(chooseAutoQuality({memory:16,cores:12,gpu:'NVIDIA GeForce RTX 3060'}),'high');
});
test('five graphics presets have bounded, increasing texture and distance budgets',()=>{
 assert.equal(QUALITY_NAMES.length,5);let distance=0,texture=0;
 for(const name of QUALITY_NAMES){const p=PRESETS[name];assert.ok(p.distance>distance);assert.ok(p.texture>texture);assert.ok(p.resolution>0&&p.resolution<=1);distance=p.distance;texture=p.texture;}
 assert.equal(PRESETS.minimum.details,false);assert.equal(PRESETS.low.details,true);
});
