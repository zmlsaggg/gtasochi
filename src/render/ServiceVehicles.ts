import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
/** Small local authored fleet, loaded once after Start; all clones share immutable asset resources. */
export class ServiceVehicles {
 private templates=new Map<string,THREE.Group>();private disposed=false;
 async load(){const loader=new GLTFLoader();for(const name of ['taxi','ambulance','firetruck']){
  const asset=await loader.loadAsync(`${import.meta.env.BASE_URL}models/services/${name}.glb`);
  if(this.disposed){this.release(asset.scene);return;}
  asset.scene.updateMatrixWorld(true);const bounds=new THREE.Box3().setFromObject(asset.scene),size=bounds.getSize(new THREE.Vector3()),center=bounds.getCenter(new THREE.Vector3());
  const scale=(name==='taxi'?4.4:name==='ambulance'?5.6:7)/Math.max(size.x,size.z);
  const root=new THREE.Group();asset.scene.scale.multiplyScalar(scale);asset.scene.position.set(-center.x*scale,-bounds.min.y*scale,-center.z*scale);root.add(asset.scene);
  root.traverse(o=>{if(o instanceof THREE.Mesh){o.castShadow=true;o.receiveShadow=true;o.userData.sharedService=true;}});this.templates.set(name==='firetruck'?'fire':name,root);
 }}
 apply(target:THREE.Group,type:string){const source=this.templates.get(type);if(!source||target.userData.serviceImported)return;
  for(const child of [...target.children]){target.remove(child);this.release(child,false);}
  target.add(source.clone(true));target.userData.serviceImported=true;delete target.userData.lightbar;
  if(type!=='taxi'){
    const bounds=new THREE.Box3().setFromObject(source),red=new THREE.Mesh(new THREE.BoxGeometry(.35,.15,.25),new THREE.MeshStandardMaterial({color:0x661111,emissive:0xff2020})),blue=red.clone();blue.material=new THREE.MeshStandardMaterial({color:0x14254f,emissive:0x204cff});
    red.position.set(-.25,bounds.max.y+.07,0);blue.position.set(.25,bounds.max.y+.07,0);target.add(red,blue);target.userData.lightbar={red:red.material,blue:blue.material,type};
  }
 }
 private release(root:THREE.Object3D,shared=true){root.traverse(o=>{if(o instanceof THREE.Mesh&&(!o.userData.sharedService||shared)){o.geometry.dispose();for(const m of Array.isArray(o.material)?o.material:[o.material])m.dispose();}});}
 dispose(){this.disposed=true;for(const root of this.templates.values())this.release(root);this.templates.clear();}
}
