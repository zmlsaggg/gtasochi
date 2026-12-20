import test from 'node:test';
import assert from 'node:assert/strict';
import {citizenProfile,citizenReply,chooseCitizen} from '../../src/game/citizen-profile.js';
import {stepLightTransport,LIGHT_HANDLING} from '../../src/game/light-transport.js';
const state=transport=>({x:0,y:0,heading:0,speed:0,vx:0,vy:0,transport});
test('stable adult identities span wardrobe, weight, age and voice categories',()=>{
 const profiles=Array.from({length:340},(_,i)=>citizenProfile(i,i%2===0));
 for(const p of profiles){assert.deepEqual(p,citizenProfile(p.id,p.female));assert.ok(p.age>=20&&p.age<=76);assert.ok(p.weight>=.88&&p.weight<=1.17);assert.equal(p.voice,p.female?'feminine':'masculine');}
 assert.equal(new Set(profiles.map(p=>p.shirt)).size,12);assert.equal(new Set(profiles.map(p=>p.pattern)).size,4);assert.equal(new Set(profiles.map(p=>p.headwear)).size,3);assert.ok(new Set(profiles.map(p=>p.hair)).size>=6);
 assert.notEqual(citizenReply(profiles[0],'city'),citizenReply(profiles[0],'day'));
});
test('conversation chooses reachable nearby living citizen on same elevation only',()=>{
 const peds=[{x:1,y:0,down:0,dead:true},{x:2,y:0,down:2},{x:1,y:0,elevation:20},{x:2.5,y:0,down:0},{x:1.5,y:0,down:0}];
 assert.equal(chooseCitizen(peds,{x:0,y:0,z:0},p=>p.x>2).index,3);
 assert.equal(chooseCitizen(peds,{x:0,y:0,z:0}).index,4);
 peds[4].flee=1;assert.equal(chooseCitizen(peds,{x:0,y:0,z:0}).index,3);
 assert.equal(chooseCitizen(peds,{x:99,y:0,z:0}),null);
});
test('both transports accelerate, steer, brake and obey speed limits',()=>{
 for(const kind of ['bicycle','scooter']){const s=state(kind);for(let i=0;i<1800;i++)stepLightTransport(s,{throttle:1,steer:0},1/60);
 assert.ok(s.x>50);assert.ok(s.speed<=LIGHT_HANDLING[kind].max&&s.speed>5);
 const heading=s.heading;for(let i=0;i<30;i++)stepLightTransport(s,{throttle:1,steer:1},1/60);assert.ok(s.heading>heading);
 for(let i=0;i<240;i++)stepLightTransport(s,{throttle:-1},1/60);assert.equal(s.speed,0);assert.equal(s.vx,0);assert.ok(Number.isFinite(s.elevation));}
});
test('swept tyre probes stop at wall, water or bounds without tunnelling on a stalled frame',()=>{
 const s=state('scooter');s.speed=16;let hit=false;
 for(let i=0;i<100;i++)hit=stepLightTransport(s,{throttle:1},.2,(x)=>x<4).collided||hit;
 assert.ok(hit);assert.ok(s.x+LIGHT_HANDLING.scooter.wheelbase/2<4);assert.ok(s.speed<1);
});
test('controller remains close across render rates and uses supplied surface height',()=>{
 const run=fps=>{const s=state('bicycle');for(let i=0;i<fps*5;i++)stepLightTransport(s,{throttle:1,steer:.2},1/fps,()=>true,(x,y)=>x*.1+y*.05);return s;};
 const a=run(30),b=run(120);assert.ok(Math.hypot(a.x-b.x,a.y-b.y)<.12);assert.ok(Math.abs(a.elevation-(a.x*.1+a.y*.05))<1e-9);
});

test('all dialogue replies have separate valid masculine/feminine WAV assets',async()=>{
 const fs=await import('node:fs/promises');const bank=JSON.parse(await fs.readFile(new URL('../../src/game/citizen-voice-bank.json',import.meta.url),'utf8'));
 for(let i=0;i<3;i++)for(const topic of ['hello','city','day','bye']){const text=citizenReply(citizenProfile(i),topic);assert.ok(bank[text]);assert.notEqual(bank[text].masculine,bank[text].feminine);}
 for(const entry of Object.values(bank))for(const name of Object.values(entry)){const bytes=await fs.readFile(new URL('../../public/audio/citizens/'+name,import.meta.url));assert.equal(bytes.toString('ascii',0,4),'RIFF');assert.equal(bytes.toString('ascii',8,12),'WAVE');assert.equal(bytes.readUInt32LE(4),bytes.length-8);assert.ok(bytes.length<350000);}
});
