import {CitizenSpeech,type VoiceStyle} from './CitizenSpeech';
import {chooseCitizen,citizenProfile,citizenReply} from './citizen-profile.js';
import {getActionKeyLabel} from '../ui/KeyboardBindings';
import './citizens.css';
/** One nearby citizen, one subtitle and one voice at a time. No network dialogue/LLM service. */
export class CitizenInteraction {
 readonly speech=new CitizenSpeech();
 private hint=document.createElement('button');private panel=document.createElement('section');private bubble=document.createElement('div');
 private target:any=null;private active:any=null;private profile:any=null;private position={x:0,y:0,z:0};private eligible=false;
 private timer=0;private cooldown=0;private unlocked=false;private observed=new WeakMap<object,number>();private time=0;
 private scan=0;
 constructor(private canStand:(x:number,y:number)=>boolean,private peds:any[],private freezeInput:()=>void,private transport:()=>{near:boolean;kind:string|null;locations:string}){
  this.hint.className='gts-citizen-hint';this.hint.hidden=true;this.hint.onclick=()=>this.open();
  this.panel.className='gts-dialogue gts-citizen-dialogue';this.panel.setAttribute('role','dialog');this.panel.setAttribute('aria-label','Разговор с прохожим');
  this.panel.innerHTML='<header><strong></strong><button data-topic="bye" aria-label="Завершить разговор">×</button></header><p aria-live="polite"></p><div class="citizen-topics"><button data-topic="hello">Поздороваться</button><button data-topic="city">О районе</button><button data-topic="day">Как дела?</button><button data-topic="bye">Пока</button></div><details><summary>Голоса прохожих</summary><label><input type="checkbox" data-speech> Озвучивать реплики</label><label>Женский <select data-voice="feminine"></select></label><label>Мужской <select data-voice="masculine"></select></label><small>Локальные русские голоса устройства. Если подходящего голоса нет — звучит встроенный синтезированный вариант. Это не записи актёров.</small></details><small data-status></small>';
  this.panel.querySelectorAll<HTMLButtonElement>('[data-topic]').forEach(b=>b.onclick=()=>this.answer(b.dataset.topic!));
  const checkbox=this.panel.querySelector<HTMLInputElement>('[data-speech]')!;checkbox.checked=this.speech.on;checkbox.onchange=()=>{this.speech.on=checkbox.checked;};
  this.panel.querySelectorAll<HTMLSelectElement>('[data-voice]').forEach(s=>s.onchange=()=>this.speech.select(s.dataset.voice as VoiceStyle,s.value));
  this.bubble.className='gts-citizen-subtitle';this.bubble.hidden=true;this.bubble.setAttribute('aria-live','polite');
  const hud=document.querySelector('#hud')??document.body;hud.append(this.hint,this.panel,this.bubble);addEventListener('keydown',this.key);addEventListener('blur',this.blur);document.addEventListener('visibilitychange',this.blur);
 }
 private blur=()=>this.close();
 private key=(event:KeyboardEvent)=>{if(event.repeat||event.target instanceof HTMLInputElement||event.target instanceof HTMLSelectElement||event.target instanceof HTMLTextAreaElement)return;
  if(this.active&&event.code==='Escape'){this.close();return;}
  if(event.code==='KeyJ'&&!document.querySelector('.gts-menu.open,.gts-phone.open,.gts-map-panel.open,.gts-pause:not(.hidden),.gts-dialogue.open'))this.open();
 };
 private visible(p:any){
  for(let i=1;i<8;i++){const t=i/8;if(!this.canStand(this.position.x+(p.x-this.position.x)*t,-this.position.z+(p.y+this.position.z)*t))return false;}return true;
 }
 private open(){
  if(!this.target||!this.eligible||this.active||document.querySelector('.gts-dialogue.open'))return;
  const candidate=this.target.ped;if(candidate.dead||candidate.down>0||candidate.flee>.2||Math.hypot(candidate.x-this.position.x,-candidate.y-this.position.z)>3.2)return;
  this.active=this.target;this.profile=citizenProfile(this.active.index,!!this.active.ped.build.female);this.active.ped.conversing=true;this.active.ped.talkHeading=Math.atan2(-this.position.z-this.active.ped.y,this.position.x-this.active.ped.x);
  this.freezeInput();this.unlocked=true;this.panel.classList.add('open');this.hint.hidden=true;
  this.panel.querySelector('strong')!.textContent=`${this.profile.name} · прохожий`;
  for(const s of this.panel.querySelectorAll<HTMLSelectElement>('[data-voice]')){s.replaceChildren();const option=new Option('Автоматически — по имени голоса','');s.add(option);for(const v of this.speech.voices)s.add(new Option(v.name,v.voiceURI));s.value=this.speech.voice(s.dataset.voice as VoiceStyle)?.voiceURI??'';}
  this.answer('hello');
 }
 private answer(topic:string){
  if(!this.active)return;if(topic==='bye'){this.subtitle(this.profile,citizenReply(this.profile,'bye'));this.close(false);return;}
  const text=citizenReply(this.profile,topic);this.panel.querySelector('p')!.textContent=text;
  this.active.ped.talkTime=2.8;const spoken=this.speech.say(text,this.profile.voice,this.profile.age);
  this.panel.querySelector('[data-status]')!.textContent=spoken?'':this.speech.on?'Звук выключен. Реплика показана текстом.':'Озвучка выключена';
 }
 private subtitle(profile:any,text:string){this.bubble.textContent=`${profile.name}: ${text}`;this.bubble.hidden=false;this.timer=4;this.speech.say(text,profile.voice,profile.age);}
 close(stop=true){if(this.active){this.active.ped.conversing=false;this.active.ped.talkTime=0;this.observed.set(this.active.ped,this.time);this.active=null;}this.panel.classList.remove('open');if(stop)this.speech.stop();this.freezeInput();}
 update(dt:number,position:{x:number;y:number;z:number},onFoot:boolean,dead:boolean,armed:boolean){
  this.position={...position};this.time+=dt;this.cooldown=Math.max(0,this.cooldown-dt);this.timer-=dt;if(this.timer<=0)this.bubble.hidden=true;
  const blocked=!!document.querySelector('.gts-menu.open,.gts-phone.open,.gts-map-panel.open,.gts-radio.open,.gts-pause:not(.hidden)');this.eligible=onFoot&&!dead&&!blocked&&!armed;
  if(this.active){const p=this.active.ped;if(!this.eligible||p.dead||p.down>0||p.flee>.2||Math.hypot(p.x-position.x,-p.y-position.z)>4.5){this.close();}else{p.talkHeading=Math.atan2(-position.z-p.y,position.x-p.x);p.talkTime=Math.max(0,(p.talkTime??0)-dt);}}
  this.scan-=dt;
  if(!this.eligible||this.active)this.target=null;
  else if(this.scan<=0){this.scan=.2;this.target=(chooseCitizen as any)(this.peds,position,(p:any)=>this.visible(p));}
  const transport=this.transport();this.hint.hidden=blocked||dead||!!this.active||!!document.querySelector('.gts-dialogue.open')||(!onFoot&&!transport.kind);
  this.hint.disabled=!this.target;this.hint.textContent=this.target?`${getActionKeyLabel('interact')} · Поговорить`:transport.kind?`${transport.kind==='bicycle'?'Велосипед':'Скутер'} · WASD / газ · Space тормоз · ${getActionKeyLabel('enterExit')} выйти`:(transport.near?`${getActionKeyLabel('enterExit')} · Сесть на транспорт`:transport.locations);
  this.hint.title=transport.locations;
  if(this.target&&this.unlocked&&this.cooldown<=0&&this.time-(this.observed.get(this.target.ped)??-100)>45){const profile=citizenProfile(this.target.index,!!this.target.ped.build.female);this.subtitle(profile,citizenReply(profile,'hello'));this.observed.set(this.target.ped,this.time);this.cooldown=14;}
 }
 dispose(){this.close();this.speech.dispose();removeEventListener('keydown',this.key);removeEventListener('blur',this.blur);document.removeEventListener('visibilitychange',this.blur);this.panel.remove();this.hint.remove();this.bubble.remove();}
}
