import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
/** Small original scalp meshes with combed ridges, NOT a replacement humanoid model. */
export function citizenHairGeometry(style:number){
 const cap=new THREE.SphereGeometry(.116,16,9,0,Math.PI*2,0,style===1?2.05:1.85),p=cap.attributes.position;
 for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i);const ridge=1+.022*Math.sin(Math.atan2(x,z)*19+y*28);p.setXYZ(i,x*ridge,y*(style===1?1.1:.85),z*ridge);}
 const pieces:THREE.BufferGeometry[]=[cap];
 if(style===1){const back=new THREE.SphereGeometry(1,12,7);back.scale(.115,.15,.065);back.translate(0,-.09,-.075);pieces.push(back);}
 if(style===2){const tail=new THREE.SphereGeometry(1,10,7);tail.scale(.046,.16,.05);tail.rotateX(-.35);tail.translate(0,-.095,-.13);pieces.push(tail);}
 const g=mergeGeometries(pieces)!;for(const p of pieces)p.dispose();g.computeVertexNormals();return g;
}
