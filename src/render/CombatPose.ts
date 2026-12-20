import * as THREE from 'three';
import {weaponFrame,WEAPON_FITS} from './WeaponGrip';
export type CombatPoseState={armed:boolean;aiming:boolean;reload:number;reloading:boolean;weaponIndex?:number;attack?:number};
const origin=new THREE.Vector3(),elbow=new THREE.Vector3(),hand=new THREE.Vector3();
/** Two-bone upper-body IK layered after locomotion; leg clips stay untouched. */
function pointBone(bone:THREE.Object3D,end:THREE.Object3D,target:THREE.Vector3){
 bone.updateWorldMatrix(true,true);bone.getWorldPosition(origin);end.getWorldPosition(hand);
 const from=hand.clone().sub(origin).normalize(),to=target.clone().sub(origin).normalize();
 const rotation=new THREE.Quaternion().setFromUnitVectors(from,to),parent=new THREE.Quaternion();bone.parent?.getWorldQuaternion(parent);
 bone.quaternion.premultiply(parent.clone().invert().multiply(rotation).multiply(parent));bone.updateWorldMatrix(true,true);
}
export function solveArm(root:THREE.Object3D,side:'r'|'l',target:THREE.Vector3){
 const upper=root.getObjectByName('upperarm_'+side),lower=root.getObjectByName('lowerarm_'+side),wrist=root.getObjectByName('hand_'+side);
 if(!upper||!lower||!wrist)return;
 root.updateWorldMatrix(true,true);
 upper.getWorldPosition(origin);lower.getWorldPosition(elbow);wrist.getWorldPosition(hand);
 const a=origin.distanceTo(elbow),b=elbow.distanceTo(hand),shoulder=origin.clone(),axis=target.clone().sub(shoulder),distance=Math.min(a+b-.005,Math.max(.05,axis.length()));axis.normalize();
 const along=(a*a-b*b+distance*distance)/(2*distance),height=Math.sqrt(Math.max(0,a*a-along*along));
 // This rig's RIGHT side is -X. The old +X pole crossed both elbows through the chest.
 const pole=new THREE.Vector3(side==='r'?-1:1,-.8,0).applyQuaternion(root.getWorldQuaternion(new THREE.Quaternion()));pole.addScaledVector(axis,-pole.dot(axis)).normalize();
 const bend=shoulder.clone().addScaledVector(axis,along).addScaledVector(pole,height);
 pointBone(upper,lower,bend);pointBone(lower,wrist,shoulder.addScaledVector(axis,distance));
}
const rests=new WeakMap<THREE.Object3D,THREE.Quaternion>();
function rest(bone:THREE.Object3D){let q=rests.get(bone);if(!q){q=bone.quaternion.clone();rests.set(bone,q);}return q;}
/** Orient the palm from the actual finger bases, independent of exported bone axes. */
function gripHand(root:THREE.Object3D,side:'r'|'l',frame:THREE.Quaternion,closed=true){
 const wrist=root.getObjectByName('hand_'+side),middle=root.getObjectByName('middle_01_'+side),index=root.getObjectByName('index_01_'+side);
 if(!wrist||!middle||!index)return;
 const forward=middle.position.clone().normalize(),across=index.position.clone().sub(middle.position);across.addScaledVector(forward,-across.dot(forward)).normalize();
 const normal=new THREE.Vector3().crossVectors(forward,across).normalize();
 const source=new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(across,normal,forward));
 const desiredAcross=new THREE.Vector3(0,side==='r'?1:-1,0).applyQuaternion(frame),desiredForward=new THREE.Vector3(0,0,1).applyQuaternion(frame);
 const desiredNormal=new THREE.Vector3().crossVectors(desiredForward,desiredAcross).normalize();
 const desired=new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(desiredAcross,desiredNormal,desiredForward));
 const parent=wrist.parent!.getWorldQuaternion(new THREE.Quaternion());wrist.quaternion.copy(parent.invert().multiply(desired).multiply(source.invert()));wrist.updateWorldMatrix(true,true);
 for(const finger of ['index','middle','ring','pinky','thumb'])for(let joint=1;joint<=3;joint++){
  const bone=root.getObjectByName(`${finger}_0${joint}_${side}`);if(!bone)continue;
  bone.quaternion.copy(rest(bone));if(!closed)continue;
  const child=bone.children.find(c=>c instanceof THREE.Bone);if(!child)continue;
  bone.updateWorldMatrix(true,true);
  const along=child.getWorldPosition(new THREE.Vector3()).sub(bone.getWorldPosition(new THREE.Vector3())).normalize();
  const inward=desiredNormal.clone().negate(),axis=new THREE.Vector3().crossVectors(along,inward).normalize();
  const angle=finger==='thumb'?.25:joint===1?.35:joint===2?1.0:.8;
  const pq=bone.parent!.getWorldQuaternion(new THREE.Quaternion());bone.quaternion.premultiply(pq.clone().invert().multiply(new THREE.Quaternion().setFromAxisAngle(axis,angle)).multiply(pq));
 }
 wrist.updateWorldMatrix(true,true);
}
export function applyCombatPose(root:THREE.Object3D,state:CombatPoseState,direction?:THREE.Vector3){
 const index=state.weaponIndex??(state.armed?5:0),attack=state.attack??0;
 if(!root.visible)return;
 if(index===0&&!attack){return;}
 root.updateWorldMatrix(true,true);
 if(index<=1){
  const q=root.getWorldQuaternion(new THREE.Quaternion());
  for(const side of ['r','l'] as const){const target=new THREE.Vector3(side==='r'?-.21:.21,1.28,side==='r'?.23+attack*.20:.20).applyMatrix4(root.matrixWorld);solveArm(root,side,target);gripHand(root,side,q);}
  return;
 }
 const progress=state.reloading?Math.sin(state.reload*Math.PI):0,frame=weaponFrame(root,index,progress,attack,direction);
 const forward=new THREE.Vector3(0,0,1).applyQuaternion(frame.quaternion);
 const rightFrame=frame.quaternion.clone();if(index===2)rightFrame.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),Math.PI/2));
 const rightForward=new THREE.Vector3(0,0,1).applyQuaternion(rightFrame);
 solveArm(root,'r',frame.position.clone().addScaledVector(rightForward,-.075));gripHand(root,'r',rightFrame);
 if(index>=3){
  const support=new THREE.Vector3(...WEAPON_FITS[index].support).applyQuaternion(frame.quaternion).add(frame.position);
  if(progress){support.y-=progress*.2;support.addScaledVector(forward,-progress*.2);}
  solveArm(root,'l',support.addScaledVector(forward,-.075));gripHand(root,'l',frame.quaternion,!state.reloading);
 }
}
