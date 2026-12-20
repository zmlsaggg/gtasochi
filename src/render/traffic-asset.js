import {installDamageShader} from './vehicle-damage-material.js';
import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
/** Reuse the licensed player sedan for instanced traffic; no per-car texture/model downloads. */
export function detailedTrafficBatches(root,capacity=16,length=4.4){
 root.updateMatrixWorld(true);
 const bounds=new THREE.Box3().setFromObject(root),size=bounds.getSize(new THREE.Vector3()),center=bounds.getCenter(new THREE.Vector3()),s=4.4/size.z;
 const normalization=new THREE.Matrix4().makeScale(s,s,s*length/4.4).multiply(new THREE.Matrix4().makeTranslation(-center.x,-bounds.min.y,-center.z));
 const groups=new Map();
 root.traverse(o=>{
  if(!o.isMesh||o.isSkinnedMesh)return;
  const materials=Array.isArray(o.material)?o.material:[o.material];
  const ranges=Array.isArray(o.material)?o.geometry.groups:[{start:0,count:o.geometry.index?.count??o.geometry.attributes.position.count,materialIndex:0}];
  for(const range of ranges){
   const material=materials[range.materialIndex??0];if(!material)continue;
   const subset=o.geometry.clone(),indices=[];
   for(let i=range.start;i<range.start+range.count;i++)indices.push(subset.index?subset.index.getX(i):i);
   subset.setIndex(indices);const geometry=subset.toNonIndexed();subset.dispose();geometry.applyMatrix4(normalization.clone().multiply(o.matrixWorld));
   for(const key of Object.keys(geometry.attributes))if(!['position','normal','uv'].includes(key))geometry.deleteAttribute(key);
   if(!geometry.attributes.normal)geometry.computeVertexNormals();if(!geometry.attributes.uv)geometry.setAttribute('uv',new THREE.Float32BufferAttribute(new Float32Array(geometry.attributes.position.count*2),2));
   if(!groups.has(material))groups.set(material,[]);groups.get(material).push(geometry);
  }
 });
 const batches=[];
 for(const [sourceMaterial,parts] of groups){
  const material=sourceMaterial.clone();
  const geometry=mergeGeometries(parts,false);for(const part of parts)part.dispose();if(!geometry)continue;
  const paint=material.name==='primary';
  if(material.isMeshStandardMaterial){material.vertexColors=false;if(paint){material.color.setHex(0xffffff);material.metalness=.35;material.roughness=.28;}if(material.name.includes('glass')){material.transparent=true;material.opacity=.65;material.depthWrite=false;material.roughness=.1;}}
  const damage=new THREE.InstancedBufferAttribute(new Float32Array(capacity*2),2);geometry.setAttribute('vehicleDamage',damage);
  installDamageShader(material,true,material.name.includes('glass'),paint);
  const mesh=new THREE.InstancedMesh(geometry,material,capacity);mesh.count=0;mesh.frustumCulled=false;mesh.receiveShadow=true;mesh.userData.detailedTraffic=true;
  if(paint)mesh.setColorAt(0,new THREE.Color(0xffffff));batches.push({mesh,paint,damage});
 }
 return batches;
}
