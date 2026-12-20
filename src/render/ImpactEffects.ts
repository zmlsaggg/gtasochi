import * as THREE from 'three';
/** Bounded, non-graphic impact art: 96 wall chips / 24 short blood sprays, no dismemberment. */
export class ImpactEffects {
 readonly root=new THREE.Group();
 private marks:{mesh:THREE.Mesh;age:number;host:THREE.Object3D}[]=[];
 private sprays:{mesh:THREE.InstancedMesh;age:number;origin:THREE.Vector3;direction:THREE.Vector3}[]=[];
 private geometry=new THREE.PlaneGeometry(1,1);
 private map:THREE.CanvasTexture;
 private material:THREE.MeshBasicMaterial;
 private bloodGeometry=new THREE.SphereGeometry(.025,4,3);
 private bloodMaterial=new THREE.MeshBasicMaterial({color:0x8c1424});
 constructor(scene:THREE.Scene){
  this.root.userData.ignoreShots=true;scene.add(this.root);const canvas=document.createElement('canvas');canvas.width=canvas.height=64;const c=canvas.getContext('2d')!,g=c.createRadialGradient(32,32,3,32,32,31);g.addColorStop(0,'#020202f5');g.addColorStop(.32,'#111111e0');g.addColorStop(.65,'#1d171799');g.addColorStop(1,'#00000000');c.fillStyle=g;c.fillRect(0,0,64,64);
  this.map=new THREE.CanvasTexture(canvas);this.material=new THREE.MeshBasicMaterial({map:this.map,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,side:THREE.DoubleSide});
 }
 wall(hit:THREE.Intersection){
  if(!hit.face||!(hit.object instanceof THREE.Mesh)||hit.object.userData.ignoreShots)return;
  const normal=hit.face.normal.clone().applyMatrix3(new THREE.Matrix3().getNormalMatrix(hit.object.matrixWorld)).normalize();
  const mesh=new THREE.Mesh(this.geometry,this.material);mesh.position.copy(hit.point).addScaledVector(normal,.012);mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),normal);mesh.rotateZ(Math.random()*6.28);mesh.scale.setScalar(.09+Math.random()*.045);mesh.renderOrder=4;this.root.add(mesh);this.marks.push({mesh,age:0,host:hit.object});
  if(this.marks.length>96)this.marks.shift()!.mesh.removeFromParent();
 }
 blood(point:THREE.Vector3,direction:THREE.Vector3){
  const mesh=new THREE.InstancedMesh(this.bloodGeometry,this.bloodMaterial,10);mesh.frustumCulled=false;mesh.visible=false;this.root.add(mesh);this.sprays.push({mesh,age:0,origin:point.clone(),direction:direction.clone()});if(this.sprays.length>24){const old=this.sprays.shift()!.mesh;old.removeFromParent();old.dispose();}
 }
 update(dt:number){
  for(let i=this.marks.length-1;i>=0;i--){const m=this.marks[i];m.age+=dt;let ancestor:THREE.Object3D=m.host;while(ancestor.parent)ancestor=ancestor.parent;if(m.age>60||ancestor!==this.root.parent){m.mesh.removeFromParent();this.marks.splice(i,1);}}
  const matrix=new THREE.Matrix4();for(let i=this.sprays.length-1;i>=0;i--){const s=this.sprays[i];s.mesh.visible=true;s.age+=dt;if(s.age>.65){s.mesh.removeFromParent();s.mesh.dispose();this.sprays.splice(i,1);continue;}for(let j=0;j<10;j++){const t=s.age;matrix.makeTranslation(s.origin.x+(s.direction.x*1.1+Math.sin(j*4)*.7)*t,s.origin.y+(.3+(j%3)*.25)*t-3*t*t,s.origin.z+(s.direction.z*1.1+Math.cos(j*4)*.7)*t);s.mesh.setMatrixAt(j,matrix);}s.mesh.instanceMatrix.needsUpdate=true;}
 }
 dispose(){for(const s of this.sprays)s.mesh.dispose();this.root.removeFromParent();this.geometry.dispose();this.map.dispose();this.material.dispose();this.bloodGeometry.dispose();this.bloodMaterial.dispose();this.marks=[];this.sprays=[];}
}
