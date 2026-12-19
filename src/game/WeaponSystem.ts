import * as THREE from "three";
import { makeWeaponModel } from "../render/WeaponModels";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { touchInput } from "../input/TouchControls";
import { consumeTouchWeaponInput } from "../input/touch-weapon-input.js";

type WeaponDef={name:string;kind:"melee"|"firearm";rate:number;range:number;url?:string;damage:number};
const WEAPONS:WeaponDef[]=[
  {name:"Кулаки",kind:"melee",rate:.42,range:2.6,damage:12},
  {name:"Кастет",kind:"melee",rate:.34,range:2.8,damage:18},
  {name:"Бита",kind:"melee",rate:.72,range:3.8,damage:28},
  {name:"Пистолет",kind:"firearm",rate:.28,range:95,damage:24,},
  {name:"ПП",kind:"firearm",rate:.095,range:110,damage:14,},
  {name:"Автомат",kind:"firearm",rate:.11,range:145,damage:19,url:`${import.meta.env.BASE_URL}models/weapons/ak47.glb`},
  {name:"Миниган",kind:"firearm",rate:.055,range:130,damage:11},
  {name:"Дробовик",kind:"firearm",rate:.68,range:48,damage:42,}
];

export type WeaponPose={actor:THREE.Object3D;origin:THREE.Vector3;direction:THREE.Vector3;onFoot:boolean;hand?:THREE.Object3D;aimOrigin?:THREE.Vector3;aimDirection?:THREE.Vector3};

type ShotResult=number|{hits:number;distance:number};
type ShotHandler=(origin:THREE.Vector3,direction:THREE.Vector3,range:number,kind:"melee"|"firearm",damage:number)=>ShotResult;

export class WeaponSystem {
  private scene:THREE.Scene;
  private getPose:()=>WeaponPose;
  private mount:THREE.Group;
  private wheel:HTMLElement;
  private slot:HTMLElement;
  private selected=0;
  private cooldown=0;
  private wheelTimer=0;
  private models=new Map<number,THREE.Object3D>();
  private tracers:{line:THREE.Line;life:number}[]=[];
  private flash:THREE.PointLight;
  private onShot:ShotHandler;
  private held=false;
  private recoil=0;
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
    this.scene=scene;this.getPose=getPose;this.onShot=onShot;
    this.mount=new THREE.Group();scene.add(this.mount);
    this.flash=new THREE.PointLight(0xffc46a,0,8,2);this.flash.position.set(0,.1,1.1);this.mount.add(this.flash);
    this.wheel=document.createElement("div");this.wheel.className="gts-weapon-wheel";
    this.wheel.innerHTML='<div class="gts-weapon-title">ВЫБОР ОРУЖИЯ</div><div class="gts-weapon-slots"></div><div class="gts-weapon-hint">1–8 · КОЛЁСИКО · ЛКМ — ИСПОЛЬЗОВАТЬ</div>';
    document.querySelector("#hud")?.append(this.wheel);
    this.slot=this.wheel.querySelector(".gts-weapon-slots")!;
    this.reticle.textContent='+';
    this.reticle.style.cssText='position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);pointer-events:none;color:white;text-shadow:0 1px 3px black;font:22px monospace;z-index:30;display:none';
    document.querySelector('#hud')?.append(this.reticle);
    this.renderWheel();
    this.buildMelee();
    for(const i of [3,4,5,7])this.models.set(i,makeWeaponModel(i));
    this.showSelected();
    this.syncPose();
    addEventListener("keydown",this.onKey);
    addEventListener("mousedown",this.onMouse);
    addEventListener("mouseup",this.releaseFire);addEventListener("blur",this.releaseFire);
    addEventListener("wheel",this.onWheel,{passive:false});
  }

  private buildMelee(){
    const fist=new THREE.Group();
    const skin=new THREE.MeshStandardMaterial({color:0xb98463,roughness:.8});
    const palm=new THREE.Mesh(new THREE.BoxGeometry(.24,.18,.3),skin);fist.add(palm);
    for(let i=0;i<4;i++){const finger=new THREE.Mesh(new THREE.CapsuleGeometry(.035,.12,3,6),skin);finger.position.set(-.075+i*.05,.09,.11);fist.add(finger);}
    const knuckles=fist.clone();const metal=new THREE.MeshStandardMaterial({color:0x9ba2a8,metalness:.8,roughness:.25});
    const bar=new THREE.Mesh(new THREE.BoxGeometry(.3,.055,.11),metal);bar.position.set(0,.11,.08);knuckles.add(bar);
    for(let i=0;i<4;i++){const ring=new THREE.Mesh(new THREE.TorusGeometry(.045,.012,5,10),metal);ring.position.set(-.075+i*.05,.11,.13);knuckles.add(ring);}
    const bat=new THREE.Group();const wood=new THREE.MeshStandardMaterial({color:0x9b6538,roughness:.75});
    const shaft=new THREE.Mesh(new THREE.CylinderGeometry(.035,.065,.82,8),wood);shaft.rotation.x=Math.PI/2;shaft.position.z=.12;bat.add(shaft);
    const grip=new THREE.Mesh(new THREE.CylinderGeometry(.038,.038,.18,8),new THREE.MeshStandardMaterial({color:0x252525}));grip.rotation.x=Math.PI/2;grip.position.z=-.29;bat.add(grip);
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
      const model=gltf.scene;
      model.updateMatrixWorld(true);
      const bounds=new THREE.Box3().setFromObject(model),size=bounds.getSize(new THREE.Vector3());
      const scale=.88/Math.max(size.x,size.y,size.z);
      model.scale.multiplyScalar(scale);
      model.updateMatrixWorld(true);
      const fit=new THREE.Box3().setFromObject(model),center=fit.getCenter(new THREE.Vector3());
      model.position.sub(center);model.position.z+=.16;
      model.traverse(o=>{if(o instanceof THREE.Mesh){o.castShadow=true;o.receiveShadow=true;}});
      const old=this.models.get(index);if(old){old.removeFromParent();this.disposeModel(old);}
      this.models.set(index,model);
      if(this.selected===index)this.showSelected();
    }catch(error){if(!this.disposed)console.warn("Local weapon asset unavailable; immediate mesh retained",error);}
  }

  private showSelected(){
    for(const child of [...this.mount.children])if(child!==this.flash)this.mount.remove(child);
    const model=this.models.get(this.selected);
    if(model)this.mount.add(model);
    if(WEAPONS[this.selected].url)void this.loadModel(this.selected);
    this.renderWheel();
  }

  private renderWheel(){
    this.slot.innerHTML=WEAPONS.map((weapon,i)=>`<div class="gts-weapon-slot ${i===this.selected?"selected":""}"><b>${i+1}</b><span>${weapon.name}</span></div>`).join("");
  }

  private select(index:number){
    this.selected=(index+WEAPONS.length)%WEAPONS.length;
    this.showSelected();this.wheel.classList.add("visible");
    if(this.wheelTimer)clearTimeout(this.wheelTimer);
    this.wheelTimer=window.setTimeout(()=>this.wheel.classList.remove("visible"),1100);
  }

  private onKey=(event:KeyboardEvent)=>{
    if(event.repeat||document.querySelector(".gts-menu.open,.gts-phone.open,.gts-map-panel.open,.gts-radio.open")||event.target instanceof HTMLInputElement||event.target instanceof HTMLTextAreaElement||event.target instanceof HTMLSelectElement)return;
    const match=/^Digit([1-8])$/.exec(event.code);
    if(match)this.select(Number(match[1])-1);
  };

  private onWheel=(event:WheelEvent)=>{
    if(event.target instanceof HTMLInputElement||event.target instanceof HTMLSelectElement||document.querySelector(".gts-menu.open")||document.querySelector(".gts-radio.open")||document.querySelector(".gts-phone.open")||document.querySelector(".gts-map-panel.open"))return;
    event.preventDefault();this.select(this.selected+(event.deltaY>0?1:-1));
  };

  private onMouse=(event:MouseEvent)=>{
    if(event.button!==0||!this.getPose().onFoot||document.querySelector(".gts-menu.open")||document.querySelector(".gts-phone.open")||document.querySelector(".gts-map-panel.open")||document.querySelector(".gts-radio.open"))return;
    this.held=true;this.fire();
  };
  private releaseFire=()=>{this.held=false;};

  private sound(_index:number){
    this.synthSound();
  }

  private synthSound(){
    try{
      this.audio??=new AudioContext();if(this.audio.state==="suspended")void this.audio.resume();
      const ctx=this.audio,now=ctx.currentTime;
      const buffer=ctx.createBuffer(1,Math.floor(ctx.sampleRate*.16),ctx.sampleRate),data=buffer.getChannelData(0);
      for(let i=0;i<data.length;i++)data[i]=(Math.random()*2-1)*Math.pow(1-i/data.length,3);
      const noise=ctx.createBufferSource();noise.buffer=buffer;
      const filter=ctx.createBiquadFilter();filter.type="lowpass";filter.frequency.value=1500;
      const gain=ctx.createGain();gain.gain.setValueAtTime(.42,now);gain.gain.exponentialRampToValueAtTime(.001,now+.14);
      noise.connect(filter).connect(gain).connect(ctx.destination);noise.start(now);
      const thump=ctx.createOscillator(),low=ctx.createGain();thump.frequency.setValueAtTime(105,now);thump.frequency.exponentialRampToValueAtTime(38,now+.1);
      low.gain.setValueAtTime(.22,now);low.gain.exponentialRampToValueAtTime(.001,now+.11);thump.connect(low).connect(ctx.destination);thump.start(now);thump.stop(now+.12);
    }catch{}
  }
  private fire(){
    if(this.cooldown>0)return;
    const pose=this.syncPose();
    if(!pose.onFoot)return;
    const weapon=WEAPONS[this.selected];this.cooldown=weapon.rate;
    if(weapon.kind==="firearm"){this.sound(this.selected);this.flash.intensity=3.5;this.recoil=Math.min(.16,this.recoil+.045); }
    // Aim from the camera, resolve from the hand: a visible target around a wall is not a clear muzzle.
    const origin=pose.origin.clone();
    const targets:THREE.Object3D[]=[],blockers:THREE.Object3D[]=[];
    this.scene.updateMatrixWorld(true);
    this.scene.traverseVisible(object=>{
      if(!(object instanceof THREE.Mesh))return;
      let actor=false;
      for(let parent:THREE.Object3D|null=object;parent;parent=parent.parent){
        if(parent===pose.actor||parent===this.mount)return;
        if(parent.userData.shotActor)actor=true;
      }
      targets.push(object);if(!actor)blockers.push(object);
    });
    let direction=pose.direction.clone().normalize();
    if(weapon.kind==='firearm'&&pose.aimOrigin&&pose.aimDirection){
      this.raycaster.set(pose.aimOrigin,pose.aimDirection);this.raycaster.far=weapon.range;
      const hit=this.raycaster.intersectObjects(targets,false)[0];
      const aim=hit?.point??pose.aimOrigin.clone().addScaledVector(pose.aimDirection,weapon.range);
      direction=aim.clone().sub(origin).normalize();
    }
    this.raycaster.set(origin,direction);this.raycaster.far=weapon.range;
    const wall=this.raycaster.intersectObjects(blockers,false)[0];
    const effectiveRange=Math.min(weapon.range,wall?.distance??weapon.range);
    const result=this.onShot(origin,direction,effectiveRange,weapon.kind,weapon.damage);
    const hits=typeof result==='number'?result:result.hits;
    if(hits>0)this.hitTime=.13;
    const distance=typeof result==='number'?effectiveRange:Math.min(effectiveRange,result.distance);
    const end=origin.clone().addScaledVector(direction,distance);
    this.mount.userData.lastShot={origin:origin.clone(),direction:direction.clone(),distance,hits};
    const geometry=new THREE.BufferGeometry().setFromPoints([origin,end]);
    const material=new THREE.LineBasicMaterial({color:weapon.kind==="melee"?0xe8c66e:0xffdca1,transparent:true,opacity:.85});
    const line=new THREE.Line(geometry,material);this.scene.add(line);this.tracers.push({line,life:.075});
  }

  private syncPose(){
    const pose=this.getPose();
    const facing=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,0,1),pose.direction.clone().normalize());
    if(pose.onFoot&&pose.hand){
      if(this.mount.parent!==pose.hand)pose.hand.add(this.mount);
      const handWorld=new THREE.Quaternion();pose.hand.getWorldQuaternion(handWorld);
      this.mount.position.set(0,0,0);
      this.mount.quaternion.copy(handWorld.invert().multiply(facing));
      this.mount.visible=true;
    }else{
      if(this.mount.parent!==this.scene)this.scene.add(this.mount);
      this.mount.position.copy(pose.origin);
      this.mount.quaternion.copy(facing);
      this.mount.visible=pose.onFoot;
    }
    this.mount.rotateX(-this.recoil);
    this.mount.updateMatrixWorld(true);
    this.mount.userData.mode=pose.onFoot?'foot':'vehicle';
    return pose;
  }

  update(dt:number){
    const pose=this.syncPose();
    this.cooldown=Math.max(0,this.cooldown-dt);this.flash.intensity=Math.max(0,this.flash.intensity-dt*30);
    const touch=consumeTouchWeaponInput(touchInput,pose.onFoot);
    const blocked=!!document.querySelector(".gts-menu.open,.gts-phone.open,.gts-map-panel.open,.gts-radio.open");
    if(touch.selectDelta&&!blocked)this.select(this.selected+touch.selectDelta);
    this.recoil*=Math.exp(-Math.max(0,dt)*18);this.hitTime=Math.max(0,this.hitTime-dt);
    this.reticle.style.display=pose.onFoot&&!blocked?"block":"none";this.reticle.style.color=this.hitTime>0?"#ffab78":"white";
    this.mount.visible=pose.onFoot&&!blocked;
    if(blocked||!pose.onFoot)this.held=false;
    if((touch.fire||this.held)&&!blocked)this.fire();
    for(let i=this.tracers.length-1;i>=0;i--){const item=this.tracers[i];item.life-=dt;if(item.life<=0){this.scene.remove(item.line);item.line.geometry.dispose();(item.line.material as THREE.Material).dispose();this.tracers.splice(i,1);}}
  }

  private disposeModel(root:THREE.Object3D){
    const geometries=new Set<THREE.BufferGeometry>(),materials=new Set<THREE.Material>(),textures=new Set<THREE.Texture>();
    root.traverse(o=>{if(o instanceof THREE.Mesh){geometries.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])materials.add(m);}});
    for(const g of geometries)g.dispose();
    for(const m of materials){for(const value of Object.values(m))if(value instanceof THREE.Texture)textures.add(value);m.dispose();}
    for(const texture of textures)texture.dispose();
  }

  destroy(){
    this.disposed=true;
    if(this.wheelTimer)clearTimeout(this.wheelTimer);
    for(const player of this.soundPlayers.values())player.pause();
    this.soundPlayers.clear();void this.audio?.close().catch(()=>{});
    const resources=new THREE.Group();for(const model of this.models.values())resources.add(model);this.disposeModel(resources);this.models.clear();
    removeEventListener("keydown",this.onKey);removeEventListener("mousedown",this.onMouse);removeEventListener("mouseup",this.releaseFire);removeEventListener("blur",this.releaseFire);removeEventListener("wheel",this.onWheel);
    this.mount.removeFromParent();this.wheel.remove();this.reticle.remove();
    for(const item of this.tracers){this.scene.remove(item.line);item.line.geometry.dispose();(item.line.material as THREE.Material).dispose();}
    this.tracers=[];
  }
}
