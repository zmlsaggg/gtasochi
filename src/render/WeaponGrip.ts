import * as THREE from 'three';
/** Authored-asset calibration, in source coordinates: grip, not bounding-box centre.
 * Runtime convention: metres, palm at origin, muzzle +Z, top +Y. */
export const WEAPON_FITS:Record<number,{length:number;yaw:number;grip:[number,number,number];support:[number,number,number]}>={
 3:{length:.23,yaw:-Math.PI/2,grip:[0,0,0],support:[.035,-.015,.015]},
 4:{length:.56,yaw:-Math.PI/2,grip:[0,-.12,0],support:[.015,.025,.24]},
 5:{length:.88,yaw:0,grip:[-.53,-1.30,2.30],support:[.015,.055,.29]},
 6:{length:.95,yaw:0,grip:[0,.075,-.13],support:[.015,.07,.33]},
 7:{length:1.02,yaw:-Math.PI/2,grip:[.08,-.12,0],support:[.015,.005,.37]}
};
export function fitWeaponAsset(source:THREE.Object3D,index:number){
 const fit=WEAPON_FITS[index];source.updateMatrixWorld(true);
 const size=new THREE.Box3().setFromObject(source).getSize(new THREE.Vector3()),scale=fit.length/Math.max(size.x,size.y,size.z);
 const pivot=new THREE.Group();pivot.name='Calibrated weapon grip';
 // Preserve all authored node/bone transforms; rotate and translate a wrapper instead.
 const placement=new THREE.Group();placement.rotation.y=fit.yaw;placement.scale.setScalar(scale);
 placement.position.copy(new THREE.Vector3(...fit.grip).multiplyScalar(-scale).applyAxisAngle(new THREE.Vector3(0,1,0),fit.yaw));
 placement.add(source);pivot.add(placement);pivot.userData.support=fit.support;
 const bounds=new THREE.Box3().setFromObject(pivot);pivot.userData.muzzle=[0,bounds.max.y-.025,bounds.max.z];
 return pivot;
}
export function weaponFrame(root:THREE.Object3D,index:number,reload=0,attack=0,direction?:THREE.Vector3){
 root.updateWorldMatrix(true,false);
 const position=new THREE.Vector3(index===2?-.20:-.10,index===2?1.1:1.28,index===2?.23:index===3?.36:.14).applyMatrix4(root.matrixWorld);
 const quaternion=root.getWorldQuaternion(new THREE.Quaternion());
 if(direction){const horizontal=new THREE.Vector3(0,0,1).applyQuaternion(quaternion);quaternion.premultiply(new THREE.Quaternion().setFromUnitVectors(horizontal,direction.clone().normalize()));}
 if(index===2)quaternion.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-1.05+attack*1.5,0,attack*-.4)));
 if(reload){position.y-=reload*.17;quaternion.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-.35*reload,0,.2*reload)));}
 return {position,quaternion};
}
