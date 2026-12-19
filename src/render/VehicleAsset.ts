import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Single player-only imported car. Traffic keeps inexpensive instanced geometry. */
export async function installVehicleAsset(car:THREE.Group,isDisposed:()=>boolean) {
  const gltf=await new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}models/vehicles/skoda-octavia.glb`);
  buildVehicleAsset(car,gltf.scene,isDisposed);
}

export function buildVehicleAsset(car:THREE.Group,root:THREE.Group,isDisposed:()=>boolean=()=>false) {
  root.updateMatrixWorld(true);
  const bounds=new THREE.Box3().setFromObject(root),size=bounds.getSize(new THREE.Vector3()),center=bounds.getCenter(new THREE.Vector3());
  let triangles=0;root.traverse(o=>{if(o instanceof THREE.Mesh)triangles+=(o.geometry.index?.count ?? o.geometry.attributes.position.count)/3;});
  if(isDisposed()||triangles>60000){root.traverse(o=>{if(o instanceof THREE.Mesh){o.geometry.dispose();for(const m of Array.isArray(o.material)?o.material:[o.material]){for(const value of Object.values(m))if(value instanceof THREE.Texture)value.dispose();m.dispose();}}});return;}
  const scale=4.4/size.z;
  const transform=new THREE.Matrix4().makeScale(scale,scale,scale).multiply(new THREE.Matrix4().makeTranslation(-center.x,-bounds.min.y,-center.z));
  const wheelNames:Record<string,string>={FL:'wheelFL',FR:'wheelFR',RL:'wheelRL',RR:'wheelRR'};
  const pivots=new Map<string,THREE.Object3D>();
  const offset=new Map<string,THREE.Vector3>();
  for(const [source,target] of Object.entries(wheelNames)){
    const node=root.getObjectByName(source),pivot=car.getObjectByName(target);
    if(!node||!pivot)throw new Error(`Vehicle wheel missing: ${source}`);
    pivots.set(source,pivot);offset.set(source,new THREE.Box3().setFromObject(node).getCenter(new THREE.Vector3()).applyMatrix4(transform));
  }
  const batches=new Map<string,{material:THREE.Material;geometry:THREE.BufferGeometry[];wheel:string|null}>();
  root.traverse(object=>{
    if(!(object instanceof THREE.Mesh))return;
    let wheel:string|null=null;for(let p:THREE.Object3D|null=object;p;p=p.parent)if(wheelNames[p.name]){wheel=p.name;break;}
    const material=Array.isArray(object.material)?object.material[0]:object.material;
    if(material instanceof THREE.MeshStandardMaterial){
      if(material.name==='primary'){material.metalness=.35;material.roughness=.28;}
      if(material.name.includes('glass')){material.transparent=true;material.opacity=.65;material.depthWrite=false;material.roughness=.1;}
      if(material.map)material.map.anisotropy=2;
    }
    const geometry=object.geometry.clone();geometry.applyMatrix4(transform.clone().multiply(object.matrixWorld));
    if(wheel){const p=offset.get(wheel)!;geometry.translate(-p.x,-p.y,-p.z);}
    const key=`${wheel}:${material.uuid}:${!!geometry.index}:${Object.keys(geometry.attributes).sort()}`;
    if(!batches.has(key))batches.set(key,{material,geometry:[],wheel});batches.get(key)!.geometry.push(geometry);
  });
  // Hide old meshes but keep light targets and the wheel pivots used by simulation/animation.
  car.traverse(o=>{if(o instanceof THREE.Mesh)o.visible=false;});
  for(const [name,pivot] of pivots)pivot.position.copy(offset.get(name)!);
  const body=new THREE.Group();body.name='ImportedVehicle';car.add(body);
  for(const batch of batches.values()){
    const geometry=mergeGeometries(batch.geometry,false);for(const g of batch.geometry)g.dispose();if(!geometry)continue;
    const mesh=new THREE.Mesh(geometry,batch.material);mesh.castShadow=true;mesh.receiveShadow=true;
    (batch.wheel?pivots.get(batch.wheel)!:body).add(mesh);
  }
  root.traverse(o=>{if(o instanceof THREE.Mesh)o.geometry.dispose();});
  car.userData.importedVehicle=true;
  car.userData.disposeImportedVehicle=()=>{
    const materials=new Set<THREE.Material>(),textures=new Set<THREE.Texture>();
    for(const batch of batches.values())materials.add(batch.material);
    car.traverse(o=>{if(o instanceof THREE.Mesh && materials.has(Array.isArray(o.material)?o.material[0]:o.material))o.geometry.dispose();});
    for(const m of materials){for(const value of Object.values(m))if(value instanceof THREE.Texture)textures.add(value);m.dispose();}
    for(const texture of textures)texture.dispose();
    delete car.userData.disposeImportedVehicle;
  };
}
