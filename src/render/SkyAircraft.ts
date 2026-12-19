import * as THREE from 'three';
/** Occasional original low-cost airliner silhouette, no traffic AI or external assets. */
export class SkyAircraft{
 readonly root=new THREE.Group();private elapsed=0;private anchor=new THREE.Vector3();private wasVisible=false;
 constructor(){
  const white=new THREE.MeshStandardMaterial({color:0xd2d6d8,roughness:.65});
  const body=new THREE.Mesh(new THREE.CapsuleGeometry(1.8,22,4,8),white);body.rotation.x=Math.PI/2;this.root.add(body);
  const wing=new THREE.Mesh(new THREE.BoxGeometry(30,.25,5),white);wing.position.z=1;wing.rotation.y=.13;this.root.add(wing);
  const tail=new THREE.Mesh(new THREE.BoxGeometry(10,.2,3),white);tail.position.z=-10;this.root.add(tail);
  const fin=new THREE.Mesh(new THREE.BoxGeometry(.3,4,5),white);fin.position.set(0,2,-10);this.root.add(fin);
  for(const x of [-7,7]){const engine=new THREE.Mesh(new THREE.CylinderGeometry(1,1,3,8),white);engine.rotation.x=Math.PI/2;engine.position.set(x,-1,2);this.root.add(engine);}
  this.root.visible=false;
 }
 update(dt:number,focus:THREE.Vector3){this.elapsed+=dt;const phase=this.elapsed%210,visible=phase>28&&phase<100;if(visible&&!this.wasVisible)this.anchor.copy(focus);this.wasVisible=visible;this.root.visible=visible;if(visible){this.root.position.set(this.anchor.x-2400+(phase-28)*68,this.anchor.y+850,this.anchor.z-1200);this.root.rotation.y=Math.PI/2;}}
 dispose(){this.root.traverse(o=>{if(o instanceof THREE.Mesh){o.geometry.dispose();(o.material as THREE.Material).dispose();}});this.root.removeFromParent();}
}
