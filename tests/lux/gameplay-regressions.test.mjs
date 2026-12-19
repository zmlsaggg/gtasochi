import test from 'node:test';
import assert from 'node:assert/strict';
import {rayCapsule,closestShotTarget} from '../../src/lux/game/shot-query.js';
import {createLanePath,createJunctionPath,samplePath} from '../../src/lux/game/traffic-path.js';
import {stepSuspension,WHEEL_POINTS} from '../../src/lux/game/suspension.js';
const distanceToRoad=(p,edge)=>Math.min(...edge.pts.slice(1).map((b,i)=>{const a=edge.pts[i],dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,((p.x-a[0])*dx+(p.y-a[1])*dy)/(dx*dx+dy*dy)));return Math.hypot(p.x-a[0]-dx*t,p.y-a[1]-dy*t)}));
test('lane curves on narrow hairpin roads stay inside rendered carriageway',()=>{
 for(const pts of [[[0,0],[20,0],[20,30]],[[0,0],[30,0],[6,8],[35,16]]])for(const dir of [-1,1]){
  const edge={pts,width:6,oneway:false};const path=createLanePath(edge,dir,1,12);
  for(let d=0;d<=path.length;d+=.1)assert.ok(distanceToRoad(samplePath(path,d),edge)<=edge.width/2-1.05+.04);
 }
});
test('junction curve is confined to the incoming/outgoing road union',()=>{
 const a={pts:[[-40,0],[0,0]],width:7},b={pts:[[0,0],[0,40]],width:7};
 const path=createJunctionPath(createLanePath(a,1,1),createLanePath(b,1,1),12);
 for(const p of path.points)assert.ok(Math.min(distanceToRoad(p,a),distanceToRoad(p,b))<=2.45+.001);
});
test('parked chassis on steep cross-slope recovers uphill wheel support rather than sinking',()=>{
 const car={x:0,y:0,heading:0,elevation:-.5,speed:0};
 for(let i=0;i<1800;i++)stepSuspension(car,1/120,(x,y)=>x*.2+y*.22);
 for(const [f,s] of WHEEL_POINTS)assert.ok(car.elevation+car.suspensionState.pitch*f+car.suspensionState.roll*s>=f*.2+s*.22-.121);
 assert.ok(!car.airborne);assert.ok(car.wheelLoads.some(load=>load>100));assert.ok(Number.isFinite(car.elevation));
});
test('3D hits use capsule entry, not centre behind its rendered surface',()=>{
 const ped={x:10,y:0,down:0,build:{scale:1}};
 const result=closestShotTarget([ped],{x:0,y:1.2,z:0},{x:1,y:0,z:0},9.8,()=>0);
 assert.equal(result.target,ped);assert.ok(result.distance<9.8&&result.distance>9.6);
 assert.equal(closestShotTarget([ped],{x:0,y:1.2,z:0},{x:1,y:0,z:0},8,()=>0).target,null);
});
test('bullets select nearest living actor and respect actual vertical aim/bridge levels',()=>{
 const low={x:5,y:0,down:0},high={x:8,y:0,down:0};
 assert.equal(closestShotTarget([high,low],{x:0,y:1,z:0},{x:1,y:0,z:0},30,p=>p===high?8:0).target,low);
 assert.equal(closestShotTarget([low],{x:0,y:9,z:0},{x:1,y:0,z:0},30,()=>0).target,null);
 assert.ok(rayCapsule({x:0,y:1,z:0},{x:1,y:0,z:0},{x:5,y:0,z:0},.32,1.75,10)>4);
 low.down=2;assert.equal(closestShotTarget([low],{x:0,y:1,z:0},{x:1,y:0,z:0},30,()=>0).target,null);
});
test('pedestrian-only and motorway-only maps expose safe empty actor APIs',async()=>{
 const {buildWorld}=await import('../../src/lux/world/model.js');
 const {createTraffic}=await import('../../src/lux/game/traffic.js');
 const {createPedestrians}=await import('../../src/lux/game/pedestrians.js');
 const world=kind=>buildWorld({roads:[{kind,pts:[[0,0],[100,0]]}],buildings:[],trees:[],lamps:[],water:[],green:[]});
 const walking=world('footway');assert.equal(walking.edges.length,1);assert.equal(walking.edges[0].pedestrianZone,true);
 const traffic=createTraffic(walking,null,null);assert.equal(traffic.cars.length,0);traffic.render();traffic.collideWith({});
 const crowd=await createPedestrians(world('motorway'),null,null);assert.equal(crowd.peds.length,0);crowd.render();crowd.resolveContacts([]);assert.equal(crowd.pathAhead(),0);
});
