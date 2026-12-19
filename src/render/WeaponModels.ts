import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
/** Original local fallback meshes. Metres, grip at origin, muzzle along +Z. No network dependency. */
export function makeWeaponModel(index:number){
 const group=new THREE.Group();group.name=['','','','Pistol','SMG','Assault rifle','Rotary gun','Pump shotgun'][index]??'Weapon';
 const metal=new THREE.MeshStandardMaterial({color:0x424b50,metalness:.8,roughness:.3});
 const grip=new THREE.MeshStandardMaterial({color:0x242a29,roughness:.85});
 const wood=new THREE.MeshStandardMaterial({color:0x805334,roughness:.68});
 const parts=new Map<THREE.Material,THREE.BufferGeometry[]>();
 const add=(geometry:THREE.BufferGeometry,material:THREE.Material,x:number,y:number,z:number,rx=0)=>{
  geometry.rotateX(rx);geometry.translate(x,y,z);if(!parts.has(material))parts.set(material,[]);parts.get(material)!.push(geometry.toNonIndexed());geometry.dispose();
 };
 const box=(w:number,h:number,d:number,x:number,y:number,z:number,mat:THREE.Material=metal)=>add(new THREE.BoxGeometry(w,h,d),mat,x,y,z);
 const tube=(r:number,l:number,x:number,y:number,z:number)=>add(new THREE.CylinderGeometry(r,r,l,12),metal,x,y,z,Math.PI/2);
 if(index===3){
  box(.038,.055,.19,0,.055,.06);box(.035,.035,.18,0,.016,.06,grip);box(.034,.095,.055,0,-.028,-.005,grip);
  tube(.009,.1,0,.04,.14);box(.012,.012,.012,0,.087,.137);box(.025,.009,.015,0,.087,-.02);
  for(let i=0;i<6;i++)box(.039,.003,.002,0,.064,-.017+i*.006,grip);
 }else{
  const shotgun=index===7,smg=index===4,rotary=index===6;
  const length=shotgun?.76:smg?.36:.6;
  box(rotary?.14:.065,.085,smg?.25:.32,0,.025,.03);
  box(.043,.14,.066,0,-.075,-.07,grip);
  if(!shotgun&&!rotary){box(.045,.19,.08,0,-.095,.08,grip);for(let i=0;i<5;i++)box(.047,.003,.065,0,-.025-i*.028,.08);}
  box(.05,.055,.2,0,.01,-.2,shotgun?wood:grip);box(.065,.13,.035,0,-.017,-.31,grip);
  if(rotary){for(let i=0;i<6;i++){const angle=i*Math.PI/3;tube(.015,.55,Math.cos(angle)*.052,.04+Math.sin(angle)*.052,.39);}tube(.08,.04,0,.04,.53);}
  else{tube(shotgun?.018:.013,length*.65,0,.05,length*.43);tube(.022,.023,0,.05,length*.76);}
  box(.062,.055,shotgun?.18:.17,0,.004,.23,shotgun?wood:grip);
  for(let i=0;i<7;i++)box(.067,.006,.006,0,.025,.16+i*.021,metal);
  box(.016,.037,.018,0,.09,length*.64);box(.025,.022,.023,0,.084,-.05);
  if(shotgun)tube(.013,.4,0,.012,.39);
 }
 // Trigger guard and trigger, separate from the grip silhouette.
 box(.038,.008,.07,0,-.065,.053);box(.008,.06,.008,-.017,-.036,.083);box(.008,.06,.008,.017,-.036,.083);box(.007,.027,.008,0,-.024,.048);
 for(const [material,geometries] of parts){const geometry=mergeGeometries(geometries)!;for(const g of geometries)g.dispose();const mesh=new THREE.Mesh(geometry,material);mesh.castShadow=true;group.add(mesh);}
 group.userData.muzzle=index===3?.19:index===7?.61:index===4?.3:.51;
 return group;
}
