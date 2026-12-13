import {test} from 'node:test';
import assert from 'node:assert/strict';
import {retailStyle,pointInFootprint} from '../../src/world/map-style.js';
test('retail brands are based on explicit OSM identity, not building size',()=>{
  assert.equal(retailStyle({building:'apartments'}),null);
  assert.equal(retailStyle({brand:'Пятёрочка'}).label,'Пятёрочка');
  assert.equal(retailStyle({},'МореМолл').kind,'mall');
  assert.equal(retailStyle({shop:'supermarket'}).label,'Продукты');
});
test('shop nodes join only containing footprints, including concave shapes',()=>{
  const shape=[{x:0,z:0},{x:8,z:0},{x:8,z:3},{x:3,z:3},{x:3,z:8},{x:0,z:8}];
  assert.equal(pointInFootprint({x:1,z:6},shape),true);
  assert.equal(pointInFootprint({x:6,z:6},shape),false);
  assert.equal(pointInFootprint({x:9,z:1},shape),false);
});
import {benchColliders,railColliders} from '../../src/world/map-style.js';
test('bench collision spans the visual seat and is not destructible',()=>{
  const items=benchColliders(10,20);
  assert.equal(items.length,3);
  assert.ok(items.every(p=>p.hp===0 && p.y===20));
  assert.ok(items[0].x-items[0].r<9.15);
  assert.ok(items[2].x+items[2].r>10.85);
});
test('rail obstacles follow both deck edges, close gaps and retain deck elevation',()=>{
  const items=railColliders({x:0,z:0},{x:10,z:0},8,(x)=>50+x);
  assert.equal(items.length,42);
  assert.ok(items.every(p=>Math.abs(p.y)===4 && p.ref.y===50+p.x && p.hp===0));
  assert.ok(items[2].x-items[0].x<=items[0].r*2);
  assert.equal(railColliders({x:0,z:0},{x:0,z:0},8,()=>0).length,0);
});
