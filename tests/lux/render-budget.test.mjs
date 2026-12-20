import test from 'node:test';
import assert from 'node:assert/strict';
import {RenderBudget,boundedPixelRatio} from '../../src/render/RenderBudget.js';
test('high DPI 4K output stays within the high-quality pixel budget',()=>{
 const ratio=boundedPixelRatio(3840,2160,3,'high');
 assert.ok(3840*2160*ratio*ratio<=8400001);
 assert.ok(boundedPixelRatio(1920,1080,2,'low')<boundedPixelRatio(1920,1080,2,'high'));
});
test('slow CPU frames do not downgrade resolution or selected visual effects',()=>{
 const b=new RenderBudget();
 for(let i=0;i<10000;i++)assert.equal(b.record(.04),false);
 assert.equal(b.scale,1);assert.ok(Math.abs(b.average-.04)<1e-9);
 assert.ok(boundedPixelRatio(1920,1080,2,'low')>=1);
 assert.ok(boundedPixelRatio(1920,1080,2,'medium')>=1);
 for(let i=0;i<10000;i++)b.record(.016);
 assert.equal(b.scale,1);
});
test('tab suspension does not poison the performance window',()=>{
 const b=new RenderBudget();b.record(10);b.record(NaN);
 assert.equal(b.samples,0);
});
