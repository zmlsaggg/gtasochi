import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {mapBuildingUV} from '../../src/render/BuildingUV.js';
test('wall UV height tracks elevation, while Extrude slot 1 selects walls',()=>{
 const shape=new THREE.Shape();shape.moveTo(0,0);shape.lineTo(12,0);shape.lineTo(12,8);shape.lineTo(0,8);shape.closePath();
 const g=new THREE.ExtrudeGeometry(shape,{depth:18,bevelEnabled:false});g.rotateX(-Math.PI/2);mapBuildingUV(g);
 const p=g.attributes.position,n=g.attributes.normal,uv=g.attributes.uv;
 for(const group of g.groups)for(let i=group.start;i<group.start+group.count;i++){
   if(group.materialIndex===1){assert.ok(Math.abs(n.getY(i))<.01);assert.ok(Math.abs(uv.getY(i)-p.getY(i))<.001);}
 }
 assert.ok(Array.from(uv.array).every(Number.isFinite));g.dispose();
});
