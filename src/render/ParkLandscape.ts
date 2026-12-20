import * as THREE from 'three';
import {planPark} from '../world/park-layout.js';
import {createVegetation} from './Vegetation';
import {groundHeight} from '../lux/world/terrain.js';
import {drapeGeometry} from '../lux/render/terrain-mesh.js';
import {pointInFootprint} from '../world/map-style.js';
const pathMaterial=new THREE.MeshStandardMaterial({color:0xb0a48a,roughness:1}),wood=new THREE.MeshStandardMaterial({color:0x6f6555,roughness:.94}),iron=new THREE.MeshStandardMaterial({color:0x47574f,roughness:.78,metalness:.22});
/** Nested vegetation is fed into the existing spatial LOD micro-batcher. */
export function parkLandscape(points:{x:number;z:number}[],seed:number,world:any,low=false){
 const group=new THREE.Group();group.userData.landscape=true;const props:any[]=[];
 const blocked=(x:number,z:number)=>!!world?.onRoad?.(x,-z,2)||!!world?.isWater?.(x,-z)||!!world?.grid?.near(x,-z,1,[]).some((b:any)=>pointInFootprint({x,z},b.pts.map((p:number[])=>({x:p[0],z:-p[1]}))));
 const plan:any=(planPark as any)(points,seed,blocked,low);group.userData.parkPlan=plan;
 for(const t of plan.trees){group.add(createVegetation(t.x,t.z,groundHeight(t.x,t.z),t.height,t.conifer,seed*.13));props.push({x:t.x,y:-t.z,r:t.height*.045,kind:'tree',height:t.height,hp:0,ref:{y:groundHeight(t.x,t.z)}});}
 // Short cutout crowns reuse the photo vegetation, not opaque green spheres.
 for(const b of plan.bushes)group.add(createVegetation(b.x,b.z,groundHeight(b.x,b.z),b.height,false,seed*.19));
 for(const [a,b]of plan.paths){const dx=b.x-a.x,dz=b.z-a.z,length=Math.hypot(dx,dz),nx=-dz/length*.9,nz=dx/length*.9;const pts=[{x:a.x+nx,z:a.z+nz},{x:a.x-nx,z:a.z-nz},{x:b.x+nx,z:b.z+nz},{x:b.x-nx,z:b.z-nz}];const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pts.flatMap(p=>[p.x,.13,p.z]),3));g.setAttribute('uv',new THREE.Float32BufferAttribute([0,0,1,0,0,length,1,length],2));g.setIndex([0,2,1,2,3,1]);(drapeGeometry as any)(g,.13);g.computeVertexNormals();group.add(new THREE.Mesh(g,pathMaterial));}
 const bar=(a:THREE.Vector3,b:THREE.Vector3,r:number,material:THREE.Material)=>{const delta=b.clone().sub(a);const mesh=new THREE.Mesh(new THREE.CylinderGeometry(r,r,delta.length(),5),material);mesh.position.copy(a).add(b).multiplyScalar(.5);mesh.quaternion.setFromUnitVectors(THREE.Object3D.DEFAULT_UP,delta.normalize());group.add(mesh);};
 for(const [i,[a,b]]of plan.fences.entries()){const mat=i%2?wood:iron;const count=Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/.8);for(let j=0;j<=count;j++){const t=j/count,x=a.x+(b.x-a.x)*t,z=a.z+(b.z-a.z)*t,y=groundHeight(x,z);bar(new THREE.Vector3(x,y,z),new THREE.Vector3(x,y+1.05,z),.04,mat);props.push({x,y:-z,r:.18,kind:'fence',height:1.05,hp:0,ref:{y}});}for(const h of [.4,.85])bar(new THREE.Vector3(a.x,groundHeight(a.x,a.z)+h,a.z),new THREE.Vector3(b.x,groundHeight(b.x,b.z)+h,b.z),.035,mat);}
 group.userData.generatedProps=props;return group;
}
