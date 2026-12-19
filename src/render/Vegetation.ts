import * as THREE from 'three';

const loader=new THREE.TextureLoader();
let materials: {leaf:THREE.MeshStandardMaterial;fir:THREE.MeshStandardMaterial;bark:THREE.MeshStandardMaterial}|undefined;
const trunkGeometry=new THREE.CylinderGeometry(.12,.2,1,6);
const cardGeometry=new THREE.PlaneGeometry(1,1);
function getMaterials(){
  if(materials)return materials;
  const load=(name:string)=>{const texture=loader.load(`${import.meta.env.BASE_URL}textures/vegetation/${name}`);texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=2;return texture;};
  const foliage=(name:string)=>new THREE.MeshStandardMaterial({map:load(name),alphaTest:.45,side:THREE.DoubleSide,roughness:1});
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
