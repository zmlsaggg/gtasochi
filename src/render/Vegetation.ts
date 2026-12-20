import * as THREE from 'three';

const loader=new THREE.TextureLoader();
const windTime={value:0},windStrength={value:.065};
export function updateVegetationWind(time:number,weather=0){windTime.value=time;windStrength.value=.065+Math.max(0,Math.min(1,weather))*.065;}
let materials: {leaf:THREE.MeshStandardMaterial;fir:THREE.MeshStandardMaterial;bark:THREE.MeshStandardMaterial}|undefined;
const trunkGeometry=new THREE.CylinderGeometry(.12,.2,1,6);
const cardGeometry=new THREE.PlaneGeometry(1,1);
function getMaterials(){
  if(materials)return materials;
  const load=(name:string)=>{const texture=loader.load(`${import.meta.env.BASE_URL}textures/vegetation/${name}`);texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=2;return texture;};
  const foliage=(name:string)=>{const material=new THREE.MeshStandardMaterial({map:load(name),alphaTest:.45,side:THREE.DoubleSide,roughness:1});material.onBeforeCompile=shader=>{shader.uniforms.foliageTime=windTime;shader.uniforms.foliageStrength=windStrength;shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nuniform float foliageTime;uniform float foliageStrength;').replace('#include <begin_vertex>',`#include <begin_vertex>
 vec4 foliagePosition=vec4(position,1.);
 #ifdef USE_INSTANCING
 foliagePosition=instanceMatrix*foliagePosition;
 #endif
 vec3 foliageWorld=(modelMatrix*foliagePosition).xyz;
 float foliageWave=sin(foliageWorld.x*.21+foliageWorld.z*.17+foliageTime*1.45)+.35*sin(foliageWorld.z*.7-foliageTime*2.1);
 transformed.x+=foliageWave*foliageStrength*uv.y*uv.y;
 transformed.z+=foliageWave*foliageStrength*.4*uv.y*uv.y;`);};material.customProgramCacheKey=()=> 'coastal-foliage-wind-v1';return material;};
  return materials={leaf:foliage('broadleaf-bough.webp'),fir:foliage('fir-bough.webp'),bark:new THREE.MeshStandardMaterial({map:load('tree-bark.jpg'),roughness:1})};
}
/** Shared geometry and cutout materials; distance LOD removes most foliage cards. */
export function createVegetation(x:number,z:number,y:number,height:number,conifer:boolean,seed:number){
  const mat=getMaterials(),group=new THREE.Group();group.position.set(x,y,z);
  const trunk=new THREE.Mesh(trunkGeometry,mat.bark);trunk.scale.set(height*.22,height*.64,height*.22);trunk.position.y=height*.32;group.add(trunk);
  const lod=new THREE.LOD();group.add(lod);
  const cards=(count:number)=>{
    const crown=new THREE.Group();
    for(let i=0;i<count;i++){
      const card=new THREE.Mesh(cardGeometry,conifer?mat.fir:mat.leaf);
      card.position.y=height*(conifer?.53:.65);card.scale.set(height*(conifer?.72:.93),height*(conifer?.94:.74),1);
      card.rotation.y=seed+i*Math.PI/count; crown.add(card);
    }return crown;
  };
  lod.addLevel(cards(3),0);lod.addLevel(cards(1),85);lod.addLevel(new THREE.Group(),220);
  group.userData.sharedVegetation=true;
  return group;
}

/** Two draw calls for all locally scattered shrubs (shared photographic bough atlas). */
export function createVegetationScatter(capacity:number){
 const mat=getMaterials(),root=new THREE.Group();
 const positions:number[]=[],uv:number[]=[];
 for(let i=0;i<3;i++){const a=i*Math.PI/3,c=Math.cos(a)*.46,s=Math.sin(a)*.46;for(const [x,y,u,v]of [[-1,.27,0,0],[1,.27,1,0],[1,1.02,1,1],[-1,.27,0,0],[1,1.02,1,1],[-1,1.02,0,1]]){positions.push(x*c,y,x*s);uv.push(u,v);}}
 const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geometry.computeVertexNormals();
 const crown=new THREE.InstancedMesh(geometry,mat.leaf,capacity),trunks=new THREE.InstancedMesh(trunkGeometry,mat.bark,capacity);crown.frustumCulled=trunks.frustumCulled=false;crown.count=trunks.count=0;root.add(crown,trunks);
 const matrix=new THREE.Matrix4(),q=new THREE.Quaternion(),scale=new THREE.Vector3();
 return {root,set(i:number,x:number,y:number,z:number,h:number,angle:number){q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP,angle);scale.setScalar(h);matrix.compose(new THREE.Vector3(x,y,z),q,scale);crown.setMatrixAt(i,matrix);scale.set(h*.22,h*.64,h*.22);matrix.compose(new THREE.Vector3(x,y+h*.32,z),q,scale);trunks.setMatrixAt(i,matrix);},finish(count:number){root.userData.count=count;crown.count=trunks.count=count;crown.instanceMatrix.needsUpdate=trunks.instanceMatrix.needsUpdate=true;},dispose(){geometry.dispose();crown.dispose();trunks.dispose();}};
}
