import * as THREE from 'three';
import {strikeRagdoll,stepRagdoll} from '../lux/game/ragdoll.js';
/** Same bounded rigid-trunk physics as impacts, retargeted onto the existing skinned hero. */
export class CharacterFall {
 private rag:any=null;private offsets=new Map<THREE.Object3D,number>();
 start(x:number,z:number,yaw:number,direction:THREE.Vector3){
  this.rag=strikeRagdoll({x,z,facing:yaw,scale:1,travelX:direction.x,travelZ:direction.z,awayX:direction.x,awayZ:direction.z,speed:3,rand:()=>.45,pose:null});this.rag.restFor=Infinity;
 }
 update(root:THREE.Group,dt:number,ground:number){
  if(!this.rag)return;stepRagdoll(this.rag,Math.min(dt,.05));const r=this.rag;
  for(const child of root.children){if(!this.offsets.has(child))this.offsets.set(child,child.position.y);child.position.y=this.offsets.get(child)!-.908;}
  root.position.set(r.x,ground+r.y,r.z);root.quaternion.set(r.qx,r.qy,r.qz,r.qw);
  applyFallenLimbs(root,r);
 }
 reset(root:THREE.Group){for(const [child,y]of this.offsets)child.position.y=y;this.offsets.clear();root.quaternion.identity();this.rag=null;}
}

export function applyFallenLimbs(root:THREE.Object3D,r:any){
  for(const [name,value]of [['thigh_l',r.pose.hipLs],['thigh_r',r.pose.hipRs],['calf_l',r.pose.kneeL],['calf_r',r.pose.kneeR],['upperarm_l',r.pose.shLs],['upperarm_r',r.pose.shRs],['lowerarm_l',r.pose.elbL],['lowerarm_r',r.pose.elbR]] as [string,number][]){const bone=root.getObjectByName(name);if(bone)bone.rotateX(value);}
}
