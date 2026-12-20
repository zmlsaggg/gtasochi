import {roadRoute} from './road-route.js';
import {STORY_APPEARANCE} from './appearance-profile.js';
import {getActionKeyLabel} from "../ui/KeyboardBindings";
import {solveArm} from "../render/CombatPose";
import * as THREE from 'three';
import {CharacterVisual} from '../entities/CharacterVisual';
import {groundAt} from '../lux/world/ground.js';
/** First playable, optional courier mission. Targets are sampled from this map's roads, not invented POIs. */
export class StoryMission {
 readonly ready:Promise<void>;
 private routeClock=0;private routePoints:number[][]=[];
 get route(){return this.routePoints;}
 private stage=0;private dialogue=false;private line=0;private clock=0;
 private contact=new THREE.Group();private visual=new CharacterVisual(this.contact,"Superhero_Male_FullBody.gltf",STORY_APPEARANCE);
 private marker=new THREE.Mesh(new THREE.TorusGeometry(1.3,.055,5,32),new THREE.MeshBasicMaterial({color:0x6ee7f7,transparent:true,opacity:.85,depthWrite:false}));
 private panel=document.createElement('aside');private speech=document.createElement('section');
 private relay:{x:number;y:number};private cachedShop:{x:number;y:number}|null=null;
 private target:{x:number;y:number};private origin:{x:number;y:number};private disposed=false;
 private lines=['Илья · Связь у набережной пропала после шторма. Поможешь доставить резервный модуль?','Илья · Точка передачи отмечена голубым кольцом. Остановись там, затем вернись ко мне.'];
 constructor(scene:THREE.Scene,private world:any,spawn:{x:number;y:number},private reward:(cash:number)=>void,private canStand:(x:number,y:number)=>boolean,private supplies?:{has:()=>boolean;take:()=>boolean;shop:()=>{x:number;y:number}|null}){
  this.origin={...spawn};for(let radius=4;radius<=12;radius+=2){let found=false;for(let i=0;i<12;i++){const x=spawn.x+Math.cos(i*Math.PI/6)*radius,y=spawn.y+Math.sin(i*Math.PI/6)*radius;if(this.canStand(x,y)&&!world.onRoad(x,y,1)){this.origin={x,y};found=true;break;}}if(found)break;}
  const candidates=world.roadGrid.near(spawn.x,spawn.y,450,[]).flatMap((s:any)=>s.edge.pedestrianZone||s.edge.tunnel?[]:[[s.ax,s.ay],[s.bx,s.by]]).filter((p:number[])=>{const d=Math.hypot(p[0]-spawn.x,p[1]-spawn.y);return d>140&&d<450;});
  const point=candidates[0];this.target=point?{x:point[0],y:point[1]}:{...spawn};
  const relay=candidates.find((p:number[])=>Math.hypot(p[0]-this.target.x,p[1]-this.target.y)>100);this.relay=relay?{x:relay[0],y:relay[1]}:{...this.target};
  this.contact.position.set(this.origin.x,groundAt(this.origin.x,this.origin.y),-this.origin.y);this.contact.userData.shotActor=true;scene.add(this.contact,this.marker);this.marker.rotation.x=-Math.PI/2;this.marker.userData.ignoreShots=true;
  this.ready=this.visual.load().then(()=>{if(this.disposed)this.visual.dispose();}).catch(()=>{this.contact.visible=false;});
  this.panel.className='gts-story';this.panel.innerHTML='<small>ЛИНИЯ ПРИБОЯ · ПЕРВАЯ СМЕНА</small><p data-objective></p><button type="button">J · ВЗАИМОДЕЙСТВОВАТЬ</button>';document.querySelector('#hud')?.append(this.panel);this.panel.querySelector('button')!.onclick=()=>this.interact();
  this.speech.className='gts-dialogue';this.speech.innerHTML='<p></p><button type="button">ДАЛЕЕ</button>';document.querySelector('#hud')?.append(this.speech);this.speech.querySelector('button')!.onclick=()=>this.advance();addEventListener('keydown',this.key);
 }
 private near=false;private eligible=false;
 private key=(e:KeyboardEvent)=>{if(e.repeat||e.target instanceof HTMLInputElement||document.querySelector('.gts-menu.open,.gts-pause:not(.hidden),.gts-phone.open,.gts-map-panel.open'))return;if(e.code==='KeyJ'){e.preventDefault();this.dialogue?this.advance():this.interact();}};
 private interact(){
  if(!this.eligible||!this.near||this.stage===9||document.querySelector('.gts-citizen-dialogue.open'))return;
  if(this.stage===1){this.stage=2;this.routeClock=0;return;}
  if(this.stage===7){this.stage=8;this.routeClock=0;return;}
  if(this.stage===4){if(!this.supplies?.take())return;this.stage=5;}
  this.dialogue=true;this.line=0;this.speech.classList.add('open');this.showLine();
 }
 private showLine(){
  const lines:Record<number,string[]>={
   0:this.lines,
   2:['Илья · Модуль на месте. Держи 750 ₽. Но питание всё ещё нестабильно.'],
   3:['Илья · На релейной станции сгорел предохранитель. Купи новый в продуктовом или хозяйственном магазине.','Илья · Подойди к прилавку, затем принеси предохранитель мне. Товар будет в рюкзаке — клавиша I. За работу заплачу 450 ₽.'],
   5:['Илья · Отлично, деталь подходит. Забирай 450 ₽. Осталась последняя поездка.'],
   6:['Илья · Теперь отвези настроенный блок на вторую точку и возвращайся. Маршрут отмечу на миникарте.','Илья · Не спеши: важнее довезти оборудование. После проверки получишь 1200 ₽.'],
   8:['Илья · Обе точки снова в эфире. Держи 1200 ₽. Теперь у нас есть своя связь и люди, которым можно доверять.']
  };
  const current=lines[this.stage]??['Илья · Береги себя.'];this.speech.querySelector('p')!.textContent=current[Math.min(this.line,current.length-1)];
 }
 private advance(){
  if(!this.dialogue||!this.eligible)return;
  const count=[0,3,6].includes(this.stage)?2:1;if(++this.line<count){this.showLine();return;}
  const stage=this.stage;this.dialogue=false;this.speech.classList.remove('open');
  if(stage===0)this.stage=1;else if(stage===2){this.stage=3;this.reward(750);}else if(stage===3)this.stage=4;else if(stage===5){this.stage=6;this.reward(450);}else if(stage===6)this.stage=7;else if(stage===8){this.stage=9;this.reward(1200);}
  this.routeClock=0;
 }
 update(dt:number,position:THREE.Vector3|{x:number;y:number;z:number},onFoot:boolean,dead:boolean,speed:number){
  this.clock+=dt;this.routeClock-=dt;
  if(this.routeClock<=0&&this.stage===4)this.cachedShop=this.supplies?.shop()??null;
  const needsSupply=this.stage===4&&!this.supplies?.has();
  const target=this.stage===1?this.target:this.stage===7?this.relay:needsSupply?(this.cachedShop??this.origin):this.origin,distance=Math.hypot(position.x-target.x,-position.z-target.y);
  if(this.routeClock<=0){this.routeClock=2;this.routePoints=[1,2,4,7,8].includes(this.stage)?roadRoute(this.world,{x:position.x,y:-position.z},target):[];}
  this.eligible=!dead&&([1,7].includes(this.stage)||onFoot)&&speed<4;this.near=distance<5&&!needsSupply;
  if(this.dialogue&&(!this.eligible||!this.near)){this.dialogue=false;this.speech.classList.remove('open');}
  this.marker.visible=this.stage<9&&(!needsSupply||!!this.cachedShop);this.marker.position.set(target.x,groundAt(target.x,target.y)+.13,-target.y);
  const objectives:Record<number,string>={0:'Первая смена · Поговори с Ильёй',1:'Первая смена · Доставь модуль',2:'Первая смена · Вернись к Илье',3:'Нестабильное питание · Новый заказ у Ильи',4:needsSupply?(this.cachedShop?'Купи предохранитель у прилавка отмеченного магазина':'Найди продуктовый/хозяйственный магазин на карте и купи предохранитель'):'Принеси предохранитель Илье',5:'Нестабильное питание · Получи оплату',6:'Вторая частота · Поговори с Ильёй',7:'Вторая частота · Доставь настроенный блок',8:'Вторая частота · Вернись за оплатой',9:'ЛИНИЯ ПРИБОЯ · Глава завершена · заработано 2400 ₽'};
  const objective=objectives[this.stage]+(this.stage<9?` · ${Math.round(distance)} м`:'');const text=this.panel.querySelector('p')!;if(text.textContent!==objective)text.textContent=objective;
  const button=this.panel.querySelector('button')!;button.disabled=!this.eligible||!this.near||this.stage===9;button.textContent=`${getActionKeyLabel('interact')} · ${[1,7].includes(this.stage)?'ПЕРЕДАТЬ МОДУЛЬ':this.stage===4?'ПЕРЕДАТЬ ПРЕДОХРАНИТЕЛЬ':'ПОГОВОРИТЬ'}`;
  this.visual.update(dt,0);if(this.dialogue){this.contact.rotation.y=Math.atan2(position.x-this.origin.x,position.z+this.origin.y);const head=this.contact.getObjectByName('head'),arm=this.contact.getObjectByName('upperarm_r');if(head)head.rotateX(Math.sin(this.clock*3)*.05);if(arm)arm.rotateZ(-.18+Math.sin(this.clock*2.4)*.12);this.contact.updateWorldMatrix(true,true);solveArm(this.contact,'l',new THREE.Vector3(-.28,1.02,.1).applyMatrix4(this.contact.matrixWorld));solveArm(this.contact,'r',new THREE.Vector3(.3,1.16+Math.sin(this.clock*2)*.04,.38).applyMatrix4(this.contact.matrixWorld));}
 }
 save(){return {stage:this.stage};}
 restore(value:any){if(Number.isInteger(value?.stage)&&value.stage>=0&&value.stage<=9){this.stage=value.stage;this.dialogue=false;this.speech.classList.remove('open');this.routeClock=0;this.routePoints=[];}}
 dispose(){this.disposed=true;removeEventListener('keydown',this.key);this.visual.dispose();this.contact.removeFromParent();this.marker.removeFromParent();this.marker.geometry.dispose();(this.marker.material as THREE.Material).dispose();this.panel.remove();this.speech.remove();}
}
