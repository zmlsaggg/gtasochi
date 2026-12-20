import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {clipRoad,roadUV} from '../world/road-layout.js';
import {edgeSupportHeight} from '../lux/world/terrain.js';
import {drapeGeometry} from '../lux/render/terrain-mesh.js';
import {enhanceStreetMaterial} from './StreetMaterials';
/** Lightweight distant asphalt from the already-loaded canonical road graph.
 * Independent of building-chunk visibility. Incremental/cancellable, no extra network requests.
 */
export class RoadContinuity {
 readonly root=new THREE.Group();private key='';private job:Generator|null=null;private pending:THREE.Group|null=null;
 private material:THREE.MeshStandardMaterial;private shared:THREE.MeshStandardMaterial;
 private center={value:new THREE.Vector3()};private radius={value:900};
 constructor(source:THREE.MeshStandardMaterial){
  this.shared=source;this.material=source.clone();this.material.transparent=true;this.material.depthWrite=true;enhanceStreetMaterial(this.material);
  const before=this.material.onBeforeCompile;this.material.onBeforeCompile=(s,r)=>{before.call(this.material,s,r);s.uniforms.corridorCenter=this.center;s.uniforms.corridorRadius=this.radius;s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nuniform vec3 corridorCenter;uniform float corridorRadius;').replace('#include <opaque_fragment>','diffuseColor.a*=1.-smoothstep(corridorRadius*.78,corridorRadius,length(streetPosition.xz-corridorCenter.xz)); if(diffuseColor.a<.05)discard;\n#include <opaque_fragment>');};this.material.customProgramCacheKey=()=> 'road-corridor-v1';this.root.name='Continuous road corridor';
 }
 private release(g:THREE.Group|null){g?.traverse(o=>{if(o instanceof THREE.Mesh)o.geometry.dispose();});g?.removeFromParent();}
 get preparing(){return !!this.job;}
 update(x:number,z:number,world:any,range=1000){
  if(this.material.map!==this.shared.map){this.material.map=this.shared.map;this.material.normalMap=this.shared.normalMap;this.material.roughnessMap=this.shared.roughnessMap;this.material.needsUpdate=true;}
  this.material.color.copy(this.shared.color);this.material.roughness=this.shared.roughness;
  const key=`${Math.floor(x/100)}:${Math.floor(z/100)}:${range}`;
  if(key!==this.key){this.key=key;this.job?.return(null);this.release(this.pending);this.pending=new THREE.Group();this.job=this.build(x,z,world,range,this.pending);}
  const deadline=performance.now()+2;while(this.job&&performance.now()<deadline){if(this.job.next().done)this.job=null;}
 }
 private *build(x:number,z:number,world:any,range:number,group:THREE.Group){
  const ranked:{s:any;d:number}[]=[];let scanned=0;for(const s of world.roadGrid.near(x,-z,range,[])){if(!s.edge.tunnel&&!s.edge.pedestrianZone)ranked.push({s,d:Math.hypot((s.ax+s.bx)/2-x,-(s.ay+s.by)/2-z)});if(++scanned%128===0)yield;}
  ranked.sort((a,b)=>a.d-b.d);yield;const candidates=ranked.slice(0,1800);
  const parts:THREE.BufferGeometry[]=[];let vertices=0;
  const flush=()=>{if(!parts.length)return;const merged=mergeGeometries(parts,false);for(const p of parts)p.dispose();parts.length=0;if(merged){const mesh=new THREE.Mesh(merged,this.material);mesh.receiveShadow=true;group.add(mesh);if(!this.root.children.length){this.root.add(group);this.center.value.set(x,0,z);this.radius.value=range;}}};
  try{for(const {s}of candidates){const ends=clipRoad({x:s.ax,z:-s.ay},{x:s.bx,z:-s.by},x-range,z-range,x+range,z+range);if(!ends)continue;
   const [a,b]=ends,dx=b.x-a.x,dz=b.z-a.z,length=Math.hypot(dx,dz);if(length<.3)continue;const half=s.edge.width/2,nx=-dz/length*half,nz=dx/length*half;
   const steps=Math.ceil(length/48);for(let j=0;j<steps;j++){const p={x:a.x+dx*j/steps,z:a.z+dz*j/steps},q={x:a.x+dx*(j+1)/steps,z:a.z+dz*(j+1)/steps};const pts=[{x:p.x+nx,z:p.z+nz},{x:p.x-nx,z:p.z-nz},{x:q.x+nx,z:q.z+nz},{x:q.x-nx,z:q.z-nz}];
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pts.flatMap(v=>[v.x,edgeSupportHeight(s.edge,v.x,-v.z)+.008,v.z]),3));g.setAttribute('uv',new THREE.Float32BufferAttribute(pts.flatMap(v=>roadUV(v.x,v.z)),2));g.setIndex([0,2,1,2,3,1]);
    if(!s.edge.bridge)(drapeGeometry as any)(g,.008);g.computeVertexNormals();vertices+=g.attributes.position.count;parts.push(g);if(parts.length>=64)flush();yield;
    if(vertices>300000)break;
   }if(vertices>300000)break;
  }flush();const old=this.root.children.filter(o=>o!==group);if(!group.parent)this.root.add(group);this.pending=null;this.center.value.set(x,0,z);this.radius.value=range;for(const g of old)this.release(g as THREE.Group);
  }finally{for(const p of parts)p.dispose();}
 }
 dispose(){this.job?.return(null);this.release(this.pending);for(const g of [...this.root.children])this.release(g as THREE.Group);this.root.removeFromParent();this.material.dispose();}
}
