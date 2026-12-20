import {citizenHairGeometry} from "./CitizenHair";
import {citizenProfile} from "../game/citizen-profile.js";
import {citizenClothGLSL} from "./citizen-style.js";
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
const FRAMES=12,WIDTH=1024,CAPACITY=320;
type Batch={mesh:THREE.InstancedMesh;female:boolean;positions:THREE.DataTexture;normals:THREE.DataTexture;motion:THREE.InstancedBufferAttribute;shirt:THREE.InstancedBufferAttribute;pants:THREE.InstancedBufferAttribute;hair:THREE.InstancedBufferAttribute;style:THREE.InstancedBufferAttribute};
/** Authored crowd silhouettes and baked walk animation, batched instead of hundreds of skeletons. */
export class DistantCrowd {
 readonly root=new THREE.Group();
 private batches:Batch[]=[];
 private hairMeshes:THREE.InstancedMesh[]=[];
 private sourceTextures=new Set<THREE.Texture>();
 private ready=false;
 private disposed=false;
 private clock=0;
 async load(){
  const loader=new GLTFLoader(),base=import.meta.env.BASE_URL+'models/player/';
  const clips=await loader.loadAsync(base+'locomotion.glb');
  for(const female of [false,true]){
   const asset=await loader.loadAsync(base+`crowd-${female?'female':'male'}.glb`);
   asset.scene.traverse(o=>{if(o instanceof THREE.Mesh)for(const m of Array.isArray(o.material)?o.material:[o.material])for(const value of Object.values(m))if(value instanceof THREE.Texture)this.sourceTextures.add(value);});
   if(this.disposed){this.releaseSource(asset.scene);this.dispose();return;}
   const mixer=new THREE.AnimationMixer(asset.scene),walk=clips.animations.find(c=>c.name==='Walk_Loop'),idle=clips.animations.find(c=>c.name==='Idle_Loop');
   if(!walk||!idle)throw new Error('Crowd locomotion clips unavailable');
   const meshes:THREE.SkinnedMesh[]=[];asset.scene.traverse(o=>{if(o instanceof THREE.SkinnedMesh)meshes.push(o);});
   for(const source of meshes){
    const geometry=source.geometry.clone(),count=geometry.attributes.position.count,height=Math.ceil(count*(FRAMES+1)/WIDTH);
    const pData=new Float32Array(WIDTH*height*4),nData=new Float32Array(pData.length),v=new THREE.Vector3();
    const posed=source.geometry.clone(),xyz=new Float32Array(count*3);posed.setAttribute('position',new THREE.BufferAttribute(xyz,3));
    for(let frame=0;frame<=FRAMES;frame++){
     mixer.stopAllAction();const clip=frame===0?idle:walk;const action=mixer.clipAction(clip).play();action.time=frame===0?0:(frame-1)/FRAMES*clip.duration;mixer.update(0);asset.scene.updateMatrixWorld(true);source.skeleton.update();
     for(let i=0;i<count;i++){v.fromBufferAttribute(source.geometry.attributes.position,i);source.applyBoneTransform(i,v);v.applyMatrix4(source.matrixWorld);v.toArray(xyz,i*3);}
     posed.attributes.position.needsUpdate=true;posed.computeVertexNormals();
     for(let i=0;i<count;i++){const at=(frame*count+i)*4;for(let k=0;k<3;k++){pData[at+k]=xyz[i*3+k];nData[at+k]=posed.attributes.normal.array[i*3+k];}pData[at+3]=1;}
     await new Promise<void>(resolve=>setTimeout(resolve,0));
    }
    posed.dispose();
    for(const name of ['skinIndex','skinWeight'])geometry.deleteAttribute(name);
    geometry.setAttribute('crowdGarment',new THREE.Float32BufferAttribute(Float32Array.from({length:count*3},(_,i)=>pData[Math.floor(i/3)*4+i%3]),3));
    geometry.setAttribute('crowdVertex',new THREE.Float32BufferAttribute(Float32Array.from({length:count},(_,i)=>i),1));
    const motion=new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY*2),2),shirt=new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY*3),3),pants=new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY*3),3);
    const hair=new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY*3),3),style=new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY),1);geometry.setAttribute('crowdHair',hair);geometry.setAttribute('crowdStyle',style);
    geometry.setAttribute('crowdMotion',motion);geometry.setAttribute('crowdShirt',shirt);geometry.setAttribute('crowdPants',pants);
    const positions=new THREE.DataTexture(pData,WIDTH,height,THREE.RGBAFormat,THREE.FloatType),normals=new THREE.DataTexture(nData,WIDTH,height,THREE.RGBAFormat,THREE.FloatType);positions.needsUpdate=normals.needsUpdate=true;
    const materials=(Array.isArray(source.material)?source.material:[source.material]).map(m=>{
     const material=m.clone() as THREE.MeshStandardMaterial;
     material.normalMap=null;material.roughnessMap=null;material.metalnessMap=null;material.roughness=.86;material.metalness=0;material.side=THREE.FrontSide;
     material.onBeforeCompile=shader=>{
      shader.uniforms.crowdPositions={value:positions};shader.uniforms.crowdNormals={value:normals};
      shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
       attribute vec3 crowdGarment; attribute float crowdVertex; attribute vec2 crowdMotion; attribute vec3 crowdShirt,crowdPants,crowdHair;attribute float crowdStyle;
       uniform sampler2D crowdPositions,crowdNormals; varying vec3 garment,shirtColor,pantsColor,hairColor;varying float outfitPattern;
       vec3 poseSample(sampler2D tex,float frame){float id=crowdVertex+frame*${count}.;return texture2D(tex,(vec2(mod(id,${WIDTH}.),floor(id/${WIDTH}.))+.5)/vec2(${WIDTH}.,${height}.)).xyz;}
       vec3 animatedPose(sampler2D tex){float f=floor(crowdMotion.x);vec3 moving=mix(poseSample(tex,1.+mod(f,${FRAMES}.)),poseSample(tex,1.+mod(f+1.,${FRAMES}.)),fract(crowdMotion.x));return mix(poseSample(tex,0.),moving,crowdMotion.y);}
      `).replace('#include <beginnormal_vertex>','vec3 objectNormal=normalize(animatedPose(crowdNormals));').replace('#include <begin_vertex>','vec3 transformed=animatedPose(crowdPositions);garment=crowdGarment;shirtColor=crowdShirt;pantsColor=crowdPants;hairColor=crowdHair;outfitPattern=crowdStyle;');
      shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 garment,shirtColor,pantsColor,hairColor;varying float outfitPattern;').replace('#include <map_fragment>',`#include <map_fragment>
       float hands=1.-smoothstep(.64,.76,abs(garment.x));
       float legs=(1.-smoothstep(.98,1.01,garment.y))*hands;
       float shirt=smoothstep(.99,1.02,garment.y)*(1.-smoothstep(1.48,1.54,garment.y))*hands;
       ${m.name.includes('Hair')?'diffuseColor.rgb=hairColor;':citizenClothGLSL}
      `);
     };material.customProgramCacheKey=()=>`crowd-vat-${count}-${height}-v2`;return material;
    });
    const mesh=new THREE.InstancedMesh(geometry,Array.isArray(source.material)?materials:materials[0],CAPACITY);mesh.frustumCulled=false;mesh.count=0;mesh.userData.shotActor=true;this.root.add(mesh);this.batches.push({mesh,female,positions,normals,motion,shirt,pants,hair,style});
   }
   mixer.stopAllAction();mixer.uncacheRoot(asset.scene);
   if(this.disposed){this.releaseSource(asset.scene);this.dispose();return;}
   // Geometry is copied; texture images are shared by cloned materials and released at dispose.
   asset.scene.traverse(o=>{if(o instanceof THREE.Mesh){o.geometry.dispose();for(const m of Array.isArray(o.material)?o.material:[o.material])m.dispose();}});
  }
  if(!this.disposed){for(let style=0;style<3;style++){const mesh=new THREE.InstancedMesh(citizenHairGeometry(style),new THREE.MeshStandardMaterial({roughness:.94}),CAPACITY);mesh.count=0;mesh.frustumCulled=false;mesh.userData.shotActor=true;this.hairMeshes.push(mesh);this.root.add(mesh);}this.ready=true;}else this.dispose();
 }
 update(position:{x:number;z:number},peds:any[],near:Set<number>|undefined,dt:number,mobile=false){
  const hidden=new Set(near??[]);if(!this.ready)return hidden;
  this.clock+=Math.max(0,Math.min(dt,.1));const matrix=new THREE.Matrix4(),q=new THREE.Quaternion(),scale=new THREE.Vector3(),color=new THREE.Color();
  for(const batch of this.batches){let count=0;
   for(let i=0;i<peds.length;i++){
    const p=peds[i];if(p.down>0||near?.has(i)||!!p.build.female!==batch.female)continue;
    hidden.add(i);if(Math.hypot(p.x-position.x,-p.y-position.z)>(mobile?95:160)||count>=CAPACITY)continue;
    q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP,p.heading+Math.PI/2);scale.set(p.build.scale*(p.build.weight??1),p.build.scale,p.build.scale*(p.build.bodyDepth??1));matrix.compose(new THREE.Vector3(p.x,p.elevation??0,-p.y),q,scale);batch.mesh.setMatrixAt(count,matrix);
    const moving=p.idle>0||p.waiting?0:1;batch.motion.setXY(count,(this.clock*Math.max(.5,p.pace*p.gait/2.7)+i*.17)*FRAMES%FRAMES,moving);
    const outfit=citizenProfile(i,!!p.build.female);batch.style.setX(count,outfit.pattern);color.setHex(outfit.hair);batch.hair.setXYZ(count,color.r,color.g,color.b);color.setHex(outfit.shirt);batch.shirt.setXYZ(count,color.r,color.g,color.b);color.setHex(outfit.pants);batch.pants.setXYZ(count,color.r,color.g,color.b);count++;
   }
   batch.mesh.count=count;batch.mesh.instanceMatrix.needsUpdate=batch.motion.needsUpdate=batch.shirt.needsUpdate=batch.pants.needsUpdate=batch.hair.needsUpdate=batch.style.needsUpdate=true;
  }
  const counts=[0,0,0];
  for(let i=0;i<peds.length;i++){const p=peds[i];if(p.down>0||near?.has(i)||Math.hypot(p.x-position.x,-p.y-position.z)>(mobile?95:160))continue;const profile=citizenProfile(i,!!p.build.female),style=profile.hairstyle;if(style<0||counts[style]>=CAPACITY)continue;const mesh=this.hairMeshes[style],at=counts[style]++;
   q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP,p.heading+Math.PI/2);scale.set(p.build.scale*(p.build.weight??1),p.build.scale,p.build.scale*(p.build.bodyDepth??1));matrix.compose(new THREE.Vector3(p.x,(p.elevation??0)+(p.build.female?1.67:1.73)*p.build.scale,-p.y),q,scale);mesh.setMatrixAt(at,matrix);mesh.setColorAt(at,color.setHex(profile.hair));
  }
  for(let i=0;i<this.hairMeshes.length;i++){const m=this.hairMeshes[i];m.count=counts[i];m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true;}
  return hidden;
 }
 private releaseSource(root:THREE.Object3D){root.traverse(o=>{if(o instanceof THREE.Mesh){o.geometry.dispose();for(const m of Array.isArray(o.material)?o.material:[o.material])m.dispose();}});}
 dispose(){this.disposed=true;this.ready=false;const textures=new Set<THREE.Texture>();for(const b of this.batches){b.positions.dispose();b.normals.dispose();b.mesh.geometry.dispose();for(const m of Array.isArray(b.mesh.material)?b.mesh.material:[b.mesh.material]){for(const v of Object.values(m))if(v instanceof THREE.Texture)textures.add(v);m.dispose();}}for(const t of this.sourceTextures)textures.add(t);for(const t of textures)t.dispose();this.sourceTextures.clear();for(const m of this.hairMeshes){m.geometry.dispose();(m.material as THREE.Material).dispose();}this.hairMeshes=[];this.batches=[];this.root.clear();this.root.removeFromParent();}
}
