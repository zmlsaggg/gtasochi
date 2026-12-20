import {solveArm} from "./CombatPose";
import {addCitizenAccessories,updateCitizenAccessories} from "./CitizenAccessories";
import {citizenProfile} from "../game/citizen-profile.js";
import {mergeGeometries} from "three/addons/utils/BufferGeometryUtils.js";
import * as THREE from 'three';
import {apartmentPlan,interiorWalkable,doorBlocks} from '../game/apartment-layout.js';
import {CharacterVisual} from '../entities/CharacterVisual';
export type InteriorDoor={id:string;x:number;z:number;width:number;base:number;angle:number;target:number;pivot:THREE.Group;unit?:number;exit?:boolean;stairs?:boolean};
type Box={x:number;z:number;w:number;d:number};
/** One instanced floor template, at most four furnished apartments and one skinned resident. */
export class ApartmentFloor {
 residentReady:Promise<void>=Promise.resolve();
 readonly root=new THREE.Group();readonly doors:InteriorDoor[]=[];readonly colliders:Box[]=[];
 private mats=new Map<number,THREE.MeshStandardMaterial>();private textures:THREE.Texture[]=[];
 private tvs:{canvas:HTMLCanvasElement;texture:THREE.CanvasTexture;unit:number;on:boolean}[]=[];private tvTick=0;
 private furnished=new Set<number>();private actor=new THREE.Group();private visual:CharacterVisual|null=null;
 private actorMode='';private clock=0;private actorUnit=-1;private disposed=false;
 constructor(readonly building:string,readonly floor:number){
  this.root.name=`Подъезд · этаж ${floor}`;
  this.box(28,.16,16,0,-.1,8,0x857e6f,false);this.box(28,.12,16,0,2.95,8,0xd9d6c9,false);
  this.wall(0,0,28,.15);this.wall(0,16,28,.15);this.wall(-14,8,.15,16);this.wall(14,8,.15,16);
  // Entrance lobby, mailboxes and wall lights. No invisible plane across any apartment doorway.
  for(const side of [-1,1]){
   this.wall(side*8,4,12,.14);this.wall(side*8,10,12,.14);
   for(const [z,d]of [[2,4],[4.65,1.3],[8.3,3.4],[10.65,1.3],[14.3,3.4]])this.wall(side*2,z,.14,d);
   for(let row=0;row<2;row++){
    const unit=floor*100+row*2+(side<0?1:2);this.door(String(unit),side*2,5.3+row*6,-Math.PI/2,side,unit);
   }
  }
  this.door('Выход',-.65,.16,0,-1,undefined,true);
  for(let i=0;i<6;i++){this.box(.32,.38,.18,-1.84,.95+(i%2)*.43,1+Math.floor(i/2)*.42,0x5c7379,false);}
  this.label(`ЭТАЖ ${floor} · КВ. ${floor*100+1}–${floor*100+4}`,0,2.25,3.9,0,1.9);
  this.label('E · ВЫХОД',0,2.35,.28,0,1.5);
  // Bounded floor switch at a visible stair landing instead of inaccessible fake stair geometry.
  const stairs=new THREE.Group();this.root.add(stairs);this.doors.push({id:'Следующий этаж',x:0,z:14.8,width:1,base:0,angle:0,target:0,pivot:stairs,stairs:true});
  for(let i=0;i<4;i++)this.box(1.8,.13,.35,0,.065+i*.13,15-i*.35,0x8b8e8a,false);
  this.label('E · НА СЛЕДУЮЩИЙ ЭТАЖ',0,1.95,15.8,0,2.7);this.batchStatic();
 }
 private batchStatic(){
   const batches=new Map<THREE.Material,THREE.Mesh[]>();for(const o of [...this.root.children])if(o instanceof THREE.Mesh&&o.userData.interiorStatic){const material=o.material as THREE.Material;if(!batches.has(material))batches.set(material,[]);batches.get(material)!.push(o);}
   for(const [material,meshes]of batches){if(meshes.length<2)continue;const parts=meshes.map(m=>{m.updateMatrix();return m.geometry.clone().applyMatrix4(m.matrix);});const geometry=mergeGeometries(parts,false);for(const p of parts)p.dispose();if(!geometry)continue;for(const m of meshes){m.geometry.dispose();m.removeFromParent();}const mesh=new THREE.Mesh(geometry,material);mesh.receiveShadow=true;mesh.userData.interiorStatic=true;this.root.add(mesh);}
 }
 private material(color:number){if(!this.mats.has(color))this.mats.set(color,new THREE.MeshStandardMaterial({color,roughness:.9}));return this.mats.get(color)!;}
 private box(w:number,h:number,d:number,x:number,y:number,z:number,color:number,solid=true,parent:THREE.Object3D=this.root){
  const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),this.material(color));mesh.position.set(x,y,z);mesh.receiveShadow=true;mesh.userData.interiorStatic=parent===this.root;parent.add(mesh);if(solid)this.colliders.push({x,z,w,d});return mesh;
 }
 private wall(x:number,z:number,w:number,d:number,color=0xc9c7b8){this.box(w,2.9,d,x,1.45,z,color);}
 private label(text:string,x:number,y:number,z:number,yaw:number,width=1,parent:THREE.Object3D=this.root){
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=96;const c=canvas.getContext('2d')!;c.fillStyle='#eee7d2';c.fillRect(0,0,512,96);c.fillStyle='#263a39';c.textAlign='center';c.textBaseline='middle';c.font='bold 30px sans-serif';c.fillText(text,256,50,490);
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;this.textures.push(texture);const mesh=new THREE.Mesh(new THREE.PlaneGeometry(width,width*96/512),new THREE.MeshBasicMaterial({map:texture,side:THREE.DoubleSide}));mesh.position.set(x,y,z);mesh.rotation.y=yaw;parent.add(mesh);
 }
 private door(id:string,x:number,z:number,base:number,side:number,unit?:number,exit=false){
  const pivot=new THREE.Group();pivot.position.set(x,0,z);pivot.rotation.y=base;this.root.add(pivot);const width=exit?1.3:1.2;
  this.box(width,2.15,.065,width/2,1.075,0,unit?0x6c5140:0x435c58,false,pivot);
  this.box(.12,.035,.09,width-.18,1,.065,0xa6a69c,false,pivot);
  this.label(id,width/2,1.66,.04,0,.55,pivot);
  this.doors.push({id,x,z,width,base,angle:base,target:base,pivot,unit,exit});pivot.userData.openSign=side;
 }
 furnish(unit:number){
  this.showResident(unit);if(this.furnished.has(unit))return;this.furnished.add(unit);
  const side=unit%2===1?-1:1,row=Math.floor((unit%100-1)/2),z0=4+row*6,plan=apartmentPlan(this.building,unit),x=(v:number)=>side*v;
  // Living/kitchen near corridor, separate bedroom/bathroom at the far wall.
  for(const [z,d]of [[z0+1.9,3.8],[z0+5.5,1]])this.wall(x(8),z,.13,d,plan.wall);
  this.door(`${unit} · спальня`,x(8),z0+3.8,-Math.PI/2,side);
  this.wall(x(8.5),z0+2.3,1,.13,plan.wall);this.wall(x(12.1),z0+2.3,3.8,.13,plan.wall);
  this.door(`${unit} · ванная`,x(side<0?10.2:9),z0+2.3,0,1);
  this.box(12,.02,5.8,x(8),.005,z0+3,plan.wood,false);
  // Kitchen units, countertop, sink and cooker (all original geometry).
  this.box(3,.82,.65,x(5),.41,z0+.48,plan.fabric);this.box(3,.06,.7,x(5),.85,z0+.48,0xc5c1b5,false);
  this.box(.65,.025,.46,x(4.3),.89,z0+.48,0x777f80,false);this.box(.64,.035,.53,x(5.6),.9,z0+.48,0x313537,false);
  for(const dx of [-.14,.14])for(const dz of [-.13,.13]){const burner=new THREE.Mesh(new THREE.TorusGeometry(.075,.012,4,12),this.material(0x999c99));burner.userData.interiorStatic=true;burner.rotation.x=Math.PI/2;burner.position.set(x(5.6)+dx,.925,z0+.48+dz);this.root.add(burner);}
  this.box(.75,1.85,.75,x(7.25),.925,z0+.65,0xd4d5cb);
  // Sofa, coffee table, television and a rug. Entry route through z0+1.3 remains open.
  this.box(plan.layout===1?2:2.4,.38,.8,x(4.8),.25,z0+4.7,plan.fabric);this.box(2.4,.65,.2,x(4.8),.55,z0+5.15,plan.fabric);
  for(const v of [3.55,6.05])this.box(.16,.5,.9,x(v),.4,z0+4.7,plan.fabric);
  this.box(1.1,.4,.65,x(4.8),.2,z0+3,plan.wood);
  if(plan.rug)this.box(3.4,.014,2.5,x(4.8),.025,z0+3.5,plan.fabric,false);
  this.box(1.5,.42,.4,x(4.8),.21,z0+1.4,plan.wood);
  this.box(1.2,.72,.065,x(4.8),.98,z0+1.45,0x202629,false);
  const screen=this.box(1.1,.6,.01,x(4.8),.98,z0+1.49,0x497d91,false);screen.userData.interiorStatic=false;screen.material=this.material(0x497d91).clone();(screen.material as THREE.MeshStandardMaterial).emissive.setHex(0x28556c);(screen.material as THREE.MeshStandardMaterial).emissiveIntensity=.8;
  const canvas=document.createElement('canvas');canvas.width=384;canvas.height=192;const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;this.textures.push(texture);(screen.material as THREE.MeshStandardMaterial).map=texture;(screen.material as THREE.MeshStandardMaterial).emissiveMap=texture;this.tvs.push({canvas,texture,unit,on:plan.resident==='tv'});this.tvTick=0;
  if(plan.layout===1){this.box(.8,.35,.8,x(6.8),.2,z0+3.65,plan.fabric);this.box(.8,.6,.15,x(6.8),.55,z0+4.05,plan.fabric);}
  if(plan.layout===2){this.box(2,.65,.35,x(5),1.85,z0+.28,plan.wood,false);for(let i=0;i<5;i++)this.box(.1,.25,.2,x(3.7+i*.12),.58,z0+1.4,plan.fabric,false);}
  const art=this.box(.035,.65,1,x(7.88),1.85,z0+2.2,plan.fabric,false);art.rotation.y=.03;
  // A small original houseplant, not a network model per apartment.
  this.box(.24,.32,.24,x(13.4),.16,z0+5.5,plan.wood);const leaves=new THREE.Mesh(new THREE.SphereGeometry(.26,7,5),this.material(0x536d4a));leaves.scale.y=1.5;leaves.position.set(x(13.4),.6,z0+5.5);leaves.userData.interiorStatic=true;this.root.add(leaves);
  // Bedroom: framed bed, mattress, duvet/pillow, wardrobe and bedside table.
  this.box(2.1,.35,2.8,x(11.6),.175,z0+4.35,plan.wood);this.box(2,.18,2.6,x(11.6),.44,z0+4.35,0xe2ddd1,false);
  this.box(2,.09,1.7,x(11.6),.56,z0+4.7,plan.fabric,false);this.box(.9,.12,.43,x(11.6),.59,z0+3.35,0xeae4d5,false);
  this.box(.48,.6,.5,x(13.2),.3,z0+3.4,plan.wood);this.box(1.5,2.3,.65,x(9.3),1.15,z0+5.55,plan.wood);
  this.box(.8,.45,1,x(12.9),.225,z0+.8,0xd4d8d3);this.box(.7,.8,.5,x(8.65),.4,z0+.55,0xcbd2ce);
  this.label('ДОМ · КВАРТИРА '+unit,x(13.88),1.8,z0+4.7,side<0?Math.PI/2:-Math.PI/2,1.1);this.batchStatic();
 }
 private showResident(unit:number){
  if(this.actorUnit===unit)return;this.actorUnit=unit;this.visual?.dispose();this.actor.removeFromParent();this.actor=new THREE.Group();this.visual=null;
  const plan=apartmentPlan(this.building,unit);this.actorMode=plan.resident;if(plan.resident==='away')return;
  const side=unit%2===1?-1:1,row=Math.floor((unit%100-1)/2),z0=4+row*6;
  if(plan.resident==='sleep'){this.actor.position.set(side*11.6,.72,z0+5.25);this.actor.rotation.set(-Math.PI/2,0,side<0?.08:-.08);}
  else{this.actor.position.set(side*4.8,-.48,z0+4.7);this.actor.rotation.y=Math.PI;}
  this.root.add(this.actor);const actor=this.actor,visual=new CharacterVisual(actor,plan.female?'crowd-female.glb':'crowd-male.glb',{...citizenProfile(unit,plan.female),headwear:'none',glasses:false});this.visual=visual;
  this.residentReady=visual.load().then(()=>{if(this.disposed||this.actor!==actor)visual.dispose();else{addCitizenAccessories(actor);updateCitizenAccessories(actor,{...citizenProfile(unit,plan.female),headwear:'none',glasses:false});}}).catch(()=>{actor.visible=false;});
 }
 toggle(door:InteriorDoor){if(door.unit)this.furnish(door.unit);door.target=Math.abs(door.target-door.base)>.5?door.base:door.base+(door.pivot.userData.openSign??1)*1.35;}
 canWalk(x:number,z:number){return interiorWalkable(x,z,this.colliders,this.doors.filter(d=>!d.stairs));}
 update(dt:number,player?:{x:number;z:number}){
  this.clock+=dt;this.tvTick-=dt;if(this.tvTick<=0){this.tvTick=.35;for(const tv of this.tvs){const c=tv.canvas.getContext('2d')!;c.fillStyle=tv.on?'#719ba8':'#172a2c';c.fillRect(0,0,384,192);if(tv.on){c.fillStyle='#ddc895';c.beginPath();c.arc(280,45,21,0,Math.PI*2);c.fill();c.fillStyle='#376776';c.fillRect(0,85,384,107);c.strokeStyle='#a4ccd1';for(let i=0;i<8;i++){const y=100+i*11;c.beginPath();c.moveTo((this.clock*18+i*51)%384,y);c.lineTo((this.clock*18+i*51)%384+45,y);c.stroke();}}c.fillStyle='#f1e9d1';c.font='18px sans-serif';c.fillText(tv.on?'ГОРОД · ПРЯМОЙ ЭФИР':'ОЖИДАНИЕ',15,174);tv.texture.needsUpdate=true;}}
  for(const d of this.doors){const next=THREE.MathUtils.damp(d.angle,d.target,9,dt);if(!player||!doorBlocks(player.x,player.z,{...d,angle:next}))d.angle=next;d.pivot.rotation.y=d.angle;}
  this.visual?.update(dt,0);
  if(this.actorMode==='tv'){for(const s of ['l','r']){this.actor.getObjectByName('thigh_'+s)?.rotateX(-1.45);this.actor.getObjectByName('calf_'+s)?.rotateX(1.45);}this.actor.getObjectByName('Head')?.rotateY(Math.sin(this.clock*.6)*.06);}
  else if(this.actorMode==='sleep')this.actor.scale.y=1+Math.sin(this.clock*1.2)*.006;
  if(this.visual?.ready){this.actor.updateWorldMatrix(true,true);for(const [side,x]of [['l',-.22],['r',.22]] as const)solveArm(this.actor,side,new THREE.Vector3(x,1.0,.16).applyMatrix4(this.actor.matrixWorld));}
 }
 dispose(){this.disposed=true;this.visual?.dispose();this.actor.removeFromParent();const materials=new Set<THREE.Material>(this.mats.values());this.root.traverse(o=>{if(o instanceof THREE.Mesh){o.geometry.dispose();for(const m of Array.isArray(o.material)?o.material:[o.material])materials.add(m);}});for(const m of materials)m.dispose();for(const t of this.textures)t.dispose();this.root.removeFromParent();}
}
