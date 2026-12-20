import {ShopFloor} from '../render/ShopFloor';
import {shopCategory} from './shop-inventory.js';
import * as THREE from 'three';
import {Player} from '../entities/Player';
import {ApartmentFloor,type InteriorDoor} from '../render/ApartmentFloor';
import {buildingEntrance} from './apartment-layout.js';
import {groundAt} from '../lux/world/ground.js';
import {getActionKeyLabel} from '../ui/KeyboardBindings';
import './interiors.css';
type Entrance={x:number;z:number;nx:number;nz:number;yaw:number;outside:{x:number;y:number};building:any};
/** Portal-instanced interiors: one floor, one resident, no city-sized apartment preload. */
export class BuildingInteriors {
 private shop:ShopFloor|null=null;
 readonly scene=new THREE.Scene();private room:ApartmentFloor|null=null;private entrance:Entrance|null=null;private nearest:Entrance|null=null;
 private marker=new THREE.Group();private markerPivot=new THREE.Group();private hint=document.createElement('button');private scan=0;private floor=1;
 private outside:any=null;private actorParent:THREE.Object3D|null=null;private pending=0;private open=0;private disposed=false;
 constructor(private exterior:THREE.Scene,private player:Player,private buildings:()=>any[],private market?:{buy:(shop:string,category:string,id:string)=>string;read:()=>any}){
  this.scene.background=new THREE.Color(0x232b2b);this.scene.add(new THREE.HemisphereLight(0xfff2d9,0x56625e,2));const light=new THREE.DirectionalLight(0xffe5bb,2);light.position.set(0,3,6);this.scene.add(light);
  const frameMat=new THREE.MeshStandardMaterial({color:0x55615a,roughness:.9}),doorMat=new THREE.MeshStandardMaterial({color:0x544838,roughness:.85});
  for(const x of [-.7,.7]){const m=new THREE.Mesh(new THREE.BoxGeometry(.12,2.35,.18),frameMat);m.position.set(x,1.17,0);this.marker.add(m);}const lintel=new THREE.Mesh(new THREE.BoxGeometry(1.52,.13,.18),frameMat);lintel.position.y=2.35;this.marker.add(lintel);
  this.markerPivot.position.set(-.64,0,.06);const leaf=new THREE.Mesh(new THREE.BoxGeometry(1.28,2.2,.07),doorMat);leaf.position.set(.64,1.1,0);this.markerPivot.add(leaf);const handle=new THREE.Mesh(new THREE.BoxGeometry(.13,.035,.09),frameMat);handle.position.set(1.1,1,.09);this.markerPivot.add(handle);this.marker.add(this.markerPivot);this.marker.visible=false;this.exterior.add(this.marker);
  this.hint.className='gts-interior-hint';this.hint.hidden=true;this.hint.onclick=()=>this.use();(document.querySelector('#hud')??document.body).append(this.hint);
  this.player.onUse=()=>this.use();
 }
 get active(){return !!this.room||!!this.shop;}
 get currentFloor(){return this.room;}
 private eligible(){return this.player.isOnFoot&&!this.player.isTransferringVehicle&&!this.player.dead&&!document.querySelector('.gts-inventory.open,.gts-dialogue.open,.gts-menu.open,.gts-phone.open,.gts-map-panel.open,.gts-radio.open,.gts-pause:not(.hidden)');}
 private candidate(){
  const p=this.player.position;let best:Entrance|null=null,distance=22;
  for(const b of this.buildings()){
   const commercial=shopCategory(b)&&this.market;
   if(!commercial&&(/garage|roof|shed|kiosk|industrial|warehouse|retail|commercial|ruins/i.test(b.tags?.building??'')||b.kind==='mall'||(b.height??10)<3))continue;
   if(!b.pts?.length||Math.hypot(b.pts[0].x-p.x,b.pts[0].z-p.z)>180)continue;
   const entry=(buildingEntrance as any)(b,(x:number,y:number)=>this.player.canStandAt(x,y)) as Entrance|null;if(!entry)continue;
   const d=Math.hypot(entry.outside.x-p.x,-entry.outside.y-p.z);if(d<distance){distance=d;best=entry;}
  }
  return best;
 }
 private closestDoor(){
  if(!this.room)return null;const p=this.player.position;let found:InteriorDoor|null=null,distance=2.1;
  for(const d of this.room.doors){const cx=d.x+Math.cos(d.base)*d.width/2,cz=d.z-Math.sin(d.base)*d.width/2,range=Math.hypot(p.x-cx,p.z-cz);if(range<distance){found=d;distance=range;}}
  return found;
 }
 use(){
  if(!this.eligible())return this.active;
  if(this.pending)return true;
  if(this.shop){if(Math.hypot(this.player.position.x,this.player.position.z-1.5)<2.2)this.leave();return true;}
  if(this.room){const d=this.closestDoor();if(!d)return true;
   if(d.exit){this.room.toggle(d);this.pending=.45;this.open=2;}
   else if(d.stairs){this.floor=this.floor%3+1;this.replaceFloor();this.player.moveInside(0,13,-Math.PI/2);}
   else this.room.toggle(d);
   this.player.clearInput();return true;
  }
  const e=this.nearest;if(!e||Math.hypot(e.outside.x-this.player.position.x,-e.outside.y-this.player.position.z)>2.3)return false;
  this.entrance=e;this.outside=this.player.saveState();this.pending=.45;this.open=1;this.player.clearInput();return true;
 }
 private replaceFloor(){
  this.room?.dispose();this.room=new ApartmentFloor(String(this.entrance!.building.id??`${this.entrance!.x}:${this.entrance!.z}`),this.floor);this.scene.add(this.room.root);
 }
 private enter(){
  if(!this.entrance||this.disposed||!this.player.isOnFoot||this.player.dead)return;
  this.floor=1;const category=shopCategory(this.entrance.building);if(category&&this.market){this.shop=new ShopFloor(String(this.entrance.building.id??`${this.entrance.x}:${this.entrance.z}`),category,this.market);this.scene.add(this.shop.root);}else this.replaceFloor();this.actorParent=this.player.pedestrian.parent;this.scene.add(this.player.pedestrian);
  this.player.enterInterior((x,z)=>this.shop?.canWalk(x,z)??this.room?.canWalk(x,z)??false,this.outside);this.player.moveInside(0,2.8,-Math.PI/2);
  this.marker.visible=false;document.body.classList.add('gts-indoors');
 }
 leave(){
  this.pending=0;this.open=0;this.markerPivot.rotation.y=0;
  if(!this.room&&!this.shop)return;
  this.shop?.dispose();this.shop=null;this.room?.dispose();this.room=null;if(this.actorParent)this.actorParent.add(this.player.pedestrian);this.actorParent=null;
  this.player.leaveInterior();this.outside=null;this.entrance=null;this.nearest=null;this.scan=0;this.hint.hidden=true;document.body.classList.remove('gts-indoors');
 }
 update(dt:number){
  if(this.pending){this.pending=Math.max(0,this.pending-dt);this.markerPivot.rotation.y=THREE.MathUtils.damp(this.markerPivot.rotation.y,1.25,10,dt);this.player.clearInput();if(!this.pending){const action=this.open;this.open=0;if(action===1)this.enter();else this.leave();}}
  this.room?.update(dt,this.player.position);this.shop?.update(dt,this.player.position);
  if(this.shop){this.hint.hidden=!this.eligible()||Math.hypot(this.player.position.x,this.player.position.z-1.5)>2.2;this.hint.disabled=false;this.hint.textContent=`${getActionKeyLabel('enterExit')} · Выйти из магазина`;return;}
  const eligible=this.eligible();if(this.room){const d=this.closestDoor();this.hint.disabled=false;this.hint.hidden=!eligible||!d;this.hint.textContent=`Этаж ${this.floor} · ${getActionKeyLabel('enterExit')} · ${d?.stairs?'Следующий этаж':d?.exit?'Выйти на улицу':`${Math.abs((d?.target??0)-(d?.base??0))>.5?'Закрыть':'Открыть'} · ${d?.id??''}`}`;return;}
  this.scan-=dt;if(this.scan<=0&&!this.pending){this.scan=.5;this.nearest=eligible?this.candidate():null;}
  const e=this.nearest;this.marker.visible=!!e&&eligible;
  if(e){this.marker.position.set(e.x+e.nx*.09,groundAt(e.outside.x,e.outside.y),e.z+e.nz*.09);this.marker.rotation.y=e.yaw;}
  const distance=e?Math.hypot(e.outside.x-this.player.position.x,-e.outside.y-this.player.position.z):Infinity;
  this.hint.hidden=!e||!eligible||distance>14;this.hint.disabled=distance>2.3;
  this.hint.textContent=distance>2.3?`Вход · ${Math.ceil(distance)} м · Подойдите к двери`:`${getActionKeyLabel('enterExit')} · ${shopCategory(e?.building??{})?'Войти в магазин':'Открыть подъезд'} · ${e?.building.name||'Вход'}`;
 }
 dispose(){this.disposed=true;this.leave();this.player.onUse=()=>false;this.hint.remove();const materials=new Set<THREE.Material>();this.marker.traverse(o=>{if(o instanceof THREE.Mesh){o.geometry.dispose();for(const m of Array.isArray(o.material)?o.material:[o.material])materials.add(m);}});for(const m of materials)m.dispose();this.marker.removeFromParent();}
}
