import {citizenProfile} from "../game/citizen-profile.js";
import {citizenClothGLSL} from "./citizen-style.js";
import {addCitizenAccessories,updateCitizenAccessories} from "./CitizenAccessories";
import {applyFallenLimbs} from "./CharacterFall";
import * as THREE from 'three';
import {groundNormalAt} from '../lux/world/ground.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {clone} from 'three/addons/utils/SkeletonUtils.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {nearVehicleModelIndex,supportsNearVehicleModel} from './near-vehicle-model.js';

type Ped={x:number;y:number;heading:number;elevation?:number;down:number;rag?:any;idle:number;waiting:boolean;conversing?:boolean;talkTime?:number;pace:number;gait:number;build:{scale:number;female?:boolean;weight?:number;bodyDepth?:number;age?:number}};
type TrafficCar={x:number;y:number;ox:number;oy:number;face:number;spin:number;elevation:number;police?:boolean;box?:{halfL:number;halfW:number}};
type CrowdSlot={root:THREE.Group;mixer:THREE.AnimationMixer;actions:THREE.AnimationAction[];active:number;ped:number};
type CarBatch={mesh:THREE.InstancedMesh;template:THREE.Matrix4};
/** Bounded near LOD. Procedural instances remain the always-available mid/far fallback. */
export class NearActors {
  readonly root=new THREE.Group();
  private carBatches:CarBatch[][]=[];
  private crowd:CrowdSlot[]=[];
  private resources:THREE.Object3D[]=[];
  private disposed=false;
  private ready=false;
  private currentPeds=new Set<number>();
  private sirens:THREE.InstancedMesh[]=[];
  private clock=0;
  constructor(private mobile:boolean){this.root.name='Budgeted near actor LOD';}
  async load(){
    const loader=new GLTFLoader(),base=import.meta.env.BASE_URL;
    try{
      // Sequential model decode limits temporary CPU/image-memory spikes.
      for(const name of ['traffic-sedan','traffic-estate']){
        const asset=await loader.loadAsync(`${base}models/vehicles/${name}.glb`);
        if(this.disposed){this.release(asset.scene);return;}
        this.resources.push(asset.scene);asset.scene.updateMatrixWorld(true);
        const bounds=new THREE.Box3().setFromObject(asset.scene),size=bounds.getSize(new THREE.Vector3()),center=bounds.getCenter(new THREE.Vector3());
        const scale=(name==='traffic-estate'?4.5:4.4)/size.z;
        const normalization=new THREE.Matrix4().makeScale(scale,scale,scale).multiply(new THREE.Matrix4().makeTranslation(-center.x,-bounds.min.y,-center.z));
        const groups=new Map<THREE.Material,THREE.BufferGeometry[]>();
        asset.scene.traverse(o=>{
          if(!(o instanceof THREE.Mesh)||o instanceof THREE.SkinnedMesh)return;
          const material=Array.isArray(o.material)?o.material[0]:o.material;
          const g=o.geometry.clone().applyMatrix4(normalization.clone().multiply(o.matrixWorld)).toNonIndexed();
          // Consistent attributes allow material batching across separate source parts.
          for(const key of Object.keys(g.attributes))if(!['position','normal','uv'].includes(key))g.deleteAttribute(key);
          if(!g.attributes.normal)g.computeVertexNormals();
          if(!g.attributes.uv)g.setAttribute('uv',new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count*2),2));
          if(!groups.has(material))groups.set(material,[]);groups.get(material)!.push(g);
        });
        const batches:CarBatch[]=[];
        for(const [material,geometries] of groups){
          const geometry=mergeGeometries(geometries);for(const g of geometries)g.dispose();if(!geometry)continue;
          const mesh=new THREE.InstancedMesh(geometry,material,this.mobile?4:10);mesh.count=0;mesh.frustumCulled=false;mesh.castShadow=!this.mobile;mesh.receiveShadow=true;
          this.root.add(mesh);batches.push({mesh,template:new THREE.Matrix4()});
        }
        if(name==='traffic-estate'){
          // Retain legible tyre silhouettes where the source's thin tyre surfaces simplify away.
          const tyre=new THREE.TorusGeometry(.29,.095,7,14);tyre.rotateY(Math.PI/2);
          const parts:THREE.BufferGeometry[]=[];
          for(const x of [-.76,.76])for(const z of [-1.3,1.3])parts.push(tyre.clone().translate(x,.32,z));
          const geometry=mergeGeometries(parts)!;for(const g of parts)g.dispose();tyre.dispose();
          const mesh=new THREE.InstancedMesh(geometry,new THREE.MeshStandardMaterial({color:0x17191a,roughness:.95}),this.mobile?4:10);mesh.count=0;mesh.frustumCulled=false;this.root.add(mesh);batches.push({mesh,template:new THREE.Matrix4()});
        }
        this.carBatches.push(batches);
      }
      for(const color of [0x2255ff,0xff2222]){
        const mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(.3,.13,.22),new THREE.MeshStandardMaterial({color,emissive:color,emissiveIntensity:3}),this.mobile?4:10);
        mesh.count=0;mesh.frustumCulled=false;this.root.add(mesh);this.sirens.push(mesh);
      }
      const animation=await loader.loadAsync(`${base}models/player/locomotion.glb`);
      for(const name of ['male','female']){
        const asset=await loader.loadAsync(`${base}models/player/crowd-${name}.glb`);
        if(this.disposed){this.release(asset.scene);return;}
        this.resources.push(asset.scene);
        for(let variant=0;variant<(this.mobile?2:4);variant++){
          const root=clone(asset.scene) as THREE.Group;
          root.updateMatrixWorld(true);
          root.traverse(o=>{
            if(!(o instanceof THREE.Mesh))return;
            if(o instanceof THREE.SkinnedMesh&&!o.geometry.hasAttribute('garmentCoordinates')){
              o.skeleton.update();const attribute=o.geometry.attributes.position,points=new Float32Array(attribute.count*3),v=new THREE.Vector3();
              for(let i=0;i<attribute.count;i++){v.fromBufferAttribute(attribute,i);o.applyBoneTransform(i,v);v.applyMatrix4(o.matrixWorld);v.toArray(points,i*3);}
              o.geometry.setAttribute('garmentCoordinates',new THREE.Float32BufferAttribute(points,3));
            }
            o.frustumCulled=false;o.castShadow=!this.mobile;
            const materials=(Array.isArray(o.material)?o.material:[o.material]).map(source=>{
              const m=source.clone();
              if(m instanceof THREE.MeshStandardMaterial&&m.name.includes('Superhero')){
                m.normalMap=null;m.normalScale.set(0,0);m.roughnessMap=null;m.metalnessMap=null;m.roughness=.86;m.metalness=0;
                const outfit=[{shirt:0x7394a6,pants:0x424a55},{shirt:0xa36c5b,pants:0x4a3e39},{shirt:0x71866a,pants:0x3d4941},{shirt:0xb39a6f,pants:0x55545a}][variant];
                const shirtColor=new THREE.Color(outfit.shirt),pantsColor=new THREE.Color(outfit.pants);
                const outfitPattern={value:0};m.userData.garmentColors={shirtColor,pantsColor,outfitPattern};
                m.onBeforeCompile=shader=>{
                  shader.uniforms.outfitPattern=outfitPattern;shader.uniforms.shirtColor={value:shirtColor};shader.uniforms.pantsColor={value:pantsColor};
                  shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute vec3 garmentCoordinates; varying vec3 garment;').replace('#include <begin_vertex>','#include <begin_vertex>\ngarment=garmentCoordinates;');
                  shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 garment; uniform vec3 shirtColor; uniform vec3 pantsColor;uniform float outfitPattern;').replace('#include <map_fragment>',`#include <map_fragment>
                    float legs=(1.-smoothstep(.98,1.01,garment.y))*(1.-smoothstep(.64,.76,abs(garment.x)));
                    float shirt=smoothstep(.99,1.02,garment.y)*(1.-smoothstep(1.48,1.54,garment.y))*(1.-smoothstep(.64,.76,abs(garment.x)));
                    ${citizenClothGLSL}`);
                };m.customProgramCacheKey=()=> 'near-crowd-garments-v2';
              }return m;
            });o.material=Array.isArray(o.material)?materials:materials[0];
          });
          addCitizenAccessories(root);
          root.userData.shotActor=true;root.userData.crowdStyle=name;root.userData.variant=variant;root.visible=false;this.root.add(root);
          const mixer=new THREE.AnimationMixer(root),actions=animation.animations.map(clip=>mixer.clipAction(clip));
          this.crowd.push({root,mixer,actions,active:-1,ped:-1});
        }
      }
      this.crowd.sort((a,b)=>(a.root.userData.variant*2+(a.root.userData.crowdStyle==='female'?1:0))-(b.root.userData.variant*2+(b.root.userData.crowdStyle==='female'?1:0)));
      if(!this.disposed)this.ready=true;
    }catch(error){console.warn('Near actor assets unavailable; keeping procedural actors',error);this.dispose();}
  }
  update(position:{x:number;z:number},cars:TrafficCar[],peds:Ped[],dt:number,quality:"low"|"medium"|"high"="high"){
    const vehicles=new Set<number>(),people=new Set<number>();if(!this.ready)return {vehicles,people};
    if(quality==='low'){
      for(const batch of this.carBatches)for(const b of batch)b.mesh.count=0;
      for(const mesh of this.sirens)mesh.count=0;
      for(const slot of this.crowd){slot.root.visible=false;slot.ped=-1;}
      this.currentPeds.clear();return {vehicles,people};
    }
    const distance=(o:{x:number;y:number})=>Math.hypot(o.x-position.x,-o.y-position.z);
    const maxCars=this.mobile?4:quality==='medium'?6:10;
    const selected=cars.map((car,i)=>({car,i,d:distance(car)})).filter(o=>o.d<48&&supportsNearVehicleModel(o.car)).sort((a,b)=>a.d-b.d).slice(0,maxCars);
    let policeCount=0;this.clock+=Math.max(0,dt);
    const counts=[0,0],matrix=new THREE.Matrix4(),q=new THREE.Quaternion(),scale=new THREE.Vector3(1,1,1);
    for(const {car,i} of selected){const type=nearVehicleModelIndex(car),index=counts[type]++;q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP,car.face+car.spin+Math.PI/2);const n=groundNormalAt(car.x+car.ox,car.y+car.oy,car.elevation);q.premultiply(new THREE.Quaternion().setFromUnitVectors(THREE.Object3D.DEFAULT_UP,new THREE.Vector3(n.x,n.y,n.z).normalize()));matrix.compose(new THREE.Vector3(car.x+car.ox,car.elevation,-car.y-car.oy),q,scale);for(const batch of this.carBatches[type])batch.mesh.setMatrixAt(index,matrix);vehicles.add(i);
      if(car.police){for(let k=0;k<2;k++){const siren=matrix.clone().multiply(new THREE.Matrix4().makeTranslation(k===0?-.2:.2,1.65,0));this.sirens[k].setMatrixAt(policeCount,siren);}policeCount++;}
    }
    for(let k=0;k<this.sirens.length;k++){const mesh=this.sirens[k];mesh.count=policeCount;mesh.instanceMatrix.needsUpdate=true;(mesh.material as THREE.MeshStandardMaterial).emissiveIntensity=Math.sin(this.clock*14+k*Math.PI)>0?4:.2;}
    for(let type=0;type<2;type++)for(const b of this.carBatches[type]){b.mesh.count=counts[type];b.mesh.instanceMatrix.needsUpdate=true;}
    const nearby=peds.map((ped,i)=>({ped,i,d:distance(ped)})).filter(o=>(o.ped.down<=0||o.ped.rag)&&o.d<(this.currentPeds.has(o.i)?42:36)).sort((a,b)=>a.d-b.d).slice(0,quality==='medium'?Math.min(6,this.crowd.length):this.crowd.length);
    const wanted=new Set(nearby.map(o=>o.i));
    for(const slot of this.crowd)if(!wanted.has(slot.ped)){slot.root.visible=false;slot.ped=-1;}
    for(const {ped,i} of nearby){
      const gender=ped.build.female?'female':'male';
      const slot=this.crowd.find(s=>s.ped===i)??this.crowd.find(s=>s.ped<0&&s.root.userData.crowdStyle===gender);
      if(!slot)continue;
      if(slot.ped!==i){
        const outfit=citizenProfile(i,!!ped.build.female);updateCitizenAccessories(slot.root,outfit);
        slot.root.traverse(o=>{if(o instanceof THREE.Mesh)for(const m of Array.isArray(o.material)?o.material:[o.material]){
          if(m.name.includes('Hair')&&m instanceof THREE.MeshStandardMaterial)m.color.setHex(outfit.hair);
          const colors=m.userData.garmentColors;if(colors){colors.shirtColor.setHex(outfit.shirt);colors.pantsColor.setHex(outfit.pants);colors.outfitPattern.value=outfit.pattern;}
        }});
      }
      slot.ped=i;slot.root.visible=true;
      slot.root.position.set(ped.x,ped.elevation??0,-ped.y);slot.root.rotation.set(0,ped.heading+Math.PI/2,0);slot.root.scale.set(ped.build.scale*(ped.build.weight??1),ped.build.scale,ped.build.scale*(ped.build.bodyDepth??1));
      const speed=ped.idle>0||ped.waiting||ped.conversing?0:ped.pace*ped.gait;
      const name=speed<.12?'Idle_Loop':speed>3.5?'Sprint_Loop':'Walk_Loop';const action=slot.actions.findIndex(a=>a.getClip().name===name);
      if(action>=0&&slot.active!==action){slot.actions[action].reset().play();if(slot.active>=0){slot.actions[action].fadeIn(.2);slot.actions[slot.active].fadeOut(.2);}slot.active=action;}
      slot.mixer.update(Math.min(Math.max(dt,0),.05));
      if(ped.conversing){const head=slot.root.getObjectByName('Head');if(head)head.rotateX(Math.sin(this.clock*3.2)*.045);if((ped.talkTime??0)>0){slot.root.getObjectByName('upperarm_r')?.rotateZ(-.15+Math.sin(this.clock*2.5)*.1);slot.root.getObjectByName('lowerarm_r')?.rotateX(-.45);}}
      if((ped.build.age??35)>58)slot.root.getObjectByName('spine_01')?.rotateX(.06);
      if(ped.rag){const r=ped.rag;slot.root.quaternion.set(r.qx,r.qy,r.qz,r.qw);slot.root.position.set(ped.x,(ped.elevation??0)+r.y,-ped.y).add(new THREE.Vector3(0,-.908*ped.build.scale,0).applyQuaternion(slot.root.quaternion));applyFallenLimbs(slot.root,r);}
      people.add(i);
    }
    this.currentPeds=people;return {vehicles,people};
  }
  private release(root:THREE.Object3D){const materials=new Set<THREE.Material>(),textures=new Set<THREE.Texture>(),geometries=new Set<THREE.BufferGeometry>();root.traverse(o=>{if(o instanceof THREE.Mesh){geometries.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])materials.add(m);}});for(const g of geometries)g.dispose();for(const m of materials){for(const v of Object.values(m))if(v instanceof THREE.Texture)textures.add(v);m.dispose();}for(const t of textures)t.dispose();}
  dispose(){this.disposed=true;this.ready=false;for(const slot of this.crowd){slot.mixer.stopAllAction();slot.mixer.uncacheRoot(slot.root);}this.release(this.root);for(const root of this.resources)this.release(root);this.root.clear();this.root.removeFromParent();}
}
