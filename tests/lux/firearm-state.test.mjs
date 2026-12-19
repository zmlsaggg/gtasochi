import test from 'node:test';import assert from 'node:assert/strict';
import {newMagazine,beginReload,tickMagazine,consumeRound,advanceBullet} from '../../src/lux/game/firearm-state.js';
test('finite magazines, reserve conservation and reload gate',()=>{const m=newMagazine(3);for(let i=0;i<12;i++)assert.ok(consumeRound(m));assert.equal(consumeRound(m),false);assert.ok(beginReload(m,3));assert.equal(consumeRound(m),false);tickMagazine(m,3,.5);assert.equal(m.rounds,0);tickMagazine(m,3,2);assert.equal(m.rounds,12);assert.equal(m.reserve,108);});
test('ballistic bullets travel with gravity and use swept segments against thin walls',()=>{
 const bullet={position:{x:0,y:2,z:0},velocity:{x:700,y:0,z:0},remaining:150,alive:true};
 advanceBullet(bullet,.05,(p,d,r)=>p.x<=10&&p.x+d.x*r>=10?{distance:(10-p.x)/d.x}:null);
 assert.equal(bullet.alive,false);assert.ok(Math.abs(bullet.position.x-10)<1e-6);assert.ok(bullet.position.y<2);
});
test('bullet misses continue and terminate at bounded range',()=>{const b={position:{x:0,y:3,z:0},velocity:{x:300,y:0,z:0},remaining:40,alive:true};for(let i=0;i<20;i++)advanceBullet(b,1/60,()=>null);assert.equal(b.alive,false);assert.ok(b.position.x<=40);assert.ok(b.position.y<3);});
