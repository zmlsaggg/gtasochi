import {WeaponAudio} from './WeaponAudio';
import './weapon-hud.css';
import {TracerPool} from "../render/TracerPool.js";
import {fitWeaponAsset} from "../render/WeaponGrip";
import {ImpactEffects} from "../render/ImpactEffects";
import * as THREE from "three";
import { makeWeaponModel } from "../render/WeaponModels";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import {FIREARMS,newMagazine,beginReload,tickMagazine,consumeRound,advanceBullet} from "../lux/game/firearm-state.js";
import { touchInput } from "../input/TouchControls";
import { consumeTouchWeaponInput } from "../input/touch-weapon-input.js";

type WeaponDef={name:string;kind:"melee"|"firearm";rate:number;range:number;url?:string;damage:number};
const WEAPONS:WeaponDef[]=[
  {name:"Кулаки",kind:"melee",rate:.42,range:2.6,damage:12},
  {name:"Кастет",kind:"melee",rate:.34,range:2.8,damage:18},
  {name:"Бита",kind:"melee",rate:.72,range:3.8,damage:28},
  {name:"Пистолет",kind:"firearm",rate:.28,range:95,damage:34,url:`${import.meta.env.BASE_URL}models/weapons/pistol.glb`},
  {name:"ПП",kind:"firearm",rate:.095,range:110,damage:22,url:`${import.meta.env.BASE_URL}models/weapons/smg.glb`},
  {name:"Автомат",kind:"firearm",rate:.11,range:145,damage:45,url:`${import.meta.env.BASE_URL}models/weapons/ak47.glb`},
  {name:"Миниган",kind:"firearm",rate:.055,range:130,damage:28,url:`${import.meta.env.BASE_URL}models/weapons/machinegun.glb`},
  {name:"Дробовик",kind:"firearm",rate:.68,range:48,damage:112,url:`${import.meta.env.BASE_URL}models/weapons/shotgun.glb`}
];

export type WeaponPose={actor:THREE.Object3D;origin:THREE.Vector3;direction:THREE.Vector3;onFoot:boolean;hand?:THREE.Object3D;gripQuaternion?:THREE.Quaternion;aimOrigin?:THREE.Vector3;aimDirection?:THREE.Vector3};

type ShotResult=number|{hits:number;distance:number};
type ShotHandler=(origin:THREE.Vector3,direction:THREE.Vector3,range:number,kind:"melee"|"firearm",damage:number)=>ShotResult;

export class WeaponSystem {
  private scene:THREE.Scene;
  private effects:ImpactEffects;
  disabled=false;
  private getPose:()=>WeaponPose;
  private mount:THREE.Group;
  private wheel:HTMLElement;
  private slot:HTMLElement;
  private selected=0;
  private cooldown=0;
  private wheelTimer=0;
  private models=new Map<number,THREE.Object3D>();
  private trails:TracerPool;
  private flash:THREE.PointLight;
  private onShot:ShotHandler;
  private held=false;
  private aiming=false;
  private mouseAiming=false;
  private magazines=new Map<number,any>([3,4,5,6,7].map(i=>[i,newMagazine(i)]));
  private bullets:any[]=[];
  private ammoLabel=document.createElement('div');
  onDischarge:()=>void=()=>{};
  get combatState(){const m=this.magazines.get(this.selected);return {armed:this.selected>=3,aiming:this.aiming,reload:m?.reloadLeft?1-m.reloadLeft/FIREARMS[this.selected].reload:0,reloading:!!m?.reloadLeft,weaponIndex:this.selected,attack:this.swing>0?Math.sin(Math.PI*(1-this.swing/.32)):0};}
  private reload(){const m=this.magazines.get(this.selected);if(m&&beginReload(m,this.selected))this.weaponAudio.reload(this.selected,FIREARMS[this.selected].reload);}
  private weaponAudio=new WeaponAudio();
  prepareAudio(){return this.weaponAudio.prepare();}

  private recoil=0;
  private swing=0;
  private hitTime=0;
  private reticle=document.createElement("div");
  private loading=new Set<number>();
  private loadPromises=new Map<number,Promise<void>>();
  private raycaster=new THREE.Raycaster();
  private loader=new GLTFLoader();
  private audio:AudioContext|null=null;
  private disposed=false;
  private soundPlayers=new Map<number,HTMLAudioElement>();

  constructor(scene:THREE.Scene,getPose:()=>WeaponPose,onShot:ShotHandler){
    this.trails=new TracerPool(scene);
    this.scene=scene;this.effects=new ImpactEffects(scene);this.getPose=getPose;this.onShot=onShot;
    this.mount=new THREE.Group();scene.add(this.mount);
    this.flash=new THREE.PointLight(0xffc46a,0,8,2);this.flash.position.set(0,.1,1.1);this.mount.add(this.flash);
    this.wheel=document.createElement("div");this.wheel.className="gts-weapon-wheel";
    this.wheel.innerHTML='<div class="gts-weapon-title">ВЫБОР ОРУЖИЯ</div><div class="gts-weapon-slots"></div><div class="gts-weapon-hint">1–8 · КОЛЁСИКО · ЛКМ — ИСПОЛЬЗОВАТЬ</div>';
    document.querySelector("#hud")?.append(this.wheel);
    this.slot=this.wheel.querySelector(".gts-weapon-slots")!;
    this.ammoLabel.className='gts-ammo';
    this.ammoLabel.innerHTML='<div class="gts-ammo-heading"><span data-weapon></span><span data-state></span></div><div class="gts-ammo-numbers"><strong data-rounds></strong><span class="gts-ammo-divider">/</span><span data-reserve></span></div><div class="gts-ammo-track"><i></i></div><small>T · ПЕРЕЗАРЯДКА &nbsp; ПКМ · ПРИЦЕЛ</small>';
    this.ammoLabel.setAttribute('aria-label','Боезапас');
    document.querySelector('#hud')?.append(this.ammoLabel);
    this.reticle.textContent='+';
    this.reticle.style.cssText='position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);pointer-events:none;color:white;text-shadow:0 1px 3px black;font:22px monospace;z-index:30;display:none';
    document.querySelector('#hud')?.append(this.reticle);
    this.renderWheel();
    this.buildMelee();
    for(const i of [3,4,5,7])this.models.set(i,makeWeaponModel(i));
    this.showSelected();
    this.syncPose();
    addEventListener("keydown",this.onKey);
    addEventListener("pointerdown",this.onMouse);
    addEventListener("pointerup",this.releaseFire);addEventListener("pointercancel",this.releaseFire);addEventListener("contextmenu",this.onContext);addEventListener("blur",this.releaseFire);
    addEventListener("wheel",this.onWheel,{passive:false});
  }

  private buildMelee(){
    // Bare hands use the character's skinned fists, never a second skin-coloured box.
    const fist=new THREE.Group();fist.name='Bare hands (no prop)';
    const knuckles=new THREE.Group();knuckles.name='Brass knuckles';
    const metal=new THREE.MeshStandardMaterial({color:0x9ba2a8,metalness:.8,roughness:.25});
    const bar=new THREE.Mesh(new THREE.BoxGeometry(.075,.025,.026),metal);bar.position.set(0,.025,.045);knuckles.add(bar);
    for(let i=0;i<4;i++){const ring=new THREE.Mesh(new THREE.TorusGeometry(.012,.004,5,10),metal);ring.rotation.y=Math.PI/2;ring.position.set(0,.025,-.002+i*.024);knuckles.add(ring);}
    const bat=new THREE.Group();const wood=new THREE.MeshStandardMaterial({color:0x9b6538,roughness:.75});
    const shaft=new THREE.Mesh(new THREE.CylinderGeometry(.035,.065,.82,8),wood);shaft.rotation.x=-Math.PI/2;shaft.position.z=.41;bat.add(shaft);
    const grip=new THREE.Mesh(new THREE.CylinderGeometry(.038,.038,.18,8),new THREE.MeshStandardMaterial({color:0x252525}));grip.rotation.x=Math.PI/2;grip.position.z=0;bat.add(grip);
    const minigun=new THREE.Group();
    const dark=new THREE.MeshStandardMaterial({color:0x252c31,metalness:.72,roughness:.34});
    const barrelMat=new THREE.MeshStandardMaterial({color:0x343b40,metalness:.78,roughness:.28});
    const gunBody=new THREE.Mesh(new THREE.BoxGeometry(.24,.22,.46),dark);gunBody.position.z=-.03;minigun.add(gunBody);
    const hub=new THREE.Mesh(new THREE.CylinderGeometry(.13,.13,.16,12),barrelMat);hub.rotation.x=Math.PI/2;hub.position.z=.2;minigun.add(hub);
    for(let i=0;i<6;i++){const angle=i*Math.PI/3;const barrel=new THREE.Mesh(new THREE.CylinderGeometry(.035,.035,.68,8),barrelMat);barrel.rotation.x=Math.PI/2;barrel.position.set(Math.cos(angle)*.09,Math.sin(angle)*.09,.55);minigun.add(barrel);}
    this.models.set(0,fist);this.models.set(1,knuckles);this.models.set(2,bat);this.models.set(6,minigun);
    this.showSelected();
  }

  private loadModel(index:number){
    if(!this.loadPromises.has(index))this.loadPromises.set(index,this.loadImportedModel(index));
    return this.loadPromises.get(index)!;
  }

  private async loadImportedModel(index:number){
    const def=WEAPONS[index];if(!def.url||this.loading.has(index))return;
    this.loading.add(index);
    try{
      const gltf=await this.loader.loadAsync(def.url);
      if(this.disposed){this.disposeModel(gltf.scene);return;}
      const model=fitWeaponAsset(gltf.scene,index);
      model.traverse(o=>{if(o instanceof THREE.Mesh){o.castShadow=true;o.receiveShadow=true;
        if(index!==5)for(const m of Array.isArray(o.material)?o.material:[o.material])if(m instanceof THREE.MeshStandardMaterial){
          m.metalness=Math.min(m.metalness,.55);m.roughness=Math.max(.38,m.roughness);if(index===6)m.color.setHex(0x46515c);
        }
      }});
      const old=this.models.get(index);if(old){old.removeFromParent();this.disposeModel(old);}
      this.models.set(index,model);
      if(this.selected===index)this.showSelected();
    }catch(error){if(!this.disposed)console.warn("Local weapon asset unavailable; immediate mesh retained",error);}
  }

  private showSelected(){
    for(const child of [...this.mount.children])if(child!==this.flash)this.mount.remove(child);
    const model=this.models.get(this.selected);
    if(model)this.mount.add(model);
    const muzzle=model?.userData.muzzle;
    if(Array.isArray(muzzle))this.flash.position.fromArray(muzzle);
    else this.flash.position.set(0,.04,typeof muzzle==='number'?muzzle:.5);
    if(WEAPONS[this.selected].url)void this.loadModel(this.selected);
    this.renderWheel();
  }

  private renderWheel(){
    this.slot.innerHTML=WEAPONS.map((weapon,i)=>`<div class="gts-weapon-slot ${i===this.selected?"selected":""}"><b>${i+1}</b><span>${weapon.name}</span></div>`).join("");
  }

  private select(index:number){
    this.weaponAudio.cancelReload();this.flash.intensity=0;
    const old=this.magazines.get(this.selected);if(old)old.reloadLeft=0;
    this.held=false;this.swing=0;this.recoil=0;this.selected=(index+WEAPONS.length)%WEAPONS.length;
    this.showSelected();this.wheel.classList.add("visible");
    if(this.wheelTimer)clearTimeout(this.wheelTimer);
    this.wheelTimer=window.setTimeout(()=>this.wheel.classList.remove("visible"),1100);
  }

  private onKey=(event:KeyboardEvent)=>{
    if(event.repeat||document.querySelector(".gts-menu.open,.gts-phone.open,.gts-map-panel.open,.gts-radio.open,.gts-dialogue.open,.gts-inventory.open")||event.target instanceof HTMLInputElement||event.target instanceof HTMLTextAreaElement||event.target instanceof HTMLSelectElement)return;
    if(event.code==="KeyT"){this.reload();return;}
    const match=/^Digit([1-8])$/.exec(event.code);
    if(match)this.select(Number(match[1])-1);
  };

  private onWheel=(event:WheelEvent)=>{
    if(event.target instanceof HTMLInputElement||event.target instanceof HTMLSelectElement||document.querySelector(".gts-menu.open")||document.querySelector(".gts-radio.open,.gts-dialogue.open,.gts-inventory.open")||document.querySelector(".gts-phone.open")||document.querySelector(".gts-map-panel.open"))return;
    event.preventDefault();this.select(this.selected+(event.deltaY>0?1:-1));
  };

  private onMouse=(event:PointerEvent)=>{
    this.weaponAudio.unlock();
    if(event.pointerType==='touch'||(event.target instanceof Element&&event.target.closest('button,input,select,textarea,.gts-dialogue,.gts-phone,.gts-map-panel')))return;
    if(event.button===2){if(this.getPose().onFoot)this.mouseAiming=true;return;}
    if(event.button!==0||!this.getPose().onFoot||document.querySelector(".gts-menu.open")||document.querySelector(".gts-phone.open")||document.querySelector(".gts-map-panel.open")||document.querySelector(".gts-radio.open,.gts-dialogue.open,.gts-inventory.open"))return;
    this.held=true;this.fire();
  };
  private releaseFire=(event?:Event)=>{if(event instanceof MouseEvent&&event.button===2)this.mouseAiming=false;else this.held=false;if(!event||event.type==="blur"){this.aiming=false;this.mouseAiming=false;}};
  private onContext=(event:Event)=>{if(this.getPose().onFoot)event.preventDefault();};

  private sound(_index:number){
    if(!this.weaponAudio.shot(_index)&&this.weaponAudio.volume>0)this.synthSound();
  }

  private synthSound(){
    try{
      this.audio??=new AudioContext();if(this.audio.state==="suspended")void this.audio.resume();
      const ctx=this.audio,now=ctx.currentTime;
      const buffer=ctx.createBuffer(1,Math.floor(ctx.sampleRate*.16),ctx.sampleRate),data=buffer.getChannelData(0);
      for(let i=0;i<data.length;i++)data[i]=(Math.random()*2-1)*Math.pow(1-i/data.length,3);
      const noise=ctx.createBufferSource();noise.buffer=buffer;
      const filter=ctx.createBiquadFilter();filter.type="lowpass";filter.frequency.value=1500;
      const gain=ctx.createGain();gain.gain.setValueAtTime(.42*this.weaponAudio.volume,now);gain.gain.exponentialRampToValueAtTime(.001,now+.14);
      noise.connect(filter).connect(gain).connect(ctx.destination);noise.start(now);
      const thump=ctx.createOscillator(),low=ctx.createGain();thump.frequency.setValueAtTime(105,now);thump.frequency.exponentialRampToValueAtTime(38,now+.1);
      low.gain.setValueAtTime(.22*this.weaponAudio.volume,now);low.gain.exponentialRampToValueAtTime(.001,now+.11);thump.connect(low).connect(ctx.destination);thump.start(now);thump.stop(now+.12);
    }catch{}
  }
  private fire(){
    if(this.disabled)return;
    if(this.cooldown>0)return;
    const pose=this.syncPose();
    if(!pose.onFoot)return;
    const weapon=WEAPONS[this.selected];
    const magazine=this.magazines.get(this.selected);
    if(magazine&&!consumeRound(magazine)){if(!magazine.rounds)this.reload();return;}
    this.cooldown=weapon.rate;
    if(weapon.kind==='firearm')this.onDischarge();else this.swing=.32;
    if(weapon.kind==="firearm"){this.sound(this.selected);this.flash.intensity=3.5;this.recoil=Math.min(.16,this.recoil+.045); }
    // Aim from the camera, resolve from the hand: a visible target around a wall is not a clear muzzle.
    const origin=pose.origin.clone();
    const targets:THREE.Object3D[]=[],blockers:THREE.Object3D[]=[];
    this.scene.updateMatrixWorld(true);
    this.scene.traverseVisible(object=>{
      if(!(object instanceof THREE.Mesh))return;
      let actor=false;
      for(let parent:THREE.Object3D|null=object;parent;parent=parent.parent){
        if(parent===pose.actor||parent===this.mount||parent.userData.ignoreShots)return;
        if(parent.userData.shotActor)actor=true;
      }
      targets.push(object);if(!actor)blockers.push(object);
    });
    let direction=pose.direction.clone().normalize();
    if(weapon.kind==='firearm'&&this.aiming&&pose.aimOrigin&&pose.aimDirection){
      this.raycaster.set(pose.aimOrigin,pose.aimDirection);this.raycaster.far=weapon.range;
      const hit=this.raycaster.intersectObjects(targets,false)[0];
      const aim=hit?.point??pose.aimOrigin.clone().addScaledVector(pose.aimDirection,weapon.range);
      direction=aim.clone().sub(origin).normalize();
    }
    if(weapon.kind==='firearm'){
      const spec=FIREARMS[this.selected],side=new THREE.Vector3().crossVectors(direction,new THREE.Vector3(0,1,0)).normalize(),up=new THREE.Vector3().crossVectors(side,direction).normalize();
      for(let i=0;i<spec.pellets&&this.bullets.length<128;i++){
        const spread=spec.spread*(this.aiming?.35:1),angle=Math.random()*Math.PI*2,r=Math.sqrt(Math.random())*spread;
        const velocity=direction.clone().addScaledVector(side,Math.cos(angle)*r).addScaledVector(up,Math.sin(angle)*r).normalize().multiplyScalar(spec.speed);
        this.bullets.push({position:{x:origin.x,y:origin.y,z:origin.z},velocity:{x:velocity.x,y:velocity.y,z:velocity.z},remaining:weapon.range,alive:true,damage:weapon.damage/spec.pellets});
      }
      this.mount.userData.lastShot={origin:origin.clone(),direction:direction.clone(),pending:true};
      return;
    }
    this.raycaster.set(origin,direction);this.raycaster.far=weapon.range;
    const wall=this.raycaster.intersectObjects(blockers,false)[0];
    const effectiveRange=Math.min(weapon.range,wall?.distance??weapon.range);
    const result=this.onShot(origin,direction,effectiveRange,weapon.kind,weapon.damage);
    const hits=typeof result==='number'?result:result.hits;
    if(hits>0)this.hitTime=.13;
    const distance=typeof result==='number'?effectiveRange:Math.min(effectiveRange,result.distance);
    this.mount.userData.lastShot={origin:origin.clone(),direction:direction.clone(),distance,hits};
    // Contact-only melee: no projectile, tracer, muzzle flash or firearm sound.
    this.mount.userData.lastShot.kind='melee';
  }

  private syncPose(){
    const pose=this.getPose();
    const facing=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,0,1),(this.aiming&&pose.aimDirection?pose.aimDirection:pose.direction).clone().normalize());
    // Scene-space socket avoids inheriting hand-bone scale/twist. IK and this socket
    // share the same calibrated grip, instead of rotating a bbox around the wrist.
    if(this.mount.parent!==this.scene)this.scene.add(this.mount);
    this.mount.position.copy(pose.origin);
    this.mount.quaternion.copy(pose.gripQuaternion??facing);
    this.mount.visible=pose.onFoot;
    this.mount.rotateX(-this.recoil);
    this.mount.updateMatrixWorld(true);
    this.mount.userData.mode=pose.onFoot?'foot':'vehicle';
    return pose;
  }

  update(dt:number){
    this.effects.update(dt);this.swing=Math.max(0,this.swing-dt);
    if(this.disabled){this.weaponAudio.cancelReload();const magazine=this.magazines.get(this.selected);if(magazine)magazine.reloadLeft=0;this.flash.intensity=0;this.trails.update(dt);this.ammoLabel.style.display='none';this.held=false;this.mount.visible=false;this.reticle.style.display="none";this.bullets=[];return;}
    const pose=this.syncPose();
    const mag=this.magazines.get(this.selected);if(mag)tickMagazine(mag,this.selected,dt);
    this.cooldown=Math.max(0,this.cooldown-dt);this.flash.intensity=Math.max(0,this.flash.intensity-dt*30);
    this.aiming=this.mouseAiming||touchInput.aim;
    const touch=consumeTouchWeaponInput(touchInput,pose.onFoot);
    const blocked=!!document.querySelector(".gts-menu.open,.gts-phone.open,.gts-map-panel.open,.gts-radio.open,.gts-dialogue.open,.gts-inventory.open");
    if(touch.selectDelta&&!blocked)this.select(this.selected+touch.selectDelta);
    this.recoil*=Math.exp(-Math.max(0,dt)*18);this.hitTime=Math.max(0,this.hitTime-dt);
    this.reticle.style.display=pose.onFoot&&!blocked?"block":"none";this.reticle.style.color=this.hitTime>0?"#ffab78":"white";
    this.mount.visible=pose.onFoot&&!blocked;
    this.ammoLabel.style.display=pose.onFoot&&!blocked&&mag?'block':'none';
    if(mag)this.updateAmmo(mag);
    if(blocked||!pose.onFoot){this.aiming=false;this.mouseAiming=false;if(mag){mag.reloadLeft=0;this.weaponAudio.cancelReload();}}
    this.updateBullets(dt);
    if(blocked||!pose.onFoot)this.held=false;
    if((touch.fire||this.held)&&!blocked)this.fire();
    this.trails.update(dt);
  }

  private ammoStamp='';
  private updateAmmo(mag:any){const spec=FIREARMS[this.selected],progress=mag.reloadLeft?1-mag.reloadLeft/spec.reload:mag.rounds/spec.capacity;const stamp=`${this.selected}:${mag.rounds}:${mag.reserve}:${Math.round(progress*100)}:${!!mag.reloadLeft}`;if(stamp===this.ammoStamp)return;this.ammoStamp=stamp;this.ammoLabel.querySelector('[data-weapon]')!.textContent=WEAPONS[this.selected].name;this.ammoLabel.querySelector('[data-rounds]')!.textContent=String(mag.rounds).padStart(2,'0');this.ammoLabel.querySelector('[data-reserve]')!.textContent=String(mag.reserve).padStart(3,'0');this.ammoLabel.querySelector('[data-state]')!.textContent=mag.reloadLeft?'ПЕРЕЗАРЯДКА':!mag.rounds?'ПУСТО':mag.rounds<=Math.ceil(spec.capacity*.2)?'МАЛО ПАТРОНОВ':'';this.ammoLabel.classList.toggle('low-ammo',mag.rounds<=Math.ceil(spec.capacity*.2));this.ammoLabel.classList.toggle('reloading',!!mag.reloadLeft);(this.ammoLabel.querySelector('.gts-ammo-track i') as HTMLElement).style.transform=`scaleX(${Math.max(0,Math.min(1,progress))})`;}

  private updateBullets(dt:number){
    if(!this.bullets.length)return;
    const pose=this.getPose(),blockers:THREE.Object3D[]=[];
    this.scene.updateMatrixWorld(true);
    this.scene.traverseVisible(o=>{if(!(o instanceof THREE.Mesh))return;for(let p:THREE.Object3D|null=o;p;p=p.parent)if(p===pose.actor||p===this.mount||p.userData.shotActor||p.userData.ignoreShots)return;blockers.push(o);});
    for(const bullet of this.bullets){
      const from=new THREE.Vector3(bullet.position.x,bullet.position.y,bullet.position.z);
      advanceBullet(bullet,dt,(p:any,d:any,reach:number)=>{
        const origin=new THREE.Vector3(p.x,p.y,p.z),direction=new THREE.Vector3(d.x,d.y,d.z);
        this.raycaster.set(origin,direction);this.raycaster.far=reach;
        const wall=this.raycaster.intersectObjects(blockers,false)[0];
        const limit=Math.min(reach,wall?.distance??reach);
        const result=this.onShot(origin,direction,limit,'firearm',bullet.damage);
        const hits=typeof result==='number'?result:result.hits;
        if(hits){this.hitTime=.13;const distance=typeof result==='number'?limit:result.distance;this.effects.blood(origin.clone().addScaledVector(direction,distance),direction);return {distance};}
        if(wall){wall.object.userData.damageVehicle?.(wall,bullet.damage);this.effects.wall(wall);}
        return wall?{distance:wall.distance}:null;
      });
      const end=new THREE.Vector3(bullet.position.x,bullet.position.y,bullet.position.z);
      this.trails.spawn(from,end);
      this.mount.userData.lastShot={origin:from,distance:from.distanceTo(end),hits:this.hitTime>0?1:0,pending:bullet.alive};
    }
    this.bullets=this.bullets.filter(b=>b.alive);
  }

  private disposeModel(root:THREE.Object3D){
    const geometries=new Set<THREE.BufferGeometry>(),materials=new Set<THREE.Material>(),textures=new Set<THREE.Texture>();
    root.traverse(o=>{if(o instanceof THREE.Mesh){geometries.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])materials.add(m);}});
    for(const g of geometries)g.dispose();
    for(const m of materials){for(const value of Object.values(m))if(value instanceof THREE.Texture)textures.add(value);m.dispose();}
    for(const texture of textures)texture.dispose();
  }

  destroy(){
    this.weaponAudio.dispose();this.effects.dispose();
    this.disposed=true;
    if(this.wheelTimer)clearTimeout(this.wheelTimer);
    for(const player of this.soundPlayers.values())player.pause();
    this.soundPlayers.clear();void this.audio?.close().catch(()=>{});
    const resources=new THREE.Group();for(const model of this.models.values())resources.add(model);this.disposeModel(resources);this.models.clear();
    removeEventListener("keydown",this.onKey);removeEventListener("pointerdown",this.onMouse);removeEventListener("pointerup",this.releaseFire);removeEventListener("pointercancel",this.releaseFire);removeEventListener("contextmenu",this.onContext);removeEventListener("blur",this.releaseFire);removeEventListener("wheel",this.onWheel);
    this.mount.removeFromParent();this.wheel.remove();this.reticle.remove();this.ammoLabel.remove();this.bullets=[];
    this.trails.dispose();
  }
}
