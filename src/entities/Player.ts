import {damageVehicle} from '../game/vehicle-damage.js';
import {HERO_APPEARANCE,HERO_OUTFITS,appearanceSelection} from '../game/appearance-profile.js';
import {weaponFrame} from "../render/WeaponGrip";
import {stepLightTransport} from "../game/light-transport.js";
import {makeLightVehicle,updateLightVehicle,poseRider,disposeLightVehicle,type LightSlot} from "../render/LightVehicles";
import {CharacterFall} from "../render/CharacterFall";
import {applyCombatPose,solveArm,type CombatPoseState} from "../render/CombatPose";
import * as THREE from "three";
import { CharacterVisual } from "./CharacterVisual";
import { footVelocity, smoothAngle } from "./foot-motion.js";
import { FOOT_RADIUS, blocksFootWithObstacle, blocksFootWithBuilding, footVehicleContact } from "./foot-collision.js";
import { touchInput, resetTouchInput } from "../input/TouchControls";
import { makeCar } from "../lux/render/car.js";
import { groundAt } from "../lux/world/ground.js";
import { createCar, stepCar,roadUnder } from "../lux/game/car.js";
import { stepSuspension } from "../lux/game/suspension.js";
import {surfaceHeight} from "../lux/world/terrain.js";
import { stepVertical } from "../lux/game/vertical.js";
import { createCarVisual, updateCarVisual } from "../lux/game/carvisual.js";
import { createChaseCamera, updateChase, resetChase, createBirdCamera, updateBird, zoomBird, restoreUp } from "../lux/game/camera.js";
import type { WorldPosition } from "../types";

type DrivingInput = { throttle: number; steer: number; handbrake: boolean };
type CollisionWorld = {
  bounds: { minX: number; minY: number; maxX: number; maxY: number };
  grid: unknown;
  obstacles: unknown;
  roadGrid?: unknown;
};

const scratch: unknown[] = [];
const toMapHeading = (threeYaw: number) => threeYaw - Math.PI / 2;

export class Player {
  readonly position: WorldPosition = { x: 0, y: 0, z: 0 };
  readonly object: THREE.Group;
  readonly transportRoot=new THREE.Group();
  readonly lightVehicles:LightSlot[]=[makeLightVehicle('bicycle'),makeLightVehicle('scooter')];
  private riding:LightSlot|null=null;
  private parkedCar:any=null;
  private transportPlaced=false;
  get transportKind(){return this.riding?.kind??null;}
  get nearTransport(){return this.onFoot&&this.lightVehicles.some(s=>s.root.visible&&Math.hypot(s.state.x-this.footX,s.state.y-this.footY)<2.8);}
  onUse:()=>boolean=()=>false;
  private indoorSpace:{walk:(x:number,z:number)=>boolean;save:any}|null=null;
  private manualDoor=0;private doorAmount=0;
  private doorTransition:{time:number;committed:boolean;exiting:boolean;from:number[];to:number[]}|null=null;
  get isInside(){return !!this.indoorSpace;}
  get isTransferringVehicle(){return !!this.doorTransition;}
  enterInterior(walk:(x:number,z:number)=>boolean,save:any){this.indoorSpace={walk,save};this.clearInput();this.loadCharacter();}
  moveInside(x:number,z:number,heading:number){this.footX=x;this.footY=-z;this.footHeading=heading;this.footCameraYaw=this.footCameraOrbitOffset=heading;this.footCameraReady=false;this.clearInput();this.updatePresentation(0);}
  leaveInterior(){const save=this.indoorSpace?.save;this.indoorSpace=null;if(save){this.restoreSaveState(save);this.updatePresentation(0);}}
  private footGroundAt(x:number,y:number){return this.indoorSpace?0:groundAt(x,y);}
  private camera: THREE.PerspectiveCamera;
  private simulation: any = createCar(0, 0, 0);
  private world: CollisionWorld | null = null;
  private movingVehicleGroups: Array<() => readonly any[]> = [];
  private chase: any;
  private bird: any;
  private cameraMode: "chase" | "bird" = "chase";
  readonly pedestrian = new THREE.Group();
  private onFoot = false;
  private footX = 0;
  private footY = 0;
  private footHeading = 0;
  private footCameraDistance = 5.2;
  private footCameraActualDistance = 5.2;
  private footCameraOrbitOffset = 0; // absolute camera yaw, independent of character facing
  private footCameraYaw = 0;
  private footVX = 0;
  private footVY = 0;
  private characterVisual: CharacterVisual;
  private characterLoad: Promise<void> | null = null;
  private vehicleAssetLoad:Promise<void>|null=null;
  async prepareAssets(){this.loadCharacter();await Promise.all([this.characterLoad,this.vehicleAssetLoad]);if(!this.characterVisual.ready||!this.object.userData.importedVehicle)throw new Error("Не удалось загрузить модель героя или автомобиля. Повторите запуск.");}
  private footCameraPitch = 0.24;
  private footCameraReady = false;
  private footCameraDragging = false;
  private footPointerId: number | null = null;
  private lastPointer = { x: 0, y: 0 };
  private footLookTarget = new THREE.Vector3();
  private footCameraTarget = new THREE.Vector3();
  private footLookDesired = new THREE.Vector3();
  private walkPhase = 0;
  private canvas: HTMLCanvasElement;
  private visual: any;
  private keys = new Set<string>();
  private sensitivity = 1;
  private disposed = false;
  private fall=new CharacterFall();
  dead=false;stamina=100;
  onDamage:(amount:number,cause:string,direction:THREE.Vector3)=>void=()=>{};
  die(direction=new THREE.Vector3(0,0,1)){
    if(this.dead)return;
    this.cancelDoor();
    if(this.riding)this.leaveLightVehicle(true);
    this.dead=true;this.clearInput();
    if(!this.onFoot){this.onFoot=true;this.footX=this.simulation.x;this.footY=this.simulation.y-2.2;this.footHeading=this.simulation.heading;this.loadCharacter();}
    this.fall.start(this.footX,-this.footY,Math.PI/2+this.footHeading,direction);this.footCameraReady=false;
  }
  revive(){this.dead=false;this.fall.reset(this.pedestrian);}

  private vehicleAssetStarted = false;
  private combat:CombatPoseState={armed:false,aiming:false,reload:0,reloading:false};
  private baseFov=60;
  setCombatState(state:CombatPoseState){this.combat=state;}
  private phoneVisible = false;
  private phoneProp = new THREE.Group();

  constructor(camera: THREE.PerspectiveCamera, canvas: HTMLCanvasElement) {
    this.camera = camera;this.baseFov=camera.fov;
    this.canvas = canvas;
    this.object = makeCar(0xb72d25);
    for(const slot of this.lightVehicles){slot.root.visible=false;this.transportRoot.add(slot.root);}
    this.visual = createCarVisual(this.object);
    this.buildPedestrian();
    this.characterVisual = new CharacterVisual(this.pedestrian);
    try{this.appearanceChoice=appearanceSelection(JSON.parse(localStorage.getItem('gts-appearance-v1')??'null'));}catch{}
    this.applyAppearance();
    this.buildPhoneProp();
    this.chase = createChaseCamera();
    this.bird = createBirdCamera();

    addEventListener("keydown", this.onKeyDown);
    addEventListener("keyup", this.onKeyUp);
    addEventListener("blur", this.clearKeys);
    addEventListener("wheel", this.onWheel, { passive: false });
    canvas.addEventListener("pointerdown", this.onFootPointerDown);
    canvas.addEventListener("pointermove", this.onFootPointerMove);
    canvas.addEventListener("pointerup", this.onFootPointerUp);
    canvas.addEventListener("pointercancel", this.onFootPointerUp);
    canvas.addEventListener("lostpointercapture", this.onFootPointerUp);
  }

  private onKeyDown = (event: KeyboardEvent) => {
    if(this.dead)return;
    if(event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLSelectElement || document.querySelector('.gts-menu.open,.gts-phone.open,.gts-map-panel.open,.gts-radio.open,.gts-dialogue.open,.gts-inventory.open'))return;
    if(event.code==='KeyH'&&!event.repeat&&!this.indoorSpace&&!this.riding&&this.object.userData.doorRig&&Math.abs(this.simulation.speed??0)<1){if(!this.onFoot||Math.hypot(this.footX-this.simulation.x,this.footY-this.simulation.y)<4)this.manualDoor=1-this.manualDoor;return;}
    if (event.code === "KeyE" && !event.repeat) { if(!this.onUse())this.requestVehicle(); return; }
    if (event.code === "KeyC" && !event.repeat && this.onFoot) { this.footCameraDistance = this.footCameraDistance < 4 ? 5.2 : 3.2; this.footCameraReady = false; return; }
    if (event.code === "KeyC" && !event.repeat && !this.onFoot) {
      this.cameraMode = this.cameraMode === "chase" ? "bird" : "chase";
      if (this.cameraMode === "chase") restoreUp(this.camera);
      resetChase(this.chase);
    }
    this.keys.add(event.code);
    if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.code)) {
      event.preventDefault();
    }
  };

  private buildPedestrian() {
    // A readable, roughly human-proportioned pedestrian assembled from lightweight meshes.
    // The face points along local +Z, matching the character's movement orientation.
    const skin = new THREE.MeshStandardMaterial({ color: 0xc98d68, roughness: 0.88 });
    const skinShadow = new THREE.MeshStandardMaterial({ color: 0x9d624c, roughness: 0.92 });
    const jacket = new THREE.MeshStandardMaterial({ color: 0x315269, roughness: 0.92 });
    const jacketDark = new THREE.MeshStandardMaterial({ color: 0x192f3d, roughness: 0.96 });
    const shirt = new THREE.MeshStandardMaterial({ color: 0xd5d0bd, roughness: 0.95 });
    const pants = new THREE.MeshStandardMaterial({ color: 0x252b34, roughness: 0.96 });
    const shoes = new THREE.MeshStandardMaterial({ color: 0x171b20, roughness: 0.88 });
    const hair = new THREE.MeshStandardMaterial({ color: 0x29211e, roughness: 0.96 });
    const eyeWhite = new THREE.MeshStandardMaterial({ color: 0xf0e9dc, roughness: 0.55 });
    const eyeDark = new THREE.MeshStandardMaterial({ color: 0x34251f, roughness: 0.6 });
    const mouth = new THREE.MeshStandardMaterial({ color: 0x75463d, roughness: 0.9 });

    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.38, 6, 12), jacket);
    torso.position.y = 1.04;
    torso.castShadow = true;
    torso.receiveShadow = true;

    const shirtPanel = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.31, 0.018), shirt);
    shirtPanel.position.set(0, 1.08, 0.218);
    const zipper = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.31, 0.012), jacketDark);
    zipper.position.set(0, 1.08, 0.232);
    const collarLeft = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.07), jacketDark);
    collarLeft.position.set(-0.075, 1.27, 0.14);
    collarLeft.rotation.z = -0.25;
    const collarRight = collarLeft.clone();
    collarRight.position.x = 0.075;
    collarRight.rotation.z = 0.25;

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.085, 0.16, 12), skin);
    neck.position.y = 1.34;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.165, 20, 16), skin);
    head.scale.set(0.93, 1.13, 0.96);
    head.position.set(0, 1.535, 0.015);
    head.castShadow = true;

    const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.17, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), hair);
    hairCap.scale.set(0.98, 1.05, 0.98);
    hairCap.position.set(0, 1.565, -0.005);
    const backHair = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 10), hair);
    backHair.scale.set(0.98, 0.78, 0.62);
    backHair.position.set(0, 1.49, -0.075);

    const leftEar = new THREE.Mesh(new THREE.SphereGeometry(0.043, 10, 8), skin);
    leftEar.scale.set(0.72, 1, 0.7);
    leftEar.position.set(-0.15, 1.53, 0.015);
    const rightEar = leftEar.clone();
    rightEar.position.x = 0.15;

    const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 8), eyeWhite);
    leftEye.scale.set(1, 0.8, 0.5);
    leftEye.position.set(-0.057, 1.56, 0.155);
    const rightEye = leftEye.clone();
    rightEye.position.x = 0.057;
    const leftPupil = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), eyeDark);
    leftPupil.position.set(-0.057, 1.558, 0.17);
    const rightPupil = leftPupil.clone();
    rightPupil.position.x = 0.057;

    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.012, 0.018), hair);
    brow.position.set(-0.057, 1.598, 0.151);
    brow.rotation.z = -0.08;
    const rightBrow = brow.clone();
    rightBrow.position.x = 0.057;
    rightBrow.rotation.z = 0.08;
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 8), skinShadow);
    nose.scale.set(0.75, 0.8, 1.1);
    nose.position.set(0, 1.525, 0.174);
    const mouthLine = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.009, 0.012), mouth);
    mouthLine.position.set(0, 1.475, 0.158);

    const makeLimb = (name: string, side: number, arm: boolean) => {
      const pivot = new THREE.Group();
      pivot.name = name;
      if (arm) {
        pivot.position.set(side * 0.27, 1.235, 0);
        const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.073, 0.34, 5, 10), jacket);
        sleeve.position.y = -0.19;
        sleeve.castShadow = true;
        const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.068, 0.08, 10), jacketDark);
        cuff.position.y = -0.36;
        const hand = new THREE.Mesh(new THREE.SphereGeometry(0.064, 10, 8), skin);
        if (side > 0) hand.name = "hand_r";
        hand.position.y = -0.435;
        pivot.add(sleeve, cuff, hand);
      } else {
        pivot.position.set(side * 0.115, 0.69, 0);
        const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.078, 0.35, 5, 10), pants);
        leg.position.y = -0.245;
        leg.castShadow = true;
        const knee = new THREE.Mesh(new THREE.SphereGeometry(0.078, 10, 8), pants);
        knee.position.y = -0.37;
        const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.105, 0.29), shoes);
        shoe.position.set(0, -0.55, 0.065);
        shoe.castShadow = true;
        const sole = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.025, 0.295), jacketDark);
        sole.position.set(0, -0.607, 0.065);
        pivot.add(leg, knee, shoe, sole);
      }
      return pivot;
    };

    const leftArm = makeLimb("leftArm", -1, true);
    const rightArm = makeLimb("rightArm", 1, true);
    const leftLeg = makeLimb("leftLeg", -1, false);
    const rightLeg = makeLimb("rightLeg", 1, false);
    const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.4, 0.14), jacketDark);
    backpack.position.set(0, 1.06, -0.19);
    backpack.castShadow = true;

    this.pedestrian.add(
      backpack, torso, shirtPanel, zipper, collarLeft, collarRight, neck, head,
      hairCap, backHair, leftEar, rightEar, leftEye, rightEye, leftPupil,
      rightPupil, brow, rightBrow, nose, mouthLine, leftArm, rightArm, leftLeg, rightLeg
    );
    this.pedestrian.visible = false;
  }

  private buildPhoneProp() {
    this.phoneProp.name = "GTS held smartphone";
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(0.083, 0.166, 0.012),
      new THREE.MeshStandardMaterial({ color: 0x171d24, metalness: 0.72, roughness: 0.24 })
    );
    this.phoneProp.add(frame);

    const screenCanvas = document.createElement("canvas");
    screenCanvas.width = 256; screenCanvas.height = 512;
    const ctx = screenCanvas.getContext("2d");
    if (ctx) {
      const sky = ctx.createLinearGradient(0, 0, 256, 512);
      sky.addColorStop(0, "#7ca6b7"); sky.addColorStop(0.5, "#294d64"); sky.addColorStop(1, "#101e31");
      ctx.fillStyle = sky; ctx.fillRect(0, 0, 256, 512);
      ctx.fillStyle = "rgba(255,255,255,.92)"; ctx.textAlign = "center";
      ctx.font = "600 62px Arial"; ctx.fillText("09:41", 128, 155);
      ctx.font = "600 20px Arial"; ctx.fillText("СОЧИ", 128, 194);
      ctx.fillStyle = "rgba(255,255,255,.25)";
      for (let i = 0; i < 4; i++) {
        ctx.beginPath(); ctx.roundRect(24 + i * 58, 400, 44, 44, 12); ctx.fill();
      }
    }
    const texture = new THREE.CanvasTexture(screenCanvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.074, 0.151),
      new THREE.MeshBasicMaterial({ map: texture, toneMapped: false })
    );
    screen.position.z = 0.0065;
    this.phoneProp.add(screen);
    const speaker = new THREE.Mesh(
      new THREE.BoxGeometry(0.018, 0.0016, 0.0008),
      new THREE.MeshStandardMaterial({ color: 0x64717b, metalness: 0.5, roughness: 0.4 })
    );
    speaker.position.set(0, 0.073, 0.0067);
    this.phoneProp.add(speaker);
    this.phoneProp.visible = false;
  }

  setPhoneVisible(visible: boolean) {
    if(visible!==this.phoneVisible)this.clearInput();
    this.phoneVisible = visible;
    this.syncPhoneProp();
  }

  private syncPhoneProp() {
    if (!this.phoneVisible || !this.onFoot || !this.pedestrian.visible) {
      this.phoneProp.visible = false;
      this.phoneProp.removeFromParent();
      return;
    }
    const hand = this.pedestrian.getObjectByName("hand_r");
    if (!hand) return;
    if (this.phoneProp.parent !== hand) hand.add(this.phoneProp);

    const handWorld = new THREE.Quaternion();
    const actorWorld = new THREE.Quaternion();
    hand.getWorldQuaternion(handWorld);
    this.pedestrian.getWorldQuaternion(actorWorld);
    const screenFacing = actorWorld.clone().multiply(
      new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.18, 0, 0))
    );
    this.phoneProp.position.set(0, 0.025, 0.035);
    this.phoneProp.quaternion.copy(handWorld.invert().multiply(screenFacing));
    this.phoneProp.visible = true;
  }

  private findVehicleExit(){
    const {x,y,heading:h}=this.simulation,c=Math.cos(h),sn=Math.sin(h);
    // Prefer the driver's side; try the opposite side and rear if a wall/traffic blocks it.
    for(const [along,side]of [[-.5,-2.1],[-.5,2.1],[-1.4,-2.4],[-1.4,2.4],[-3.4,0]]){
      const px=x+c*along-sn*side,py=y+sn*along+c*side;
      if(this.canWalk(px,py)&&Math.abs(groundAt(px,py)-(this.simulation.elevation??0))<1.1)return [px,py];
    }
    return undefined;
  }
  private requestVehicle(){
    if(this.doorTransition||this.dead)return;
    if(this.riding||this.nearTransport||!this.object.userData.doorRig){this.toggleVehicle();return;}
    if(Math.abs(this.simulation.speed??0)>1)return;
    if(this.onFoot&&Math.hypot(this.footX-this.simulation.x,this.footY-this.simulation.y)>5.5)return;
    const exiting=!this.onFoot,exit=exiting?this.findVehicleExit():undefined;
    if(exiting&&!exit)return; // Never start an opening sequence that cannot complete safely.
    const h=this.simulation.heading,seat=[this.simulation.x-Math.cos(h)*.35+Math.sin(h)*.35,this.simulation.y-Math.sin(h)*.35-Math.cos(h)*.35];
    this.loadCharacter();this.clearInput();
    this.doorTransition={time:0,committed:false,exiting,from:exiting?seat:[this.footX,this.footY],to:exiting?exit!:seat};
  }
  private cancelDoor(){this.doorTransition=null;this.manualDoor=0;this.doorAmount=0;this.object.userData.doorRig?.set(0);}
  private toggleVehicle(plannedExit?:number[]) {
    if(this.dead)return;
    if(this.riding){this.leaveLightVehicle();return;}
    if(this.onFoot){
      const nearest=this.lightVehicles.filter(s=>s.root.visible).sort((a,b)=>Math.hypot(a.state.x-this.footX,a.state.y-this.footY)-Math.hypot(b.state.x-this.footX,b.state.y-this.footY))[0];
      if(nearest&&Math.hypot(nearest.state.x-this.footX,nearest.state.y-this.footY)<2.8&&Math.hypot(nearest.state.x-this.footX,nearest.state.y-this.footY)<Math.hypot(this.simulation.x-this.footX,this.simulation.y-this.footY)){
        this.parkedCar={...this.simulation};this.riding=nearest;
        for(const key of Object.keys(this.simulation))delete this.simulation[key];
        Object.assign(this.simulation,createCar(nearest.state.x,nearest.state.y,nearest.state.heading),nearest.state,{speed:0,vx:0,vy:0,parkedVehicle:this.parkedCar});
        this.onFoot=false;this.loadCharacter();this.clearInput();resetChase(this.chase);this.publishMode();return;
      }
    }
    if (!this.onFoot) {
      const exit = plannedExit??this.findVehicleExit();
      if (!exit) return;
      this.onFoot = true;
      this.footX = exit[0];
      this.footY = exit[1];
      this.footHeading = this.simulation.heading;
      this.footCameraOrbitOffset = this.footHeading;
      this.footCameraYaw = this.footHeading;
      this.footVX = this.footVY = 0;
      this.loadCharacter();
      this.footCameraPitch = 0.24;
      this.footCameraActualDistance = this.footCameraDistance;
      this.footCameraDragging = false;
      this.keys.clear();
      this.footCameraReady = false;
    } else {
      const distance = Math.hypot(this.footX - this.simulation.x, this.footY - this.simulation.y);
      if (distance > 5.5) return;
      this.onFoot = false;
      this.keys.clear();
      resetChase(this.chase);
    }
    window.dispatchEvent(new CustomEvent("gts-player-mode", { detail: { mode: this.onFoot ? "foot" : "vehicle" } }));
  }

  private publishMode(){window.dispatchEvent(new CustomEvent('gts-player-mode',{detail:{mode:this.onFoot?'foot':'vehicle'}}));}
  private leaveLightVehicle(force=false){
    if(!this.riding)return false;
    const state=this.simulation,h=state.heading;
    const exits=[-1.25,1.25,2].map(d=>[state.x-Math.sin(h)*d,state.y+Math.cos(h)*d]);
    const exit=exits.find(([x,y])=>this.canWalk(x,y));if(!exit&&!force)return false;
    Object.assign(this.riding.state,state,{speed:0,vx:0,vy:0,parkedVehicle:undefined});updateLightVehicle(this.riding);
    this.footX=exit?.[0]??state.x;this.footY=exit?.[1]??state.y;this.footHeading=h;
    for(const key of Object.keys(this.simulation))delete this.simulation[key];
    Object.assign(this.simulation,this.parkedCar);this.parkedCar=null;this.riding=null;this.onFoot=true;this.clearInput();this.footCameraYaw=this.footCameraOrbitOffset=h;this.footCameraReady=false;this.publishMode();return true;
  }
  private placeTransport(x:number,y:number,heading:number){
    if(this.transportPlaced||!this.world)return;this.transportPlaced=true;
    for(let i=0;i<this.lightVehicles.length;i++){
      const slot=this.lightVehicles[i];let placed=false;
      for(let r=5+i*3;r<=30&&!placed;r+=2)for(let a=0;a<16;a++){
        const px=x+Math.cos(a*Math.PI/8)*r,py=y+Math.sin(a*Math.PI/8)*r;
        if(!this.canWalk(px,py)||(this.world as any).onRoad?.(px,py,1)||this.lightVehicles.some(s=>s.root.visible&&Math.hypot(px-s.state.x,py-s.state.y)<2.5))continue;
        Object.assign(slot.state,{x:px,y:py,heading,elevation:groundAt(px,py),speed:0,distance:0});updateLightVehicle(slot);slot.root.visible=true;placed=true;break;
      }
    }
  }

  get sprinting(){return this.onFoot&&!this.dead&&Math.hypot(this.footVX,this.footVY)>3.2;}

  get isOnFoot() { return this.onFoot; }

  canStandAt(x:number,y:number){return this.canWalkStatic(x,y);}

  private canWalkStatic(x: number, y: number) {
    if(this.indoorSpace)return this.indoorSpace.walk(x,-y);
    if (!this.world) return false;
    const w = this.world as any;
    if (w.isWater?.(x, y)) return false;
    const elevation = groundAt(x, y);
    const obstacles = w.obstacles?.near?.(x, y, 1.8, []) ?? [];
    for (const obstacle of obstacles) {
      const base = obstacle.ref?.y ?? groundAt(obstacle.x, obstacle.y);
      if (blocksFootWithObstacle(x, y, elevation, obstacle, base)) return false;
    }
    const near = w.grid?.near?.(x, y, FOOT_RADIUS + 0.2, scratch) ?? [];
    for (const building of near) {
      if (blocksFootWithBuilding(x, y, building.pts, FOOT_RADIUS)) return false;
    }
    return true;
  }

  private canWalk(x: number, y: number) {
    if(this.indoorSpace)return this.indoorSpace.walk(x,-y);
    if (!this.canWalkStatic(x, y)) return false;
    const elevation = groundAt(x, y);
    for (const group of this.movingVehicleGroups) {
      for (const vehicle of group()) {
        if (footVehicleContact(x, y, elevation, vehicle, groundAt)) return false;
      }
    }
    return true;
  }

  /** Keep moving traffic and police hulls from passing through a stationary foot player. */
  resolveMovingVehicleContacts() {
    if (!this.onFoot || !this.world || this.dead||this.indoorSpace) return;
    for (let pass = 0; pass < 2; pass++) {
      let moved = false;
      const elevation = groundAt(this.footX, this.footY);
      for (const group of this.movingVehicleGroups) {
        for (const vehicle of group()) {
          const contact = footVehicleContact(this.footX, this.footY, elevation, vehicle, groundAt);
          if (!contact) continue;
          const source=vehicle.car??vehicle,velocity=Math.hypot(source.vx??source.ovx??0,source.vy??source.ovy??0,source.cruise??0);
          if(velocity>2)this.onDamage(Math.max(0,(velocity-2)*7),'Наезд',new THREE.Vector3(-contact.nx,0,contact.ny));
          if(this.dead)return;
          const correction = contact.depth + 0.025;
          const nextX = this.footX + contact.nx * correction;
          const nextY = this.footY + contact.ny * correction;
          // A moving car must not shove the player through a wall, tree or the shoreline.
          if (!this.canWalkStatic(nextX, nextY)) {
            this.footVX = this.footVY = 0;
            continue;
          }
          this.footX = nextX;
          this.footY = nextY;
          const into = this.footVX * contact.nx + this.footVY * contact.ny;
          if (into < 0) {
            this.footVX -= contact.nx * into;
            this.footVY -= contact.ny * into;
          }
          moved = true;
        }
      }
      if (!moved) break;
    }
  }

  private appearanceChoice={outfit:0,hair:0};
  private applyAppearance(){this.characterVisual.setAppearance({...HERO_APPEARANCE,...HERO_OUTFITS[this.appearanceChoice.outfit],hairstyle:this.appearanceChoice.hair===3?-1:this.appearanceChoice.hair});}
  setOutfit(index:number){if(!Number.isInteger(index)||index<0||index>=4)return;this.appearanceChoice.outfit=index;this.applyAppearance();try{localStorage.setItem('gts-appearance-v1',JSON.stringify(this.appearanceChoice));}catch{}}
  get appearanceLabel(){return `${HERO_OUTFITS[this.appearanceChoice.outfit].label} · причёска ${this.appearanceChoice.hair+1}`;}
  cycleAppearance(kind:'outfit'|'hair'){
    this.appearanceChoice[kind]=(this.appearanceChoice[kind]+1)%4;this.applyAppearance();
    try{localStorage.setItem('gts-appearance-v1',JSON.stringify(this.appearanceChoice));}catch{}
    return this.appearanceLabel;
  }

  private loadCharacter() {
    if(this.characterLoad)return;
    this.characterLoad=this.characterVisual.load().catch(error=>{console.warn("Detailed player unavailable; retaining fallback",error);this.characterLoad=null;});
  }

  private updateOnFoot(dt: number) {
    dt=Math.max(0,Math.min(dt,.05));
    const forward=touchInput.y+Number(this.keys.has("KeyW")||this.keys.has("ArrowUp"))-Number(this.keys.has("KeyS")||this.keys.has("ArrowDown"));
    const side=touchInput.x+Number(this.keys.has("KeyD")||this.keys.has("ArrowRight"))-Number(this.keys.has("KeyA")||this.keys.has("ArrowLeft"));
    const speed=this.stamina>5&&(this.keys.has("ShiftLeft")||this.keys.has("ShiftRight")||touchInput.handbrake)?5:2.7;
    const velocity=footVelocity(this.footVX,this.footVY,forward,side,this.footCameraYaw,speed,dt);
    this.footVX=velocity.x;this.footVY=velocity.y;
    const dx=this.footVX*dt,dy=this.footVY*dt;
    const beforeX=this.footX,beforeY=this.footY;
    if(this.canWalk(this.footX+dx,this.footY))this.footX+=dx;else this.footVX=0;
    if(this.canWalk(this.footX,this.footY+dy))this.footY+=dy;else this.footVY=0;
    const actualX=this.footX-beforeX,actualY=this.footY-beforeY;
    if(Math.hypot(actualX,actualY)>.0001){this.footHeading=smoothAngle(this.footHeading,Math.atan2(actualY,actualX),10,dt);this.walkPhase+=dt*(speed>3?11:7);}
  }

  private updateFootCamera(dt: number) {
    this.footCameraYaw=smoothAngle(this.footCameraYaw,this.footCameraOrbitOffset,14,dt);
    const yaw = this.footCameraYaw;
    let safeDistance = this.footCameraDistance;
    let camX = this.footX - Math.cos(yaw) * safeDistance;
    let camY = this.footY - Math.sin(yaw) * safeDistance;
    const minDistance=this.indoorSpace?.18:1.6;
    if(this.indoorSpace){for(let d=.18;d<safeDistance;d+=.12)if(!this.canWalk(this.footX-Math.cos(yaw)*d,this.footY-Math.sin(yaw)*d)){safeDistance=Math.max(.18,d-.14);break;}}
    camX=this.footX-Math.cos(yaw)*safeDistance;camY=this.footY-Math.sin(yaw)*safeDistance;
    while (safeDistance > minDistance && !this.canWalk(camX, camY)) {
      safeDistance = Math.max(minDistance, safeDistance - 0.45);
      camX = this.footX - Math.cos(yaw) * safeDistance;
      camY = this.footY - Math.sin(yaw) * safeDistance;
    }

    const distanceEase = 1 - Math.exp(-12 * dt);
    if (!this.footCameraReady || safeDistance<this.footCameraActualDistance) this.footCameraActualDistance = safeDistance;
    else this.footCameraActualDistance += (safeDistance - this.footCameraActualDistance) * distanceEase;

    // Apply the eased collision distance before computing camera height and terrain support.
    const cameraX = this.footX - Math.cos(yaw) * this.footCameraActualDistance;
    const cameraY = this.footY - Math.sin(yaw) * this.footCameraActualDistance;
    const ground = this.footGroundAt(cameraX, cameraY);
    this.footCameraTarget.set(
      cameraX,
      this.indoorSpace?THREE.MathUtils.clamp(1.4+this.footCameraActualDistance*Math.tan(this.footCameraPitch),.65,2.15):Math.max(ground+.35,this.footGroundAt(this.footX,this.footY) + 1.15 + this.footCameraActualDistance * Math.tan(this.footCameraPitch)),
      -cameraY
    );
    this.footLookDesired.set(
      this.footX + Math.cos(yaw) * 1.15,
      this.footGroundAt(this.footX, this.footY) + 1.12,
      -(this.footY + Math.sin(yaw) * 1.15)
    );
    const positionEase = 1 - Math.exp(-10 * dt);
    const targetEase = 1 - Math.exp(-13 * dt);

    if (!this.footCameraReady) {
      this.camera.position.copy(this.footCameraTarget);
      this.footLookTarget.copy(this.footLookDesired);
      this.footCameraReady = true;
    } else {
      if(this.indoorSpace)this.camera.position.copy(this.footCameraTarget);else this.camera.position.lerp(this.footCameraTarget, positionEase);
      this.footLookTarget.lerp(this.footLookDesired, targetEase);
    }

    // Smooth both the camera position and its look target. Updating only one caused the
    // violent yaw jitter when the pedestrian changed direction or crossed uneven terrain.
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(this.footLookTarget);
  }

  private onFootPointerDown = (event: PointerEvent) => {
    if (!this.onFoot || this.footPointerId !== null || (event.pointerType === "mouse" && event.button !== 0)) return;
    this.footPointerId = event.pointerId;
    this.footCameraDragging = true;
    this.lastPointer.x = event.clientX;
    this.lastPointer.y = event.clientY;
    event.preventDefault();
    try { this.canvas.setPointerCapture(event.pointerId); } catch { /* Capture may be unavailable in older browsers. */ }
  };

  private onFootPointerMove = (event: PointerEvent) => {
    if (!this.onFoot || !this.footCameraDragging || this.footPointerId !== event.pointerId) return;
    const dx = event.clientX - this.lastPointer.x;
    const dy = event.clientY - this.lastPointer.y;
    this.lastPointer.x = event.clientX;
    this.lastPointer.y = event.clientY;
    this.footCameraOrbitOffset -= THREE.MathUtils.clamp(dx,-100,100) * 0.002 * this.sensitivity;
    this.footCameraPitch = THREE.MathUtils.clamp(this.footCameraPitch + THREE.MathUtils.clamp(dy,-100,100) * 0.0018 * this.sensitivity, 0.08, 0.56);
    event.preventDefault();
  };

  private onFootPointerUp = (event: PointerEvent) => {
    if(this.footPointerId!==event.pointerId)return;
    this.footPointerId=null;
    this.footCameraDragging = false;
    try {
      if (this.canvas.hasPointerCapture(event.pointerId)) this.canvas.releasePointerCapture(event.pointerId);
    } catch { /* Pointer capture may already have been released by the browser. */ }
  };

  private onKeyUp = (event: KeyboardEvent) => {
    this.keys.delete(event.code);
  };

  private clearKeys = () => {
    this.footVX=this.footVY=0;
    this.footPointerId=null;
    this.keys.clear();
    this.footCameraDragging = false;
  };

  private onWheel = (event: WheelEvent) => {
    if (this.cameraMode !== "bird" || !event.ctrlKey) return;
    event.preventDefault();
    zoomBird(this.bird, event.deltaY > 0 ? 1.12 : 1 / 1.12);
  };

  setSensitivity(value: number) { this.sensitivity = Math.min(2, Math.max(0.5, value)); }

  setWorld(world: CollisionWorld) {
    this.world = world;
    if(!this.vehicleAssetStarted){
      this.vehicleAssetStarted=true;
      this.vehicleAssetLoad=import('../render/VehicleAsset').then(({installVehicleAsset})=>installVehicleAsset(this.object,()=>this.disposed)).catch(error=>console.warn('Detailed car unavailable; keeping procedural model',error));
    }
  }

  setMovingVehicleGroups(groups: Array<() => readonly any[]>) {
    this.movingVehicleGroups = groups;
  }

  setSpawn(x: number, threeZ: number, threeYaw: number) {
    this.cancelDoor();
    this.leaveLightVehicle(true);
    this.revive();
    this.onFoot = false; this.pedestrian.visible = false; this.object.visible = true;
    const mapY = -threeZ;
    delete this.simulation.suspensionState;delete this.simulation.wheelLoads;delete this.simulation.wheelOffsets;
    Object.assign(this.simulation, createCar(x, mapY, toMapHeading(threeYaw)));
    this.simulation.elevation = undefined;
    this.simulation.airborne = false;
    this.simulation.verticalVelocity = 0;
    stepVertical(this.simulation, 0);
    this.syncPosition();
    this.placeTransport(x,mapY,this.simulation.heading);
    resetChase(this.chase);
  }

  clearInput() { this.keys.clear(); resetTouchInput(); this.footVX=this.footVY=0; this.footCameraDragging=false; this.footPointerId=null; }

  saveState() {
    if(this.indoorSpace)return structuredClone(this.indoorSpace.save);
    if(this.riding)return {mode:'foot',footX:this.simulation.x,footY:this.simulation.y,footHeading:this.simulation.heading,vehicle:{x:this.parkedCar.x,y:this.parkedCar.y,heading:this.parkedCar.heading,speed:0,elevation:this.parkedCar.elevation}};
    return this.onFoot
      ? { mode: "foot", footX: this.footX, footY: this.footY, footHeading: this.footHeading, vehicle: { x: this.simulation.x, y: this.simulation.y, heading: this.simulation.heading, speed: this.simulation.speed, elevation:this.simulation.elevation } }
      : { mode: "vehicle", vehicle: { x: this.simulation.x, y: this.simulation.y, heading: this.simulation.heading, speed: this.simulation.speed, elevation:this.simulation.elevation } };
  }

  restoreSaveState(value: any) {
    this.cancelDoor();
    this.leaveLightVehicle(true);
    this.revive();
    if (!value || !value.vehicle || ![value.vehicle.x,value.vehicle.y,value.vehicle.heading].every(Number.isFinite)) throw new Error("Позиция в сохранении некорректна.");
    const v=value.vehicle;
    delete this.simulation.suspensionState;delete this.simulation.wheelLoads;delete this.simulation.wheelOffsets;
    Object.assign(this.simulation, createCar(v.x,v.y,v.heading));
    if (Number.isFinite(v.speed)) this.simulation.speed=v.speed;
    // Save files do not store a live suspension. Re-seat before the FIRST frame,
    // especially in foot mode where driving physics does not run at all.
    this.simulation.elevation=surfaceHeight(v.x,-v.y,Number.isFinite(v.elevation)?v.elevation:undefined);
    this.simulation.airborne=false; this.simulation.verticalVelocity=0;
    if (value.mode==="foot" && Number.isFinite(value.footX) && Number.isFinite(value.footY)) {
      this.onFoot=true; this.footX=value.footX; this.footY=value.footY; this.footHeading=Number.isFinite(value.footHeading)?value.footHeading:v.heading; this.footCameraOrbitOffset=this.footCameraYaw=this.footHeading;this.footVX=this.footVY=0;this.loadCharacter(); this.footCameraReady=false;
    } else { this.onFoot=false; }
    this.syncPosition(); this.resetPresentationAfterLoad();
  }

  private resetPresentationAfterLoad() { delete this.simulation.suspensionState;delete this.simulation.wheelLoads;delete this.simulation.wheelOffsets; this.object.visible=true; this.pedestrian.visible=this.onFoot; resetChase(this.chase); }

  get state() {
    return this.simulation;
  }

  getWeaponPose() {
    const actor=this.onFoot?this.pedestrian:this.object;
    actor.updateWorldMatrix(true,true);
    const origin=new THREE.Vector3();
    let hand:THREE.Object3D|undefined;
    if(this.onFoot){
      hand=this.pedestrian.getObjectByName('hand_r')??undefined;
      if(hand)hand.getWorldPosition(origin);
      else origin.set(.25,1.15,.35).applyMatrix4(actor.matrixWorld);
    }else origin.set(0,1.32,1.42).applyMatrix4(actor.matrixWorld);
    const direction=this.onFoot
      ? new THREE.Vector3(Math.cos(this.footHeading),0,-Math.sin(this.footHeading))
      : new THREE.Vector3(0,0,1).applyQuaternion(this.object.quaternion).normalize();
    if(this.onFoot&&this.combat.weaponIndex===1)origin.add(new THREE.Vector3(0,0,.075).applyQuaternion(actor.getWorldQuaternion(new THREE.Quaternion())));
    let gripQuaternion:THREE.Quaternion|undefined;
    if(this.onFoot&&(this.combat.weaponIndex??(this.combat.armed?5:0))>=2){
      const frame=weaponFrame(actor,this.combat.weaponIndex??5,this.combat.reloading?Math.sin(this.combat.reload*Math.PI):0,this.combat.attack??0,this.combat.aiming?this.camera.getWorldDirection(new THREE.Vector3()):undefined);
      origin.copy(frame.position);gripQuaternion=frame.quaternion;
    }
    return {actor,origin,direction,gripQuaternion,onFoot:this.onFoot&&!this.indoorSpace&&!this.doorTransition,hand,aimOrigin:this.camera.position.clone(),aimDirection:this.camera.getWorldDirection(new THREE.Vector3())};
  }

  get cameraEye() {
    return this.onFoot ? { x: this.camera.position.x, y: -this.camera.position.z, ready: this.footCameraReady } : (this.chase.ready ? this.chase : null);
  }

  update(dt: number) {
    this.updateSimulation(dt);
    this.updatePresentation(dt);
  }

  updateSimulation(dt: number) {
    if (!this.world || this.dead) return;
    const blocked=!!document.querySelector(".gts-menu.open,.gts-phone.open,.gts-map-panel.open,.gts-radio.open,.gts-dialogue.open,.gts-inventory.open");
    if(blocked)this.clearInput();
    if(!this.doorTransition&&this.object.userData.doorRig){if(Math.abs(this.simulation.speed??0)>1)this.manualDoor=0;this.doorAmount=THREE.MathUtils.damp(this.doorAmount,this.manualDoor,10,Math.min(dt,.05));this.object.userData.doorRig.set(this.doorAmount);}
    if(this.doorTransition){
      const t=this.doorTransition;t.time+=Math.max(0,Math.min(dt,.05));this.clearInput();
      Object.assign(this.simulation,{speed:0,vx:0,vy:0,longitudinalAcceleration:0,yawRate:0});
      stepSuspension(this.simulation,Math.min(Math.max(dt,0),1/60));
      const amount=t.time<.3?t.time/.3:t.time<1.1?1:Math.max(0,1-(t.time-1.1)/.45);this.object.userData.doorRig?.set(amount);
      // Active transfers finish and close even if a phone/menu opens mid-animation.
      if(t.time>=1.05&&!t.committed){
        if(t.exiting){const exit=this.canWalk(t.to[0],t.to[1])?t.to:this.findVehicleExit();if(!exit){this.cancelDoor();return;}t.to=exit;this.toggleVehicle(exit);}
        else{this.onFoot=false;this.clearInput();resetChase(this.chase);this.publishMode();}
        t.committed=true;
      }
      if(t.time>=1.6)this.cancelDoor();return;
    }
    if (this.onFoot) {
      // The parked car still has weight: exiting on a kerb must not freeze a bad support pose.
      this.simulation.speed=0;this.simulation.vx=0;this.simulation.vy=0;this.simulation.longitudinalAcceleration=0;this.simulation.yawRate=0;
      stepSuspension(this.simulation,Math.min(dt,1/60));
      this.updateOnFoot(dt);return;
    }

    const throttle =
      touchInput.throttle - touchInput.brake + Number(this.keys.has("KeyW") || this.keys.has("ArrowUp")) -
      Number(this.keys.has("KeyS") || this.keys.has("ArrowDown"));
    // The donor simulation defines positive steering as left (counter-clockwise).
    const steer = (
      -touchInput.x + Number(this.keys.has("KeyA") || this.keys.has("ArrowLeft")) -
      Number(this.keys.has("KeyD") || this.keys.has("ArrowRight"))
    );
    const input: DrivingInput = {
      throttle: blocked?0:THREE.MathUtils.clamp(throttle,-1,1),
      steer:blocked?0:steer,
      handbrake: blocked || this.keys.has("Space") || touchInput.handbrake
    };

    if(this.simulation.destroyed){input.throttle=0;input.steer=0;input.handbrake=true;}
    if(this.riding){
      this.simulation.speed=Math.max(0,this.simulation.vx*Math.cos(this.simulation.heading)+this.simulation.vy*Math.sin(this.simulation.heading));
      const result=stepLightTransport(this.simulation,input,dt,(x:number,y:number)=>{
        const b=this.world!.bounds;if(x<b.minX+.8||x>b.maxX-.8||y<b.minY+.8||y>b.maxY-.8)return false;
        if(this.parkedCar&&Math.hypot(x-this.parkedCar.x,y-this.parkedCar.y)<1.5)return false;
        return this.canWalk(x,y);
      },groundAt);
      this.simulation.road=roadUnder(this.world,this.simulation.x,this.simulation.y,12)?.edge??null;
      if(result.collided)this.onDamage(4,'Столкновение',new THREE.Vector3(0,0,1));return;
    }
    // Bounded microsteps reduce frame-rate dependence without an unbounded catch-up spiral.
    const elapsed = Math.max(0, Math.min(dt, .05));
    const steps = Math.max(1, Math.ceil(elapsed / (1 / 120)));
    for (let i = 0; i < steps; i++) {
      const fallSpeed=-(this.simulation.verticalVelocity??0),wasAirborne=this.simulation.airborne;
      stepSuspension(this.simulation, elapsed / steps);
      if(wasAirborne&&!this.simulation.airborne&&fallSpeed>8)this.onDamage((fallSpeed-8)*6,'Падение',new THREE.Vector3(0,0,1));
      const beforeVX=this.simulation.vx,beforeVY=this.simulation.vy;
      stepCar(this.simulation, input, elapsed / steps, this.world, scratch);
      const impact=Math.hypot(this.simulation.vx-beforeVX,this.simulation.vy-beforeVY);if(impact>3)damageVehicle(this.simulation,(impact-3)/45);
    }
  }

  updatePresentation(dt: number) {
    if (!this.world) return;
    this.object.userData.updateDamage?.(this.simulation);
    if(this.dead){
      this.object.visible=true;this.pedestrian.visible=true;this.characterVisual.update(dt,0);
      this.fall.update(this.pedestrian,dt,groundAt(this.footX,this.footY));Object.assign(this.position,{x:this.pedestrian.position.x,y:this.pedestrian.position.y,z:this.pedestrian.position.z});
      this.camera.position.lerp(this.pedestrian.position.clone().add(new THREE.Vector3(3,3,4)),1-Math.exp(-dt*3));this.camera.lookAt(this.pedestrian.position);return;
    }
    const fov=this.onFoot&&this.combat.aiming&&!this.phoneVisible?this.baseFov*.72:this.baseFov;
    this.camera.fov=THREE.MathUtils.lerp(this.camera.fov,fov,1-Math.exp(-dt*12));this.camera.updateProjectionMatrix();
    if(this.doorTransition){
      const t=this.doorTransition,p=THREE.MathUtils.smoothstep(t.time,.25,1.05),stand=t.exiting?p:1-p;
      this.object.visible=true;this.syncPosition();updateCarVisual(this.visual,this.simulation,dt);
      this.pedestrian.visible=t.exiting||p<1;this.characterVisual.update(dt,p>.2&&p<.95?1.3:0);
      const x=THREE.MathUtils.lerp(t.from[0],t.to[0],p),y=THREE.MathUtils.lerp(t.from[1],t.to[1],p),base=this.simulation.elevation??0;
      const height=THREE.MathUtils.lerp(base-.32,groundAt(x,y),stand);
      this.pedestrian.position.set(x,height,-y);this.pedestrian.rotation.set(0,Math.PI/2+this.simulation.heading,0);
      const seated=1-stand;
      for(const side of ['l','r']){this.pedestrian.getObjectByName('thigh_'+side)?.rotateX(-1.05*seated);this.pedestrian.getObjectByName('calf_'+side)?.rotateX(1.4*seated);}
      this.pedestrian.getObjectByName('spine_01')?.rotateX(.22*seated);this.pedestrian.updateWorldMatrix(true,true);
      if(stand<.45){const hand=new THREE.Vector3(-.65,1.02,.3).applyMatrix4(this.object.matrixWorld);solveArm(this.pedestrian,'l',hand);}
      this.position.x=x;this.position.y=height;this.position.z=-y;
      updateChase(this.chase,this.simulation,this.camera,dt,this.world as never);return;
    }
    if (this.onFoot) {
      this.object.visible = true; this.pedestrian.visible = true;
      this.syncPosition();
      updateCarVisual(this.visual, this.simulation, dt);
      const h = this.footGroundAt(this.footX, this.footY);
      this.pedestrian.position.set(this.footX, h, -this.footY);
      this.pedestrian.rotation.y = Math.PI / 2 + this.footHeading;
      if(this.combat.aiming&&!this.phoneVisible){const aim=this.camera.getWorldDirection(new THREE.Vector3());this.pedestrian.rotation.y=Math.atan2(aim.x,aim.z);}
      this.characterVisual.update(dt,Math.hypot(this.footVX,this.footVY));
      const swing = Math.sin(this.walkPhase) * (this.keys.size || Math.hypot(touchInput.x,touchInput.y)>.05 ? 0.48 : 0.04);
      for (const part of this.pedestrian.children) {
        if (part.name === "leftLeg" || part.name === "rightArm") part.rotation.x = swing;
        if (part.name === "rightLeg" || part.name === "leftArm") part.rotation.x = -swing;
      }
      this.pedestrian.updateWorldMatrix(true, true);
      if(!this.phoneVisible)applyCombatPose(this.pedestrian,this.combat,this.combat.aiming?this.camera.getWorldDirection(new THREE.Vector3()):undefined);
      this.syncPhoneProp();
      this.position.x = this.footX; this.position.y = h; this.position.z = -this.footY;
      this.updateFootCamera(dt);
      return;
    }
    if(this.riding){
      Object.assign(this.riding.state,this.simulation);updateLightVehicle(this.riding,this.simulation);
      this.pedestrian.visible=true;this.characterVisual.update(dt,0);poseRider(this.pedestrian,this.riding,this.simulation);
      this.position.x=this.simulation.x;this.position.y=this.simulation.elevation;this.position.z=-this.simulation.y;
      updateChase(this.chase,this.simulation,this.camera,dt,this.world as never);return;
    }
    this.object.visible = true; this.pedestrian.visible = false;
    this.syncPosition();
    updateCarVisual(this.visual, this.simulation, dt);
    if (this.cameraMode === "bird") updateBird(this.bird, this.simulation, this.camera, dt);
    else updateChase(this.chase, this.simulation, this.camera, dt, this.world as never);
  }

  private syncPosition() {
    const car = this.simulation;
    const elevation = Number.isFinite(car.elevation) ? car.elevation : 0;
    // A waterlogged car progressively settles below the waterline instead of hovering on the
    // terrain surface. Physics disables its engine independently in stepCar().
    const sink = car.inWater ? Math.min(1.55, (car.waterTime ?? 0) * 0.34) : 0;
    const visualElevation = elevation - sink;
    this.object.position.set(car.x, visualElevation, -car.y);
    this.position.x = car.x;
    this.position.y = visualElevation;
    this.position.z = -car.y;
  }

  get speedKmh() {
    return this.onFoot ? 0 : Math.round(Math.abs(this.simulation.speed ?? 0) * 3.6);
  }

  get isDrifting() {
    return Math.abs(this.simulation.lateral ?? 0) > 3.5;
  }

  get roadName() {
    return this.simulation.road?.name ?? null;
  }

  destroy() {
    removeEventListener("keydown", this.onKeyDown);
    removeEventListener("keyup", this.onKeyUp);
    removeEventListener("blur", this.clearKeys);
    removeEventListener("wheel", this.onWheel);
    this.disposed = true;
    for(const slot of this.lightVehicles)disposeLightVehicle(slot);this.transportRoot.removeFromParent();
    this.object.userData.disposeImportedVehicle?.();
    this.characterVisual.dispose();
    this.phoneProp.removeFromParent();
    this.phoneProp.traverse(object => {
      if (!(object instanceof THREE.Mesh)) return;
      object.geometry.dispose();
      for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
        for (const value of Object.values(material)) if (value instanceof THREE.Texture) value.dispose();
        material.dispose();
      }
    });
    this.canvas.removeEventListener("pointerdown", this.onFootPointerDown);
    this.canvas.removeEventListener("pointermove", this.onFootPointerMove);
    this.canvas.removeEventListener("pointerup", this.onFootPointerUp);
    this.canvas.removeEventListener("pointercancel", this.onFootPointerUp);
    this.canvas.removeEventListener("lostpointercapture", this.onFootPointerUp);
    this.pedestrian.traverse(object => { if (object instanceof THREE.Mesh) { object.geometry.dispose(); if (Array.isArray(object.material)) object.material.forEach(m=>m.dispose()); else object.material.dispose(); } });
  }
}
