import {STORY_APPEARANCE} from './appearance-profile.js';
import {getActionKeyLabel} from "../ui/KeyboardBindings";
import {solveArm} from "../render/CombatPose";
import * as THREE from 'three';
import {CharacterVisual} from '../entities/CharacterVisual';
import {groundAt} from '../lux/world/ground.js';
/** First playable, optional courier mission. Targets are sampled from this map's roads, not invented POIs. */
export class StoryMission {
 readonly ready:Promise<void>;
 private stage=0;private dialogue=false;private line=0;private clock=0;
 private contact=new THREE.Group();private visual=new CharacterVisual(this.contact,"Superhero_Male_FullBody.gltf",STORY_APPEARANCE);
 private marker=new THREE.Mesh(new THREE.TorusGeometry(1.3,.055,5,32),new THREE.MeshBasicMaterial({color:0x6ee7f7,transparent:true,opacity:.85,depthWrite:false}));
 private panel=document.createElement('aside');private speech=document.createElement('section');
 private target:{x:number;y:number};private origin:{x:number;y:number};private disposed=false;
 private lines=['Илья · Связь у набережной пропала после шторма. Поможешь доставить резервный модуль?','Илья · Точка передачи отмечена голубым кольцом. Остановись там, затем вернись ко мне.'];
 constructor(scene:THREE.Scene,world:any,spawn:{x:number;y:number},private reward:(cash:number)=>void,private canStand:(x:number,y:number)=>boolean){
  this.origin={...spawn};for(let radius=4;radius<=12;radius+=2){let found=false;for(let i=0;i<12;i++){const x=spawn.x+Math.cos(i*Math.PI/6)*radius,y=spawn.y+Math.sin(i*Math.PI/6)*radius;if(this.canStand(x,y)&&!world.onRoad(x,y,1)){this.origin={x,y};found=true;break;}}if(found)break;}
  const candidates=world.roadGrid.near(spawn.x,spawn.y,450,[]).flatMap((s:any)=>s.edge.pedestrianZone||s.edge.tunnel?[]:[[s.ax,s.ay],[s.bx,s.by]]).filter((p:number[])=>{const d=Math.hypot(p[0]-spawn.x,p[1]-spawn.y);return d>140&&d<450;});
  const point=candidates[0];this.target=point?{x:point[0],y:point[1]}:{...spawn};
  this.contact.position.set(this.origin.x,groundAt(this.origin.x,this.origin.y),-this.origin.y);this.contact.userData.shotActor=true;scene.add(this.contact,this.marker);this.marker.rotation.x=-Math.PI/2;this.marker.userData.ignoreShots=true;
  this.ready=this.visual.load().then(()=>{if(this.disposed)this.visual.dispose();}).catch(()=>{this.contact.visible=false;});
  this.panel.className='gts-story';this.panel.innerHTML='<small>ЛИНИЯ ПРИБОЯ · ПЕРВАЯ СМЕНА</small><p data-objective></p><button type="button">J · ВЗАИМОДЕЙСТВОВАТЬ</button>';document.querySelector('#hud')?.append(this.panel);this.panel.querySelector('button')!.onclick=()=>this.interact();
  this.speech.className='gts-dialogue';this.speech.innerHTML='<p></p><button type="button">ДАЛЕЕ</button>';document.querySelector('#hud')?.append(this.speech);this.speech.querySelector('button')!.onclick=()=>this.advance();addEventListener('keydown',this.key);
 }
 private near=false;private eligible=false;
 private key=(e:KeyboardEvent)=>{if(e.repeat||e.target instanceof HTMLInputElement||document.querySelector('.gts-menu.open,.gts-pause:not(.hidden),.gts-phone.open,.gts-map-panel.open'))return;if(e.code==='KeyJ'){e.preventDefault();this.dialogue?this.advance():this.interact();}};
 private interact(){if(!this.eligible||!this.near||this.stage===3||document.querySelector('.gts-citizen-dialogue.open'))return;if(this.stage===1){this.stage=2;return;}this.dialogue=true;this.line=0;this.speech.classList.add('open');this.showLine();}
 private showLine(){this.speech.querySelector('p')!.textContent=this.stage===2?'Илья · Отлично. Район снова услышит эфир. Вот твои 750 ₽. Это только начало.':this.lines[this.line];}
 private advance(){if(!this.dialogue||!this.eligible)return;if(this.stage===0&&++this.line<this.lines.length){this.showLine();return;}this.dialogue=false;this.speech.classList.remove('open');if(this.stage===2){this.stage=3;this.reward(750);}else this.stage=1;}
 update(dt:number,position:THREE.Vector3|{x:number;y:number;z:number},onFoot:boolean,dead:boolean,speed:number){
  this.clock+=dt;const target=this.stage===1?this.target:this.origin,distance=Math.hypot(position.x-target.x,-position.z-target.y);
  this.eligible=!dead&&(this.stage===1||onFoot)&&speed<4;this.near=distance<5;
  if(this.dialogue&&(!this.eligible||!this.near)){this.dialogue=false;this.speech.classList.remove('open');}
  this.marker.visible=this.stage<3;this.marker.position.set(target.x,groundAt(target.x,target.y)+.13,-target.y);
  this.panel.querySelector('p')!.textContent=this.stage===3?'Заказ выполнен · +750 ₽':this.stage===0?`Выйди из машины и поговори с Ильёй · ${Math.round(distance)} м`:this.stage===1?`Доставь модуль к голубой отметке · ${Math.round(distance)} м`:`Вернись к Илье пешком · ${Math.round(distance)} м`;
  const button=this.panel.querySelector('button')!;button.disabled=!this.eligible||!this.near||this.stage===3;button.textContent=`${getActionKeyLabel('interact')} · ${this.stage===1?'ПЕРЕДАТЬ МОДУЛЬ':'ПОГОВОРИТЬ'}`;
  this.visual.update(dt,0);if(this.dialogue){this.contact.rotation.y=Math.atan2(position.x-this.origin.x,position.z+this.origin.y);const head=this.contact.getObjectByName('head'),arm=this.contact.getObjectByName('upperarm_r');if(head)head.rotateX(Math.sin(this.clock*3)*.05);if(arm)arm.rotateZ(-.18+Math.sin(this.clock*2.4)*.12);this.contact.updateWorldMatrix(true,true);solveArm(this.contact,'l',new THREE.Vector3(-.28,1.02,.1).applyMatrix4(this.contact.matrixWorld));solveArm(this.contact,'r',new THREE.Vector3(.3,1.16+Math.sin(this.clock*2)*.04,.38).applyMatrix4(this.contact.matrixWorld));}
 }
 save(){return {stage:this.stage};}
 restore(value:any){if(Number.isInteger(value?.stage)&&value.stage>=0&&value.stage<=3)this.stage=value.stage;}
 dispose(){this.disposed=true;removeEventListener('keydown',this.key);this.visual.dispose();this.contact.removeFromParent();this.marker.removeFromParent();this.marker.geometry.dispose();(this.marker.material as THREE.Material).dispose();this.panel.remove();this.speech.remove();}
}
