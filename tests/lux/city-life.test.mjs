import test from 'node:test';import assert from 'node:assert/strict';
import * as THREE from 'three';
import {knockPedestrian} from '../../src/lux/game/pedestrian-impact.js';
import {edgeSupportHeight,setHeightfield} from '../../src/lux/world/terrain.js';
import {createServices} from '../../src/lux/game/services.js';
import {buildWorld} from '../../src/lux/world/model.js';
import {featurePOI,poiKind} from '../../src/world/map-poi.js';
test('moving impact imparts vehicle momentum, not a lateral wall teleport; lethal impacts stay distinct',()=>{
 const ped={x:0,y:0,down:0};assert.ok(knockPedestrian(ped,{vx:10,vy:0}));assert.equal(ped.dead,false);assert.equal(ped.flipX,1);assert.equal(ped.flipY,0);assert.equal(ped.x,0);assert.equal(ped.y,0);
 assert.equal(knockPedestrian(ped,{vx:25,vy:0}),false);
 const fast={down:0};assert.ok(knockPedestrian(fast,{vx:20,vy:0}));assert.equal(fast.dead,true);
 assert.equal(knockPedestrian({down:0},{vx:0,vy:0}),false);
});
test('walk support belongs to the actor edge, not an unrelated higher overpass',()=>{
 setHeightfield(null);const lower={bridge:true,width:8,pts:[[0,0],[100,0]],deckHeights:[8,10]};
 assert.equal(edgeSupportHeight(lower,50,0),9);assert.equal(edgeSupportHeight({...lower,deckHeights:[28,30]},50,0),29);
 assert.equal(edgeSupportHeight(lower,50,20),0);assert.equal(edgeSupportHeight({bridge:false},50,0),0);
});
test('service request queues routing instead of synchronously searching and rejects duplicate dispatch',()=>{
 const world=buildWorld({roads:[{kind:'residential',pts:[[-500,0],[500,0]],width:7}],buildings:[],trees:[],lamps:[],water:[],green:[]});
 const services=createServices(world,new THREE.Scene(),()=>new THREE.Group());
 assert.equal(services.call('taxi',{x:100,y:0}).ok,true);assert.equal(services.active[0].status,'dispatching');assert.ok(services.active[0].routeJob);
 assert.equal(services.call('taxi',{x:100,y:0}).ok,false);
 services.update(1/60,{x:100,y:0});assert.equal(services.active[0].routeJob,null);assert.notEqual(services.active[0].status,'finished');services.dispose();assert.equal(services.active.length,0);
});
test('map categories come from OSM tags, never invented storefronts',()=>{
 for(const [tags,kind] of [[{amenity:'nightclub'},'nightclub'],[{shop:'clothes'},'clothes'],[{shop:'supermarket'},'supermarket'],[{shop:'mall'},'mall'],[{shop:'car'},'cars']])assert.equal(poiKind(tags),kind);
 assert.equal(featurePOI({id:1,type:'building',geometry:[{x:10,z:20}],tags:{}}),null);
 assert.deepEqual(featurePOI({id:2,geometry:[{x:10,z:20}],tags:{shop:'car',name:'Дилер'}}),{id:'2',x:10,y:-20,kind:'cars',name:'Дилер'});
});
test('one-way taxi route cannot reverse on the same surveyed segment',()=>{
 const world=buildWorld({roads:[{kind:'residential',pts:[[-500,0],[500,0]],width:7,oneway:true}],buildings:[],trees:[],lamps:[],water:[],green:[]});
 const service=createServices(world,new THREE.Scene(),()=>new THREE.Group());service.call('taxi',{x:-400,y:0});
 for(let i=0;i<20;i++)service.update(1/60,{x:-400,y:0});
 assert.ok(service.active[0].status==='responding'||service.active[0].status==='finished');service.dispose();
});
