import {updateVegetationWind} from '../render/Vegetation';
import {FramePacer} from '../render/frame-pacer.js';
import {buildingEntrance} from '../game/apartment-layout.js';
import {shopCategory,shoppingBuildings} from '../game/shop-inventory.js';
import {cleanInventory,purchase,takeItem,GOODS} from '../game/shop-inventory.js';
import {InventoryPanel} from '../ui/InventoryPanel';
import {poiIdentity} from '../world/map-poi.js';
import {assessGraphicsDevice,AutoGraphics} from '../render/auto-graphics.js';
import {RoadFurniture} from "../render/RoadFurniture";
import {BuildingInteriors} from "../game/BuildingInteriors";
import {CitizenInteraction} from "../game/CitizenInteraction";
import {RoadContinuity} from "../render/RoadContinuity";
import {StoryMission} from "../game/StoryMission";
import {createVitals,damageVitals,tickVitals} from "../lux/game/actor-health.js";
import {PRESETS} from "../render/graphics-presets.js";
import type {GraphicsQuality} from "../ui/GameMenu";
import {ScreenSpaceRays} from "../render/ScreenSpaceRays";
import {TextureQuality} from "../render/TextureQuality";
import {ServiceVehicles} from "../render/ServiceVehicles";
import {LocalGroundDetails} from "../render/LocalGroundDetails";
import {SkyAircraft} from "../render/SkyAircraft";
import * as THREE from "three";
import {Weather} from "./Weather";
import {setRoadWetness,roadMaterial} from "./ChunkManager";
import { CollisionDebug } from "../render/CollisionDebug";
import { boundedPixelRatio, RenderBudget } from "../render/RenderBudget.js";
import { createCoastalEnvironment } from "../render/Environment";
import { WaterScenePass } from "../render/WaterScenePass";
import {DistantCrowd} from "../render/DistantCrowd";
import { NearActors } from "../render/NearActors";
import { isConstrainedDevice } from "../render/device-profile.js";
import { updateWater } from "../render/WaterSurface";
import { setFacadeLighting } from "../render/FacadeMaterials";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { Atmosphere } from "./Atmosphere";
import { SkidMarks } from "../game/SkidMarks";
import { ChunkManager, setBuildingDetailLighting } from "./ChunkManager";
import { TerrainBuilder } from "../world/TerrainBuilder";
import { Player } from "../entities/Player";
import { buildWorldAsync } from "../lux/world/model.js";
import { configureTerrain, surfaceHeight, surfaceNormal } from "../lux/world/terrain.js";
import { setGroundSampler, setNormalSampler } from "../lux/world/ground.js";
import { roadUnder } from "../lux/game/car.js";
import { makeCar } from "../lux/render/car.js";
import { createSignalsAsync } from "../lux/game/signals.js";
import { createTraffic } from "../lux/game/traffic.js";
import { createPolice } from "../lux/game/police.js";
import { createPedestrians } from "../lux/game/pedestrians.js";
import { createVehicleBodies } from "../lux/game/vehicle-bodies.js";
import { createServices } from "../lux/game/services.js";
import { walletPickupInput } from "../input/interactions.js";
import { WeaponSystem } from "../game/WeaponSystem";
import type { WorldPosition } from "../types";

type CityData = {
  pois?:Array<{id:string;x:number;y:number;kind:string;name:string}>;
  roads: Array<{ pts: [number, number][]; kind: string; width?: number; name?: string | null; oneway?: boolean; bridge?: boolean; tunnel?: boolean; layer?: number; id?: number }>;
  buildings: Array<{ pts: [number, number][]; h: number }>;
  benches?: [number, number][];
  trees?: [number, number][];
  lamps?: [number, number][];
  signals?: [number, number][];
  crossings?: [number, number][];
  water?: [number, number][][];
  coastline?: [number, number][][];
};

type SochiWorld = Awaited<ReturnType<typeof buildWorldAsync>>;
const installGroundSampler = setGroundSampler as unknown as (fn: (x: number, y: number, reference?: number) => number) => void;
const installNormalSampler = setNormalSampler as unknown as (fn: (x: number, y: number, reference?: number) => { x: number; y: number; z: number }) => void;
export type GameHudState = WorldPosition & {
  speedKmh: number;
  stars: number;
  message: string;
  drifting: boolean;
  bustProgress: number;
  cars: number;
  peds: number;
  roadName: string | null;
  gameHours: number;
  serviceStatus: string | null;
  health?:number;armor?:number;stamina?:number;dead?:boolean;hurt?:number;
  cash: number;
  nearbyWallet: boolean;
  isOnFoot: boolean;
  nearVehicle: boolean;
};

function findSpawn(world: SochiWorld) {
  const nearest = roadUnder(world, 0, 0, 1800);
  if (!nearest) return null;
  const edge = nearest.edge;
  let best: { x: number; y: number; distance: number; heading: number } | null = null;

  for (let i = 1; i < edge.pts.length; i++) {
    const a = edge.pts[i - 1], b = edge.pts[i];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const lengthSq = dx * dx + dy * dy;
    if (lengthSq < 0.01) continue;
    const t = THREE.MathUtils.clamp(-(a[0] * dx + a[1] * dy) / lengthSq, 0, 1);
    const x = a[0] + dx * t, y = a[1] + dy * t;
    const distance = Math.hypot(x, y);
    if (!best || distance < best.distance) {
      // The donor car points along +X at heading zero; the renderer's local nose is +Z.
      best = { x, y, distance, heading: Math.atan2(dx, -dy) };
    }
  }
  return best;
}

function nightFactor(hours: number) {
  if (hours < 5 || hours >= 21) return 1;
  if (hours < 7) return (7 - hours) / 2;
  if (hours < 18) return 0;
  return (hours - 18) / 3;
}

export class Engine {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(65, innerWidth / innerHeight, 0.1, 5200);
  readonly renderer: THREE.WebGLRenderer;
  private interiors:BuildingInteriors|null=null;
  private citizens:CitizenInteraction|null=null;
  private clock = new THREE.Clock();
  private renderBudget = new RenderBudget();
  private automaticGraphics:AutoGraphics|null=null;
  private autoCallback:(report:{quality:GraphicsQuality;reason:string;gpu:string;p75Ms?:number;samples?:number})=>void=()=>{};
  private autoGpu='';
  private environmentTarget?: THREE.WebGLRenderTarget;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private atmosphere: Atmosphere;
  private skidMarks: SkidMarks;
  private quality: "low" | "medium" | "high" = "high";
  private constrainedDevice = false;
  private rayTracing = false;
  private preset:GraphicsQuality="medium";
  private screenRays=new ScreenSpaceRays();
  private textureQuality=new TextureQuality();
  private player: Player;
  private chunks: ChunkManager;
  private streamingUpdate:Promise<void>|null=null;
  private nextHud=0;
  private lastHud:GameHudState|null=null;
  private emitHud(state:GameHudState){this.lastHud=state;const now=performance.now();if(now>=this.nextHud){this.nextHud=now+100;this.callback?.(state);}}
  private callback?: (position: GameHudState) => void;
  private running = false;
  private world: SochiWorld | null = null;
  private signals: any = null;
  private traffic: any = null;
  private police: any = null;
  private crowd: any = null;
  private vehicleBodies: any = null;
  private services: any = null;
  private weapons: WeaponSystem;
  private nearActors:NearActors|null=null;
  private weather:Weather;
  private serviceVehicles=new ServiceVehicles();
  private groundDetails=new LocalGroundDetails();
  private aircraft=new SkyAircraft();
  private roadContinuity=new RoadContinuity(roadMaterial);
  private roadFurniture=new RoadFurniture();
  private distantCrowd=new DistantCrowd();
  private waterPass=new WaterScenePass();
  private collisionDebug:CollisionDebug;
  private spawn: { x: number; y: number; heading: number } | null = null;
  private framePacer=new FramePacer();
  setFrameLimit(value:number){this.framePacer.setLimit(value);this.automaticGraphics?.interrupt();}
  private clockSeconds = 0;
  private cityPOIs:NonNullable<CityData["pois"]>=[];
  private cityPOIKeys=new Set<string>();
  // Start in late golden hour; the full day/night cycle still advances during play.
  private gameHours = 17.25;
  private inventory:any=cleanInventory(null);
  private inventoryPanel:InventoryPanel|null=null;
  private cash = 250;
  private vitals=createVitals();
  private story:StoryMission|null=null;
  private wallets: Array<{x:number;y:number;value:number;mesh:THREE.Mesh}> = [];
  private walletPickupRequested = false;
  private paidPeds = new WeakSet<object>();

  constructor(canvas: HTMLCanvasElement) {
    this.scene.background = new THREE.Color(0x9bbbc1);
    this.scene.updateMatrix();this.scene.matrixAutoUpdate=false;
    this.scene.fog = new THREE.Fog(0x9bbbc1, 1000, 4200);
    const mobileRenderer = isConstrainedDevice();
    this.constrainedDevice = mobileRenderer;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !mobileRenderer,
      powerPreference: mobileRenderer ? "low-power" : "high-performance"
    });
    const initialPixelRatio = boundedPixelRatio(innerWidth, innerHeight, devicePixelRatio, this.quality);
    this.renderer.setPixelRatio(mobileRenderer ? Math.min(1, initialPixelRatio) : initialPixelRatio);
    this.renderer.setSize(innerWidth, innerHeight);
    this.renderer.domElement.addEventListener("webglcontextlost", this.onContextLost);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.environmentTarget = createCoastalEnvironment(this.renderer);
    this.scene.environment = this.environmentTarget.texture;
    this.scene.environmentIntensity = .65;
    this.scene.add(this.groundDetails.root,this.aircraft.root,this.roadContinuity.root,this.roadFurniture.root);
    this.weather=new Weather(this.scene);
    this.collisionDebug=new CollisionDebug(this.scene);
    this.player = new Player(this.camera, canvas);
    this.player.onDamage=(amount,cause,direction)=>{if(damageVitals(this.vitals,amount,cause)&&this.vitals.dead)this.player.die(direction);};
    this.weapons = new WeaponSystem(this.scene, () => this.player.getWeaponPose(), (origin, direction, range, _kind, damage) => {
      return this.crowd?.shootRay ? this.crowd.shootRay(origin, direction, range, damage) : 0;
    });
    this.weapons.onDischarge=()=>{
      const position=this.player.position,shooter={...this.player.state,x:position.x,y:-position.z,elevation:position.y};
      this.police?.call(shooter);this.crowd?.panicAt?.(shooter.x,shooter.y,42);
    };
    this.chunks = new ChunkManager(this.scene);
    this.scene.add(this.player.object);
    this.scene.add(this.player.pedestrian,this.player.transportRoot);
    addEventListener("resize", this.resize);
    this.atmosphere = new Atmosphere(this.scene);
    this.skidMarks = new SkidMarks(this.scene);
    // A restrained bloom pass brings out sun glints, wet-road highlights and illuminated windows.
    // The mobile path stays on the direct renderer to protect memory and fill-rate.
    if (!mobileRenderer) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), .24, .42, .84);
      this.composer.addPass(this.screenRays);
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(new OutputPass());
    }
    addEventListener("keydown", this.onEconomyKey);
  }

  private onContextLost = (event: Event) => {
    event.preventDefault();
    this.pause();
    if (document.getElementById("gts-gpu-error")) return;
    const panel = document.createElement("div");
    panel.id = "gts-gpu-error";
    panel.setAttribute("role", "alert");
    panel.style.cssText = "position:fixed;inset:0;z-index:1000;background:#141713ed;color:#eee7d2;display:grid;place-content:center;text-align:center;padding:24px;gap:20px";
    const message = document.createElement("p");
    message.textContent = "Видеокарта сбросила 3D-контекст. Игра остановлена. Вернитесь в меню и выберите более низкое качество графики.";
    const button = document.createElement("button");
    button.textContent = "Вернуться в меню";
    button.onclick = () => location.reload();
    panel.append(message, button);
    document.body.append(panel);
  };

  private onEconomyKey = (event: KeyboardEvent) => {
    if (walletPickupInput(event,!!document.querySelector(".gts-menu.open,.gts-phone.open,.gts-map-panel.open,.gts-radio.open"))) this.walletPickupRequested = true;
  };

  async loadWorld(progress: (message: string,percent?:number) => void) {
    const base = import.meta.env.BASE_URL;
    progress("Загружаем единый рельеф и физическую поверхность…",5);
    const terrainReady=TerrainBuilder.create();

    progress("Строим дорожный граф Большого Сочи…",15);
    progress("Получаем карту Сочи: дороги, кварталы и здания…");
    progress("Получаем снимок города в фоновом потоке…");
    const city = await new Promise<CityData>((resolve,reject)=>{
      const worker=new Worker(new URL("../workers/city-data.worker.ts",import.meta.url),{type:"module"});
      const timeout=window.setTimeout(()=>{worker.terminate();reject(new Error("Загрузка карты превысила 120 секунд. Проверьте соединение и попробуйте ещё раз."));},120000);
      worker.onmessage=(event:MessageEvent<{type?:"progress";message?:string;fraction?:number;ok?:boolean;city?:CityData;error?:string}>)=>{
        const data=event.data;
        // Progress messages are not terminal: keep the Worker alive until it returns the parsed city.
        if(data?.type==="progress"){
          if(data.message)progress(data.message,data.fraction===undefined?undefined:15+30*data.fraction);
          return;
        }
        clearTimeout(timeout);
        worker.terminate();
        if(data?.ok&&data.city)resolve(data.city);
        else reject(new Error("Не удалось разобрать базу города: "+(data?.error??"фоновый обработчик вернул пустой ответ")));
      };
      worker.onerror=event=>{clearTimeout(timeout);worker.terminate();reject(new Error("Фоновый обработчик карты завершился с ошибкой: "+event.message));};
      worker.postMessage({url:`${base}data/city.json.gz`});
    });
    this.cityPOIs=city.pois??[];this.cityPOIKeys=new Set(this.cityPOIs.map(poiIdentity));
    this.scene.add(await terrainReady);
    progress("Архив карты загружен. Собираем дорожный граф…",45);
    this.world = await buildWorldAsync({...city,buildings:[]}, null, message => progress(message));
    progress("Настраиваем высоты дорог, мостов и рельефа…",60);
    configureTerrain(this.world);

    // Every moving system and the ground renderer share the same ground/bridge height and normal.
    installGroundSampler((x, y, reference) => surfaceHeight(x, -y, reference));
    installNormalSampler((x, y, reference) => surfaceNormal(x, -y, reference));

    // Static contacts are registered by successfully built streamed meshes, not the global snapshot.
    this.collisionDebug.setWorld(this.world);
    this.player.setWorld(this.world);
    this.chunks.setCollisionWorld(this.world);

    progress("Подбираем точку старта на реальной дороге…",65);
    const spawn = findSpawn(this.world);
    if (!spawn) throw new Error("No drivable OSM road was found near the Sochi spawn point.");
    this.spawn = spawn;
    this.player.setSpawn(spawn.x, -spawn.y, spawn.heading);
    progress("Прокладываем ближайшие улицы и собираем видимые здания…",68);
    const count = await this.chunks.loadAround(this.player.position, (message,fraction) => progress(message,fraction===undefined?undefined:68+13*fraction));

    // Give mobile browsers a smaller active population. The full city remains available;
    // only nearby ambient agents are capped to fit mobile CPU/GPU and memory budgets.
    const mobile = isConstrainedDevice();
    this.constrainedDevice = mobile;
    const population = this.preset==="minimum" ? {pedestrians:36,traffic:18,police:4} : (mobile||this.preset==="low")
      ? { pedestrians: 90, traffic: 36, police: 8 }
      : { pedestrians: 260, traffic: 100, police: 24 };

    progress("Синхронизируем светофоры и перекрёстки…",82);
    await new Promise<void>(resolve => setTimeout(resolve, 0));
    this.signals = await createSignalsAsync(this.world, progress);
    (this.world as any).signalState = this.signals;

    progress(`Создаём пешеходов · ${population.pedestrians} активных…`,86);
    await new Promise<void>(resolve => setTimeout(resolve, 0));
    this.crowd = await createPedestrians(this.world, this.scene, this.signals, { count: population.pedestrians, centerX: this.player.position.x, centerY: -this.player.position.z, onProgress: progress });

    progress(`Расставляем городскую полицию · ${population.police} экипажей…`,91);
    await new Promise<void>(resolve => setTimeout(resolve, 0));
    this.police = createPolice(this.world, this.scene, makeCar, this.signals, { standingCount: population.police });

    progress(`Заполняем улицы трафиком · ${population.traffic} машин…`,94);
    await new Promise<void>(resolve => setTimeout(resolve, 0));
    this.traffic = createTraffic(this.world, this.scene, this.signals, { count: population.traffic });

    this.player.setMovingVehicleGroups([() => this.traffic?.cars ?? [], () => this.police?.cops ?? []]);
    this.nearActors=new NearActors(mobile);
    this.scene.add(this.nearActors.root,this.distantCrowd.root);
    progress("Загружаем героя, анимации и ближайший транспорт…",95);
    await this.player.prepareAssets();
    await this.weapons.prepareAudio();
    await this.nearActors.load();
    await this.distantCrowd.load().catch(error=>console.warn("Batched crowd unavailable",error));
    this.vehicleBodies = createVehicleBodies(this.player.state, this.traffic, this.police);
    this.services = createServices(this.world, this.scene, makeCar);
    await this.serviceVehicles.load().catch(error=>console.warn("Local service models unavailable",error));
    await new Promise<void>(resolve => setTimeout(resolve, 0));

    progress(`Стартовый район открыт · ${count.toLocaleString("ru-RU")} объектов · соседние кварталы подгружаются в фоне`);
    this.interiors=new BuildingInteriors(this.scene,this.player,()=>{const map=this.chunks.getMapFeatures();return shoppingBuildings(map.buildings,map.pois);},{buy:(shop,category,id)=>{const result=purchase(this.cash,this.inventory,shop,category,id);if(result.ok)this.cash=result.cash!;return result.message;},read:()=>({...this.inventory,cash:this.cash})});
    this.citizens=new CitizenInteraction((x,y)=>this.player.canStandAt(x,y),this.crowd.peds,()=>this.player.clearInput(),()=>({near:this.player.nearTransport,kind:this.player.transportKind,locations:this.player.lightVehicles.filter(s=>s.root.visible).map(s=>`${s.kind==='bicycle'?'Велосипед':'Скутер'} · ${Math.round(Math.hypot(s.state.x-this.player.position.x,-s.state.y-this.player.position.z))} м`).join('   /   ')}));
    this.inventoryPanel=new InventoryPanel(()=>({...this.inventory,cash:this.cash}),id=>{const item=(GOODS as any)[id];if(!item?.effect||this.vitals.dead)return 'Сейчас нельзя';if(item.effect==='outfit'){if(!this.inventory.items.outfit)return 'Предмета нет';this.player.setOutfit(item.amount);return 'Одежда надета';}if(this.vitals[item.effect as 'health'|'stamina']>=100)return 'Уже восстановлено';if(!takeItem(this.inventory,id))return 'Предмета нет';this.vitals[item.effect as 'health'|'stamina']=Math.min(100,this.vitals[item.effect as 'health'|'stamina']+item.amount);return 'Предмет использован';});
    this.story=new StoryMission(this.scene,this.world,spawn,cash=>{this.cash+=cash;},(x,y)=>this.player.canStandAt(x,y),{has:()=>!!this.inventory.items.fuse,take:()=>takeItem(this.inventory,'fuse'),shop:()=>{const p=this.player.position;const map=this.chunks.getMapFeatures();const entries=shoppingBuildings(map.buildings,map.pois).filter((b:any)=>['food','hardware'].includes(shopCategory(b)??'')).map((b:any)=>buildingEntrance(b,(x:number,y:number)=>this.player.canStandAt(x,y))).filter(Boolean);entries.sort((a:any,b:any)=>Math.hypot(a.outside.x-p.x,-a.outside.y-p.z)-Math.hypot(b.outside.x-p.x,-b.outside.y-p.z));return entries[0]?.outside??null;}});
    await this.story.ready;
    progress("WASD — ехать · Space — ручник · C — камера сверху · колесо — зум",98);
  }

  /** Called under the Start overlay, after restoring the saved location. */
  async preparePresentation(progress:(message:string,percent?:number)=>void){
    if(!this.world)throw new Error('Город ещё не загружен');
    progress('Подготавливаем ближайшую зону…',98);
    await this.player.prepareAssets();
    await this.chunks.prepareNeighbourhood(this.player.position,message=>progress(message,98));
    this.player.updatePresentation(0);
    const p=this.player.position,range=this.quality==='low'?650:this.quality==='medium'?1100:1600;
    TerrainBuilder.update(p.x,p.z);this.roadFurniture.update(p.x,p.z,this.world,this.signals,this.clockSeconds);
    do{this.roadContinuity.update(p.x,p.z,this.world,range);if(this.roadContinuity.preparing)await new Promise<void>(r=>setTimeout(r,0));}while(this.roadContinuity.preparing);
    if(PRESETS[this.preset].details)this.groundDetails.update(p.x,p.z,this.world,this.constrainedDevice||this.quality==='low');
    const near=this.nearActors?.update(p,this.traffic.cars,this.crowd.peds,0,this.quality);
    this.traffic.render(near?.vehicles,0);this.crowd.render(this.distantCrowd.update(p,this.crowd.peds,near?.people,0,this.constrainedDevice));
    this.story?.update(0,p,this.player.isOnFoot,false,0);
    for(let pass=0;pass<64;pass++){const uploads=this.textureQuality.update(this.scene,PRESETS[this.preset].texture,this.clockSeconds,true);if(!uploads)break;await new Promise<void>(r=>setTimeout(r,0));}
    const textures=new Set<THREE.Texture>();this.scene.traverse(o=>{if(o instanceof THREE.Mesh)for(const material of Array.isArray(o.material)?o.material:[o.material])for(const value of Object.values(material))if(value instanceof THREE.Texture)textures.add(value);});
    let uploaded=0;for(const texture of textures){this.renderer.initTexture(texture);if(++uploaded%8===0)await new Promise<void>(r=>setTimeout(r,0));}
    progress('Подготавливаем GPU: персонажи, тени и первый кадр…',99);
    const visible=this.player.pedestrian.visible;this.player.pedestrian.visible=true;
    try{
      this.atmosphere.update(this.gameHours,this.camera.position,this.player.object.position);
      this.scene.updateMatrixWorld(true);
      await this.renderer.compileAsync(this.scene,this.camera);
      // Upload skeleton/vertex buffers and compile shadow and capture variants before play.
      const view=this.camera.quaternion.clone();
      try{for(let side=0;side<4;side++){
        this.camera.quaternion.copy(view).premultiply(new THREE.Quaternion().setFromAxisAngle(THREE.Object3D.DEFAULT_UP,side*Math.PI/2));this.camera.updateMatrixWorld(true);
        this.waterPass.capture(this.renderer,this.scene,this.camera,this.quality!=='low'&&!this.constrainedDevice);
        this.screenRays.capture(this.renderer,this.scene,this.camera);this.renderWorld();
        await new Promise<void>(r=>setTimeout(r,0));
      }}finally{this.camera.quaternion.copy(view);this.camera.updateMatrixWorld(true);}
    }finally{this.player.pedestrian.visible=visible;}
    this.waterPass.capture(this.renderer,this.scene,this.camera,this.quality!=='low'&&!this.constrainedDevice);this.screenRays.capture(this.renderer,this.scene,this.camera);this.renderWorld();
  }

  private renderWorld(){
    // Composer receives explicit dt: its internal Clock must not advance game time.
    if(this.composer&&(this.quality!=='low'||this.screenRays.enabled))this.composer.render(0);
    else this.renderer.render(this.scene,this.camera);
  }

  private mapPOISource:any=null;private mergedMapPOIs:any[]=[];
  getMapFeatures(){const local=this.chunks.getMapFeatures();if(this.mapPOISource!==local){this.mapPOISource=local;this.mergedMapPOIs=[...this.cityPOIs,...local.pois.filter(p=>!this.cityPOIKeys.has(poiIdentity(p)))];}return {route:this.story?.route??[],buildings:local.buildings,pois:this.mergedMapPOIs};}

  getMapEdges() { return this.world?.edges ?? []; }

  setSensitivity(value: number) { this.player.setSensitivity(value); }

  get appearanceLabel(){return this.player.appearanceLabel;}
  cycleAppearance(kind:'outfit'|'hair'){return this.player.cycleAppearance(kind);}

  setPhoneVisible(visible: boolean) { this.player.setPhoneVisible(visible); }

  private graphicsEvidence(){
    const gl=this.renderer.getContext(),extension=gl.getExtension('WEBGL_debug_renderer_info');
    const gpu=extension?String(gl.getParameter(extension.UNMASKED_RENDERER_WEBGL)):String(gl.getParameter(gl.RENDERER));
    const mobile=/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)||(navigator.maxTouchPoints>1&&/Macintosh/i.test(navigator.userAgent));
    return assessGraphicsDevice({mobile,memory:(navigator as Navigator&{deviceMemory?:number}).deviceMemory??0,cores:navigator.hardwareConcurrency??0,gpu});
  }
  recommendGraphicsQuality():GraphicsQuality{return this.graphicsEvidence().quality as GraphicsQuality;}
  configureAutomaticGraphics(enabled:boolean,callback=this.autoCallback){
    this.autoCallback=callback;this.automaticGraphics=null;
    if(!enabled)return;
    const evidence=this.graphicsEvidence();this.autoGpu=evidence.gpu;
    this.automaticGraphics=new AutoGraphics(this.preset,evidence.ceiling);
    callback({quality:this.preset,reason:`${evidence.reason} · CPU: ${evidence.cores||'?'} потоков, RAM: ${evidence.memory||'?'} ГБ (данные браузера) · замер после прогрева сцены`,gpu:this.autoGpu});
  }

  setGraphicsQuality(preset: GraphicsQuality, rayTracing = this.rayTracing) {
    this.preset=preset;
    const profile=PRESETS[preset],quality=profile.base as "low"|"medium"|"high";
    this.quality = quality;
    this.rayTracing = rayTracing;
    if(rayTracing&&!this.composer){
      this.composer=new EffectComposer(this.renderer);this.composer.addPass(new RenderPass(this.scene,this.camera));this.composer.addPass(this.screenRays);this.composer.addPass(new OutputPass());
    }
    this.screenRays.enabled=rayTracing&&!!this.composer&&this.renderBudget.scale>=.65;
    this.screenRays.uniforms.steps.value=preset==="maximum"?20:10;
    this.screenRays.uniforms.strength.value=preset==="maximum"?.3:.12;
    this.atmosphere.setQuality(quality);
    const mobile = isConstrainedDevice();
    this.constrainedDevice = mobile;
    const budgetedRatio = boundedPixelRatio(innerWidth, innerHeight, devicePixelRatio, quality);
    this.renderer.setPixelRatio((mobile ? Math.min(1, budgetedRatio) : budgetedRatio)*profile.resolution);
    this.atmosphere.setViewDistance(profile.distance);
    this.camera.far=profile.distance;this.camera.updateProjectionMatrix();
    this.groundDetails.root.visible=profile.details;
    this.renderer.shadowMap.enabled = !mobile && profile.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = true;
    if (this.composer) {
      this.composer.setPixelRatio(this.renderer.getPixelRatio());
      this.composer.setSize(innerWidth, innerHeight);
    }
    if (this.bloomPass) {
      this.bloomPass.enabled=quality!=="low";
      this.bloomPass.strength = mobile ? 0 : quality === "high" ? .24 : quality === "medium" ? .14 : .06;
    }
  }

  requestService(type: "police" | "ambulance" | "fire" | "taxi") {
    if (!this.services || !this.police) return { ok:false, message:"Городские службы ещё загружаются" };
    if (type === "police") {
      this.police.call(this.player.state);
      return { ok:true, message:"Полиция приняла вызов и начала преследование" };
    }
    return this.services.call(type, {...this.player.state,x:this.player.position.x,y:-this.player.position.z});
  }

  setUpdateCallback(fn: (position: GameHudState) => void) {
    this.callback = fn;
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.automaticGraphics?.interrupt();
    this.framePacer.reset();
    this.clock.start();
    this.renderer.setAnimationLoop(this.frame);
  }

  pause() { if (!this.running) return; this.running = false; this.renderer.setAnimationLoop(null); this.player.clearInput();this.citizens?.close(); }

  saveState() { return { player: this.player.saveState(), cash: this.cash, inventory:structuredClone(this.inventory), vitals:{health:this.vitals.dead?100:this.vitals.health,armor:this.vitals.armor,stamina:this.vitals.stamina}, story:this.story?.save(), gameHours: this.gameHours }; }

  restoreSaveState(value: any) {
    if (!value || typeof value !== "object") throw new Error("Сохранение повреждено.");
    this.interiors?.leave();
    this.player.revive();this.vitals=createVitals();
    this.inventory=cleanInventory(value.inventory);this.inventoryPanel?.toggle(false);
    this.player.restoreSaveState(value.player);
    this.story?.restore(value.story);
    if(value.vitals){for(const key of ['health','armor','stamina'] as const){const n=value.vitals[key];if(Number.isFinite(n))this.vitals[key]=Math.max(key==='health'?1:0,Math.min(100,n));}}
    this.cash = Number.isFinite(value.cash) ? Math.max(0, value.cash) : this.cash;
    this.gameHours = Number.isFinite(value.gameHours) ? ((value.gameHours % 24) + 24) % 24 : this.gameHours;
  }

  destroy() {
    this.pause();
    removeEventListener("resize", this.resize);
    removeEventListener("keydown", this.onEconomyKey);
    this.renderer.domElement.removeEventListener("webglcontextlost", this.onContextLost);
    this.scene.environment = null;
    this.environmentTarget?.dispose();
    this.composer?.dispose();
    this.chunks.dispose();
    this.collisionDebug.dispose();
    this.waterPass.dispose();
    this.nearActors?.dispose();this.distantCrowd.dispose();
    this.inventoryPanel?.dispose();this.story?.dispose();this.citizens?.dispose();this.interiors?.dispose();
    this.screenRays.dispose();
    this.services?.dispose();this.serviceVehicles.dispose();this.groundDetails.dispose();this.aircraft.dispose();this.roadContinuity.dispose();this.roadFurniture.dispose();this.atmosphere.dispose();
    this.weather.dispose();
    this.weapons.destroy();
    this.player.destroy();
    this.renderer.dispose();
  }

  private frame = (timestamp:number) => {
    if(!this.framePacer.shouldRender(timestamp))return;
    const rawDelta = this.clock.getDelta();
    const dt = Math.min(rawDelta, 0.05);
    if(this.interiors?.active){
      this.automaticGraphics?.interrupt();
      tickVitals(this.vitals,dt,false);this.player.stamina=this.vitals.stamina;this.player.updateSimulation(dt);this.player.updatePresentation(dt);this.weapons.disabled=true;this.weapons.update(dt);this.interiors.update(dt);if(this.lastHud)this.emitHud({...this.lastHud,cash:this.cash,health:this.vitals.health,armor:this.vitals.armor,stamina:this.vitals.stamina,speedKmh:0,nearVehicle:false});this.renderer.render(this.interiors.active?this.interiors.scene:this.scene,this.camera);return;
    }
    const auto=this.automaticGraphics?.record(rawDelta,this.framePacer.limit===0&&!document.hidden&&!document.querySelector('.gts-menu.open,.gts-phone.open,.gts-map-panel.open,.gts-radio.open,.gts-dialogue.open,.gts-inventory.open')&&!this.player.isTransferringVehicle);
    if(auto){if(auto.changed)this.setGraphicsQuality(auto.quality as GraphicsQuality,false);this.autoCallback({...auto,quality:auto.quality as GraphicsQuality,gpu:this.autoGpu});}
    if (this.renderBudget.record(rawDelta)) this.setGraphicsQuality(this.preset);
    this.gameHours = (this.gameHours + dt / 30) % 24;
    setFacadeLighting(this.gameHours);
    setBuildingDetailLighting(this.gameHours);
    this.clockSeconds += dt;

    // 1. Player and vertical support use the shared road/terrain collision model.
    tickVitals(this.vitals,dt,this.player.sprinting);
    this.player.stamina=this.vitals.stamina;
    const beforeSpeed=Math.hypot(this.player.state.vx??0,this.player.state.vy??0);
    this.player.updateSimulation(dt);
    const car = this.player.state;
    const eye = this.player.cameraEye;

    // 2. People react to last frame's vehicle positions and rebuild their local spatial grid.
    let bodies = this.vehicleBodies.update(true);
    this.crowd.update(dt, car, this.clockSeconds, eye, bodies);

    // Knocked-down pedestrians can leave a wallet once. Wallets persist in the world until collected.
    for (const ped of this.crowd.peds) {
      if (ped.down <= 0 || this.paidPeds.has(ped)) continue;
      this.paidPeds.add(ped);
      const value = 35 + Math.floor(((ped.x * 17 + ped.y * 31) % 115 + 115) % 115);
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.045, 0.16), new THREE.MeshStandardMaterial({ color: 0x9a7840, metalness: 0.25, roughness: 0.72 }));
      mesh.position.set(ped.x, surfaceHeight(ped.x, -ped.y) + 0.18, -ped.y);
      mesh.rotation.y = ((ped.x + ped.y) * 0.07) % Math.PI;
      this.scene.add(mesh);
      this.wallets.push({ x: ped.x, y: ped.y, value, mesh });
      if (this.wallets.length > 256) {
        const oldest = this.wallets.shift()!;
        this.scene.remove(oldest.mesh);
        oldest.mesh.geometry.dispose();
        (oldest.mesh.material as THREE.Material).dispose();
      }
    }
    let nearbyWallet = false;
    const playerX = this.player.position.x, playerY = -this.player.position.z;
    for (let i = this.wallets.length - 1; i >= 0; i--) {
      const wallet = this.wallets[i];
      wallet.mesh.rotation.y += dt * 0.7;
      wallet.mesh.position.y += Math.sin(this.clockSeconds * 2.4 + i) * dt * 0.025;
      const distance = Math.hypot(wallet.x - playerX, wallet.y - playerY);
      if (distance < 3.2) nearbyWallet = true;
      if (this.walletPickupRequested && distance < 3.2) {
        this.cash += wallet.value;
        this.scene.remove(wallet.mesh);
        wallet.mesh.geometry.dispose();
        (wallet.mesh.material as THREE.Material).dispose();
        this.wallets.splice(i, 1);
      }
    }
    this.walletPickupRequested = false;

    // 3. Traffic reads the pedestrian grid, follows real road edges, observes signal phases,
    //    keeps headway and yields to police sirens.
    this.traffic.update(dt, car, this.clockSeconds, eye, this.crowd);

    // 4. Police pursues and charges the player for collisions/red lights/speeding. Contacts are
    //    resolved before rendering so the car and NPCs never visually lag one physics step behind.
    this.police.update(dt, car, this.crowd, this.clockSeconds, this.traffic, nightFactor(this.gameHours));
    for(const unit of this.services.active)if(unit.status!=="finished")this.serviceVehicles.apply(unit.mesh,unit.type);
    this.services.update(dt, {...car,x:this.player.position.x,y:-this.player.position.z}, this.clockSeconds);

    this.police.resolveContacts(car, this.traffic);
    this.traffic.collideWith(car);
    this.player.resolveMovingVehicleContacts();
    bodies = this.vehicleBodies.update(true);
    this.crowd.resolveContacts(bodies);

    // Busted is consumed here, just like the donor game's main loop. Keep the simulation object
    // stable so vehicle-body snapshots retain their player reference through a respawn.
    if (this.police.state.busted && this.spawn && !this.vitals.dead) {
      this.police.state.busted = false;
      this.player.setSpawn(this.spawn.x, -this.spawn.y, this.spawn.heading);
    }

    const speedLoss=beforeSpeed-Math.hypot(car.vx??0,car.vy??0);
    if(!this.player.isOnFoot&&speedLoss>7)this.player.onDamage((speedLoss-7)*3,'Столкновение',new THREE.Vector3(0,0,1));
    if(car.inWater&&car.waterTime>3)this.player.onDamage(15,'Вода',new THREE.Vector3(0,0,1));
    if(this.vitals.dead&&this.vitals.deathTime>5&&this.spawn){this.cash=Math.max(0,this.cash-100);this.vitals=createVitals();this.player.setSpawn(this.spawn.x,-this.spawn.y,this.spawn.heading);Object.assign(this.police.state,{stars:0,heat:0,cornered:0,busted:false,message:""});}
    this.weapons.disabled=this.vitals.dead||!!this.player.transportKind||this.player.isTransferringVehicle;
    // 5. Publish final transforms, then render the streamed city and instanced traffic/crowd.
    this.player.setCombatState(this.weapons.combatState);
    this.player.updatePresentation(dt);
    this.weapons.update(dt);
    this.interiors?.update(dt);
    if(this.interiors?.active){this.citizens?.close();this.weapons.disabled=true;this.weapons.update(0);this.renderer.render(this.interiors.scene,this.camera);return;}
    this.citizens?.update(dt,this.player.position,this.player.isOnFoot,this.vitals.dead,this.weapons.combatState.armed);
    this.story?.update(dt,this.player.position,this.player.isOnFoot,this.vitals.dead,this.player.speedKmh);
    const playerPosition = this.player.position;
    TerrainBuilder.update(playerPosition.x, playerPosition.z);
    this.roadFurniture.update(playerPosition.x,playerPosition.z,this.world,this.signals,this.clockSeconds);
    this.roadContinuity.update(playerPosition.x,playerPosition.z,this.world,this.quality==="low"?650:this.quality==="medium"?1100:1600);
    if(PRESETS[this.preset].details)this.groundDetails.update(playerPosition.x,playerPosition.z,this.world,this.constrainedDevice||this.quality==="low");
    this.textureQuality.update(this.scene,PRESETS[this.preset].texture,this.clockSeconds);
    this.aircraft.update(dt,(this.player.isOnFoot||this.player.transportKind)?this.player.pedestrian.position:this.player.object.position);
    if(!this.streamingUpdate)this.streamingUpdate=this.chunks.update(playerPosition).catch(error => console.warn("Chunk streaming update failed", error)).finally(()=>{this.streamingUpdate=null;});
    const actorCars=[...this.traffic.cars,...this.police.cops.map((cop:any)=>({...cop.car,ox:0,oy:0,face:cop.car.heading,spin:0,police:true}))];
    this.crowd.refreshElevations?.();
    const near=this.nearActors?.update(playerPosition,actorCars,this.crowd.peds,dt,this.quality,car.destroyed?car:undefined);
    this.traffic.render(near?.vehicles,dt);
    this.crowd.render(this.distantCrowd.update(playerPosition,this.crowd.peds,near?.people,dt,this.constrainedDevice));
    this.police.cops.forEach((cop:any,index:number)=>{cop.mesh.visible=!near?.vehicles.has(this.traffic.cars.length+index);});
    const latestService = [...this.services.active].reverse().find((service: any) => service.status !== "finished");
    this.emitHud({
      ...playerPosition,
      speedKmh: this.player.speedKmh,
      stars: this.police.state.stars,
      message: this.police.state.message,
      drifting: this.player.isDrifting,
      bustProgress: this.police.state.cornered / 8,
      cars: this.traffic.cars.length,
      peds: this.crowd.peds.length,
      roadName: this.player.roadName,
      gameHours: this.gameHours,
      serviceStatus: latestService ? `${latestService.spec.label} · ${latestService.status === "arrived" ? "прибыла" : "в пути"}` : null,
      health:this.vitals.health,armor:this.vitals.armor,stamina:this.vitals.stamina,dead:this.vitals.dead,hurt:this.vitals.hurt,
      cash: this.cash,
      nearbyWallet,
      isOnFoot: this.player.isOnFoot,
      nearVehicle: this.player.isOnFoot && (this.player.nearTransport||Math.hypot(playerX - car.x, playerY - car.y) < 5.5)
    });
    const weather=this.weather.update(dt,(this.player.isOnFoot||this.player.transportKind)?this.player.pedestrian.position:this.player.object.position,this.constrainedDevice);
    updateVegetationWind(this.clockSeconds,weather.rain);
    this.atmosphere.setCloud(weather.cloud);setRoadWetness(weather.wetness);TerrainBuilder.setWeather(weather.wetness,weather.temperature);
    this.atmosphere.update(this.gameHours, this.camera.position, (this.player.isOnFoot||this.player.transportKind) ? this.player.pedestrian.position : this.player.object.position);
    this.skidMarks.update(car.x, car.y, car.heading, this.player.object.position.y,
      this.quality !== "low" && !this.player.isOnFoot && this.player.isDrifting && this.player.speedKmh > 18 && !car.inWater && !car.airborne);
    this.scene.environmentIntensity = THREE.MathUtils.lerp(.16, .82, 1 - nightFactor(this.gameHours));
    this.collisionDebug.update(car,dt);
    updateWater(this.clockSeconds);
    this.waterPass.capture(this.renderer,this.scene,this.camera,this.quality!=="low"&&this.renderBudget.scale>=.75&&!this.constrainedDevice);
    this.screenRays.capture(this.renderer,this.scene,this.camera);
    if (this.composer&&(this.quality!=="low"||this.screenRays.enabled)) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
  };

  private resize = () => {
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(innerWidth, innerHeight);
    this.setGraphicsQuality(this.preset);
  };
}
