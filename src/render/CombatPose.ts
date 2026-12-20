import * as THREE from 'three';
export type CombatPoseState={armed:boolean;aiming:boolean;reload:number;reloading:boolean};
const origin=new THREE.Vector3(),elbow=new THREE.Vector3(),hand=new THREE.Vector3();
/** Two-bone upper-body IK layered after locomotion; leg clips stay untouched. */
function pointBone(bone:THREE.Object3D,end:THREE.Object3D,target:THREE.Vector3){
 bone.updateWorldMatrix(true,true);bone.getWorldPosition(origin);end.getWorldPosition(hand);
 const from=hand.clone().sub(origin).normalize(),to=target.clone().sub(origin).normalize();
 const rotation=new THREE.Quaternion().setFromUnitVectors(from,to),parent=new THREE.Quaternion();bone.parent?.getWorldQuaternion(parent);
 const local=parent.clone().invert().multiply(rotation).multiply(parent);bone.quaternion.premultiply(local);bone.updateWorldMatrix(true,true);
}
export function solveArm(root:THREE.Object3D,side:'r'|'l',target:THREE.Vector3){
 const upper=root.getObjectByName('upperarm_'+side),lower=root.getObjectByName('lowerarm_'+side),wrist=root.getObjectByName('hand_'+side);
 if(!upper||!lower||!wrist)return;
 upper.getWorldPosition(origin);lower.getWorldPosition(elbow);wrist.getWorldPosition(hand);
 const a=origin.distanceTo(elbow),b=elbow.distanceTo(hand),shoulder=origin.clone(),axis=target.clone().sub(shoulder),distance=Math.min(a+b-.005,Math.max(.05,axis.length()));axis.normalize();
 const along=(a*a-b*b+distance*distance)/(2*distance),height=Math.sqrt(Math.max(0,a*a-along*along));
 const pole=new THREE.Vector3(side==='r'?1:-1,-.8,0).applyQuaternion(root.getWorldQuaternion(new THREE.Quaternion()));pole.addScaledVector(axis,-pole.dot(axis)).normalize();
 const bend=shoulder.clone().addScaledVector(axis,along).addScaledVector(pole,height);
 pointBone(upper,lower,bend);pointBone(lower,wrist,shoulder.addScaledVector(axis,distance));
}
export function applyCombatPose(root:THREE.Object3D,state:CombatPoseState){
 if(!state.armed||!root.visible)return;
 root.updateWorldMatrix(true,true);
 const progress=state.reloading?Math.sin(state.reload*Math.PI):0;
 const right=new THREE.Vector3(.24,1.32-progress*.2,.34-progress*.08).applyMatrix4(root.matrixWorld);
 const left=new THREE.Vector3(-.02,1.27-progress*.4,.56-progress*.37).applyMatrix4(root.matrixWorld);
 solveArm(root,'r',right);solveArm(root,'l',left);
}
