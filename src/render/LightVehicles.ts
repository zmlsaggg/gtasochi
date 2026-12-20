import * as THREE from 'three';
import {groundAt,groundNormalAt} from '../lux/world/ground.js';
import {solveArm} from './CombatPose';
export type LightKind='bicycle'|'scooter';
export type LightSlot={kind:LightKind;root:THREE.Group;state:any;wheels:THREE.Group[];steering:THREE.Group};
/** Original compact two-wheel models; no downloaded/proprietary assets. +Z is forward. */
export function makeLightVehicle(kind:LightKind):LightSlot{
 const root=new THREE.Group();root.name=kind==='bicycle'?'Городской велосипед':'Городской скутер';
 const paint=new THREE.MeshStandardMaterial({color:kind==='bicycle'?0x3b8e86:0xbc6146,roughness:.4,metalness:.4}),metal=new THREE.MeshStandardMaterial({color:0x989d9e,roughness:.4,metalness:.8}),rubber=new THREE.MeshStandardMaterial({color:0x202326,roughness:.9}),seat=new THREE.MeshStandardMaterial({color:0x383332,roughness:.9});
 const bar=(a:number[],b:number[],r:number,m:THREE.Material,parent:THREE.Object3D=root)=>{const start=new THREE.Vector3(...a as [number,number,number]),end=new THREE.Vector3(...b as [number,number,number]),delta=end.clone().sub(start),mesh=new THREE.Mesh(new THREE.CylinderGeometry(r,r,delta.length(),8),m);mesh.position.copy(start).add(end).multiplyScalar(.5);mesh.quaternion.setFromUnitVectors(THREE.Object3D.DEFAULT_UP,delta.normalize());parent.add(mesh);return mesh;};
 const box=(w:number,h:number,d:number,x:number,y:number,z:number,m:THREE.Material)=>{const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);mesh.position.set(x,y,z);root.add(mesh);return mesh;};
 const bicycle=kind==='bicycle',radius=bicycle?.36:.27,half=bicycle?.56:.65,wheels:THREE.Group[]=[];
 for(const z of [-half,half]){const wheel=new THREE.Group();wheel.position.set(0,radius,z);const tyre=new THREE.Mesh(new THREE.TorusGeometry(radius-.035,.035,8,24),rubber);tyre.rotation.y=Math.PI/2;wheel.add(tyre);const rim=new THREE.Mesh(new THREE.TorusGeometry(radius-.075,.014,5,24),metal);rim.rotation.y=Math.PI/2;wheel.add(rim);for(let i=0;i<8;i++){const angle=i*Math.PI/8;bar([0,-Math.cos(angle)*(radius-.08),-Math.sin(angle)*(radius-.08)],[0,Math.cos(angle)*(radius-.08),Math.sin(angle)*(radius-.08)],.006,metal,wheel);}root.add(wheel);wheels.push(wheel);}
 if(bicycle){
  for(const [a,b]of [[[0,.4,-.12],[0,.9,-.3]],[[0,.9,-.3],[0,.94,.43]],[[0,.94,.43],[0,.4,-.12]],[[0,.4,-.12],[0,.36,-half]],[[0,.36,-half],[0,.9,-.3]],[[0,.94,.43],[0,.36,half]]])bar(a,b,.025,paint);
  bar([0,.9,-.3],[0,1.03,-.32],.025,metal);box(.2,.055,.27,0,1.02,-.34,seat);
  bar([-.19,.4,-.12],[.19,.4,-.12],.022,metal);box(.14,.035,.085,-.22,.4,-.12,rubber);box(.14,.035,.085,.22,.4,-.12,rubber);
 }else{
  box(.42,.12,.85,0,.32,-.08,paint);box(.4,.32,.55,0,.55,-.38,paint);box(.4,.09,.64,0,.8,-.34,seat);box(.38,.58,.13,0,.63,.4,paint);
  bar([0,.27,half],[0,1.07,.47],.045,metal);
  const light=new THREE.Mesh(new THREE.SphereGeometry(.1,10,7),new THREE.MeshStandardMaterial({color:0xffedba,emissive:0xffdd99,emissiveIntensity:.3}));light.position.set(0,1.04,.57);root.add(light);box(.22,.07,.03,0,.62,-.7,new THREE.MeshStandardMaterial({color:0x972d27,emissive:0x65140f}));
 }
 const steering=new THREE.Group();steering.position.set(0,bicycle?1.08:1.1,.46);root.add(steering);bar([0,-.2,0],[0,0,0],.026,metal,steering);bar([-.32,0,0],[.32,0,0],.023,metal,steering);bar([-.34,0,0],[-.22,0,0],.031,rubber,steering);bar([.22,0,0],[.34,0,0],.031,rubber,steering);
 root.traverse(o=>{if(o instanceof THREE.Mesh){o.castShadow=true;o.receiveShadow=true;}});
 return {kind,root,wheels,steering,state:{transport:kind,x:0,y:0,heading:0,speed:0,vx:0,vy:0,elevation:0,distance:0}};
}
export function updateLightVehicle(slot:LightSlot,state=slot.state){
 const n=groundNormalAt(state.x,state.y,state.elevation),tilt=new THREE.Quaternion().setFromUnitVectors(THREE.Object3D.DEFAULT_UP,new THREE.Vector3(n.x,n.y,n.z).normalize());
 slot.root.position.set(state.x,groundAt(state.x,state.y,state.elevation),-state.y);slot.root.quaternion.copy(tilt).multiply(new THREE.Quaternion().setFromAxisAngle(THREE.Object3D.DEFAULT_UP,state.heading+Math.PI/2)).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),state.lean??0));
 for(const wheel of slot.wheels)wheel.rotation.x=(state.distance??0)/(slot.kind==='bicycle'?.36:.27);slot.steering.rotation.y=state.steer??0;
}
export function poseRider(root:THREE.Group,slot:LightSlot,state:any){
 root.position.copy(slot.root.position);root.quaternion.copy(slot.root.quaternion);
 // Lower the animated pelvis onto the seat; knees flex rather than standing above the saddle.
 root.position.y-=slot.kind==='bicycle'?.0:.18;
 const phase=(state.distance??0)*3,cycling=slot.kind==='bicycle'&&state.speed>.1;
 for(const side of ['l','r']){const wave=cycling?Math.sin(phase+(side==='l'?0:Math.PI))*.3:0;root.getObjectByName('thigh_'+side)?.rotateX(-1.05+wave);root.getObjectByName('calf_'+side)?.rotateX(1.45-wave*.7);root.getObjectByName('foot_'+side)?.rotateX(-.25);}
 root.getObjectByName('spine_01')?.rotateX(.12);root.updateWorldMatrix(true,true);
 for(const [side,x]of [['l',-.29],['r',.29]] as const){const target=new THREE.Vector3(x,0,0);slot.steering.localToWorld(target);solveArm(root,side,target);}
}
export function disposeLightVehicle(slot:LightSlot){const materials=new Set<THREE.Material>();slot.root.traverse(o=>{if(o instanceof THREE.Mesh){o.geometry.dispose();for(const m of Array.isArray(o.material)?o.material:[o.material])materials.add(m);}});for(const m of materials)m.dispose();slot.root.removeFromParent();}
