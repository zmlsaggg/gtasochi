import {citizenHairGeometry} from "./CitizenHair";
import * as THREE from 'three';
/** Bounded authored-model accessories. One set per near slot, never per simulated citizen. */
export function addCitizenAccessories(root:THREE.Group){
 if(root.getObjectByName('citizen-accessories'))return;
 const head=root.getObjectByName('Head')??root.getObjectByName('head');if(!head)return;
 const accessory=new THREE.Group();accessory.name='citizen-accessories';root.add(accessory);root.updateMatrixWorld(true);
 const position=root.worldToLocal(head.getWorldPosition(new THREE.Vector3()));accessory.position.copy(position);accessory.position.y+=.145;
 const hairMaterial=new THREE.MeshStandardMaterial({color:0x423024,roughness:.94});for(let style=0;style<3;style++){const hair=new THREE.Mesh(citizenHairGeometry(style),hairMaterial);hair.name=`citizen-hair-${style}`;hair.visible=false;accessory.add(hair);}
 const cloth=new THREE.MeshStandardMaterial({color:0x566a79,roughness:.94}),dark=new THREE.MeshStandardMaterial({color:0x252a2b,roughness:.65});
 const cap=new THREE.Group();cap.name='citizen-cap';const dome=new THREE.Mesh(new THREE.SphereGeometry(.115,12,6,0,Math.PI*2,0,Math.PI/2),cloth);dome.scale.set(1,.65,1.02);cap.add(dome);const brim=new THREE.Mesh(new THREE.BoxGeometry(.19,.017,.13),cloth);brim.position.set(0,0,.12);cap.add(brim);accessory.add(cap);
 const beanie=new THREE.Mesh(new THREE.SphereGeometry(.13,10,7,0,Math.PI*2,0,Math.PI*.63),cloth);beanie.name='citizen-beanie';beanie.position.y=.015;beanie.scale.set(1,1.1,1);accessory.add(beanie);
 const glasses=new THREE.Group();glasses.name='citizen-glasses';for(const x of [-.052,.052]){const frame=new THREE.Mesh(new THREE.TorusGeometry(.037,.008,5,10),dark);frame.scale.y=.7;frame.position.set(x,-.06,.1);glasses.add(frame);}const bridge=new THREE.Mesh(new THREE.BoxGeometry(.04,.009,.01),dark);bridge.position.set(0,-.06,.1);glasses.add(bridge);accessory.add(glasses);
 root.updateMatrixWorld(true);head.attach(accessory);cap.visible=beanie.visible=glasses.visible=false;
}
export function updateCitizenAccessories(root:THREE.Group,profile:any){
 for(let style=0;style<3;style++){const hair=root.getObjectByName(`citizen-hair-${style}`) as THREE.Mesh|undefined;if(hair){hair.visible=(!profile.headwear||profile.headwear==='none')&&style===profile.hairstyle;(hair.material as THREE.MeshStandardMaterial).color.setHex(profile.hair);}}
 const cap=root.getObjectByName('citizen-cap'),beanie=root.getObjectByName('citizen-beanie'),glasses=root.getObjectByName('citizen-glasses');if(cap)cap.visible=profile.headwear==='cap';if(beanie)beanie.visible=profile.headwear==='beanie';if(glasses)glasses.visible=profile.glasses;
}
