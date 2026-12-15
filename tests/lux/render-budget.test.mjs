import test from 'node:test';
import assert from 'node:assert/strict';
import {RenderBudget,boundedPixelRatio} from '../../src/render/RenderBudget.js';
test('high DPI 4K output stays within the high-quality pixel budget',()=>{
 const ratio=boundedPixelRatio(3840,2160,3,'high');
 assert.ok(3840*2160*ratio*ratio<=2300001);
 assert.ok(boundedPixelRatio(1920,1080,2,'low')<boundedPixelRatio(1920,1080,2,'high'));
});
test('sustained slow frames reduce resolution and fast frames recover cautiously',()=>{
 const b=new RenderBudget();
 for(let i=0;i<180;i++)b.record(.04);
 assert.equal(b.scale,.85);
 for(let i=0;i<180;i++)b.record(.016);
 assert.equal(b.scale,.85);
 for(let i=0;i<360;i++)b.record(.016);
 assert.ok(b.scale>.85 && b.scale<1);
 for(let i=0;i<10000;i++)b.record(.1);
 assert.equal(b.scale,.55);
});
test('tab suspension does not poison the performance window',()=>{
 const b=new RenderBudget();b.record(10);b.record(NaN);
 assert.equal(b.samples,0);
});
