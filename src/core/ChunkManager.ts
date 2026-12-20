import {parkLandscape} from "../render/ParkLandscape";
import {isConstrainedDevice} from "../render/device-profile.js";
import {roadUV,dashIntervals} from "../world/road-layout.js";
import {getStradaSurfaceTiles} from "../render/StradaSurfaceTiles";
import {enhanceStreetMaterial} from "../render/StreetMaterials";
import {featurePOI} from "../world/map-poi.js";
import * as THREE from "three";
import { benchColliders,railColliders } from "../world/map-style.js";
import { ArchitectureKit } from "../render/ArchitectureKit";
import { createVegetation } from "../render/Vegetation";
import { mapBuildingUV } from "../render/BuildingUV.js";
import { createFacadeMaterial } from "../render/FacadeMaterials";
import { waterMaterial } from "../render/WaterSurface";
import { retailDetails, bridgeDetails, parkBench } from "../world/MapDetails";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { AssetFactory } from "./AssetFactory";
import { getPBRTextureLibrary, type PBRTextureLibrary, type PBRTexturePair } from "../render/PBRTextureLibrary";
import { buildBuildingDetailData } from "../render/BuildingDetails.js";
import type { WorldPosition } from "../types";
import { TerrainBuilder } from "../world/TerrainBuilder";
import { drapeGeometry } from "../lux/render/terrain-mesh.js";
import { sanitizePolygonRing } from "../world/polygon-safety.js";
import { ARCHITECTURE_LOD_CELL_SIZE, architectureLodCellKey, architectureLodSwitchDistance } from "../render/architecture-lod.js";

type Point = { x: number; z: number };
type Feature = {
  type: string;
  id: string;
  geometry: Point[];
  height?: number;
  width?: number;
  roadOffset?:number;
  name?: string;
  tags?: Record<string, string>;
};
type ChunkData = { features?: Feature[] };
type WorldIndex = { chunks: string[]; chunkSize?: number; files?: Record<string, string>; bundles?: Record<string, string> };
type CollisionWorld = { registerPropChunk?:(key:string,props:any[])=>number;unregisterPropChunk?:(key:string)=>void; onRoad?: (x: number, y: number, margin?: number) => boolean; registerBuildingChunk?: (chunkId: string, buildings: Array<{ pts: [number, number][]; h: number }>) => number; unregisterBuildingChunk?: (chunkId: string) => number };
type RoadSegment = { a: Point; b: Point; tags?: Record<string, string> };
type Loaded = { group: THREE.Group; features: number; data: ChunkData; roads: RoadSegment[]; detailed: boolean; id?:string; detailPending?: boolean };
type LoadJob = { id: string; resolve: () => void; reject: (error: unknown) => void };
type GeometryBatch = {
  material: THREE.Material | THREE.Material[];
  geometries: THREE.BufferGeometry[];
  castShadow: boolean;
  receiveShadow: boolean;
};
export type RoadSpawn = { x: number; z: number; yaw: number; distance: number };

const drapeSurface = drapeGeometry as unknown as (geometry: THREE.BufferGeometry, offset?: number | null) => void;
export const roadMaterial = new THREE.MeshStandardMaterial({ map: AssetFactory.asphalt(), roughness: 0.98 });
export function setRoadWetness(value:number){roadMaterial.roughness=THREE.MathUtils.lerp(.98,.32,value);roadMaterial.color.setScalar(1-value*.28);}
enhanceStreetMaterial(roadMaterial);
const dirtRoadMaterial = new THREE.MeshStandardMaterial({ color: 0x81735d, roughness: 1 });
const roadMarking = new THREE.MeshBasicMaterial({ color: 0xe6dfc9, side: THREE.DoubleSide });
const curbMaterial = new THREE.MeshStandardMaterial({ color: 0x777b76, roughness: 0.95 });
const buildingDetailMaterials = {
  glass: new THREE.MeshPhysicalMaterial({
    color: 0x456b7a, metalness: 0.18, roughness: 0.16,
    clearcoat: 0.9, clearcoatRoughness: 0.12, side: THREE.DoubleSide
  }),
  litGlass: new THREE.MeshPhysicalMaterial({
    color: 0x71624a, emissive: 0xffb86a, emissiveIntensity: 0.02,
    metalness: 0.04, roughness: 0.22, clearcoat: 0.72, side: THREE.DoubleSide
  }),
  frame: new THREE.MeshStandardMaterial({ color: 0xb7b8b2, roughness: 0.78, side: THREE.DoubleSide }),
  balcony: new THREE.MeshStandardMaterial({ color: 0x9a9b91, roughness: 0.92, side: THREE.DoubleSide }),
  rail: new THREE.MeshStandardMaterial({ color: 0x303a3d, metalness: 0.62, roughness: 0.43, side: THREE.DoubleSide }),
  roof: new THREE.MeshStandardMaterial({ color: 0x565e5e, metalness: 0.34, roughness: 0.68, side: THREE.DoubleSide }),
  panel: new THREE.MeshStandardMaterial({ color: 0x777d78, roughness: 0.96, side: THREE.DoubleSide })
};

export function setBuildingDetailLighting(hours: number) {
  const night = hours < 5 ? 1 : hours < 7 ? 1 - (hours - 5) / 2 :
    hours < 17.5 ? 0 : hours < 21 ? (hours - 17.5) / 3.5 : 1;
  buildingDetailMaterials.litGlass.emissiveIntensity = 0.02 + night * 1.15;
  buildingDetailMaterials.glass.envMapIntensity = 0.8 + night * 0.15;
}

function makeBuildingDetailMesh(
  positions: Float32Array,
  normals: Float32Array,
  material: THREE.Material,
  name: string
) {
  if (!positions.length) return null;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}
type BuildingEra = "soviet" | "modern" | "historic";
const facadePalettes: Record<BuildingEra, [string,string][]> = {
  soviet: [["#b9b6a8","#888b82"],["#c1bba9","#8e8d82"],["#a9b0a7","#777f7b"],["#c6bda8","#989184"]],
  modern: [["#aeb9b8","#596b70"],["#c6c7bd","#78858a"],["#b7c3c4","#526d78"],["#d0c9b8","#8e9692"]],
  historic: [["#c9b99c","#9d8064"],["#d1c2a8","#9b8872"],["#b9a58f","#827568"],["#d3c7b1","#a28f78"]]
};
type BuildingStyles = Record<BuildingEra, THREE.Material[][]>;
let buildingStyles: BuildingStyles | null = null;

function bindSurface(material: THREE.MeshStandardMaterial, surface: PBRTexturePair | undefined, repeat: number) {
  if (!surface) return;
  material.map = surface.color.clone();
  material.normalMap = surface.normal.clone();
  material.roughnessMap = surface.material?.clone() ?? null;
  for (const texture of [material.map, material.normalMap, material.roughnessMap]) {
    if (!texture) continue;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(repeat, repeat);
    texture.anisotropy = 8;
  }
  material.color.set(0xffffff);
  material.normalScale.set(.52, .52);
  material.needsUpdate = true;
}

function createBuildingStyles(library: PBRTextureLibrary | null,windows?:CanvasImageSource[],roofs?:THREE.Texture[]): BuildingStyles {
  const surfaceByEra: Record<BuildingEra, ("brick" | "stucco" | "concrete" | "siding")[]> = {
    soviet: ["concrete", "concrete", "stucco", "concrete"],
    modern: ["concrete", "stucco", "siding", "concrete"],
    historic: ["brick", "stucco", "siding", "brick"]
  };
  return Object.fromEntries((Object.keys(facadePalettes) as BuildingEra[]).map(era => [
    era,
    facadePalettes[era].map(([wall, roof], index) => {
      const seed = 71 + index * 37 + (era === "modern" ? 500 : era === "historic" ? 900 : 0);
      const surface = library?.facades[surfaceByEra[era][index % surfaceByEra[era].length]];
      const image = surface?.color.image as CanvasImageSource | undefined;
      const baseMap = AssetFactory.facade(seed, wall, era, image,windows?.[index%windows.length]);
      const facade = createFacadeMaterial(
        baseMap, seed, era, era === "modern" ? 0.62 : 0.9,
        era === "modern" ? 0.12 : 0, surface?.normal
      );
      facade.userData.authoredWindows=!!windows?.length;
      return [facade, new THREE.MeshStandardMaterial({ map:roofs?.[era==="historic"?0:1],color:roofs?0xffffff:roof, roughness: 0.96 })];
    })
  ])) as unknown as BuildingStyles;
}

const buildingStylesReady = Promise.all([getPBRTextureLibrary(),getStradaSurfaceTiles().catch(()=>null)]).then(([library,tiles]) => {
  buildingStyles = createBuildingStyles(library,tiles?.windows,tiles?.roofs);
  if(tiles){curbMaterial.map=tiles.paving;curbMaterial.color.setHex(0xa1a49e);curbMaterial.needsUpdate=true;}
  bindSurface(roadMaterial, library.asphalt, 2.8);
  bindSurface(dirtRoadMaterial, library.terrain.dirt, 2.8);
  bindSurface(parkMaterial, library.terrain.grass, 0.4);
  bindSurface(sandMaterial, library.terrain.sand, 0.4);
  return buildingStyles;
}).catch(error => {
  console.warn("[render] PBR texture library unavailable; keeping procedural materials.", error);
  buildingStyles = createBuildingStyles(null);
  return buildingStyles;
});

function classifyBuilding(feature: Feature): BuildingEra {
  const tags = feature.tags ?? {};
  const yearText = tags.start_date ?? tags["building:year"] ?? tags["year_built"] ?? tags["construction:year"] ?? "";
  const year = Number((yearText.match(/(?:18|19|20)\d{2}/) ?? [])[0] ?? 0);
  if (year >= 2000) return "modern";
  if (year > 0 && year < 1992) return "soviet";
  const levels = Number(tags["building:levels"] ?? 0);
  const kind = tags.building ?? "";
  if (levels >= 5 || (kind === "apartments" && levels >= 3)) return "soviet";
  if (kind === "apartments" || kind === "commercial" || kind === "office" || kind === "retail") return "modern";
  if (kind === "house" || kind === "detached" || kind === "terrace" || kind === "civic") return "historic";
  return "soviet";
}
const parkMaterial = new THREE.MeshStandardMaterial({ color: 0x547b55, roughness: 1 });
const sandMaterial = new THREE.MeshStandardMaterial({ color: 0xcbb88d, roughness: 1, side: THREE.DoubleSide });
const lampMaterial = new THREE.MeshStandardMaterial({ color: 0x394244, metalness: 0.55, roughness: 0.5 });
const poiMaterial = new THREE.MeshStandardMaterial({ color: 0xe4bd67, emissive: 0x332008 });

// A 3×3 render window is streamed around the player; two extra rings are retained briefly.
const preloadRadius = 2;
const renderRadius = 1;
const yieldToBrowser = () => new Promise<void>(resolve => setTimeout(resolve, 0));

async function readJsonAsset<T>(response: Response, compressed: boolean): Promise<T> {
  if (!compressed) return await response.json() as T;
  if (!response.body || typeof DecompressionStream === "undefined") throw new Error("Браузер не поддерживает распаковку gzip. Обновите Firefox или Chrome.");
  return await new Response(response.body.pipeThrough(new DecompressionStream("gzip"))).json() as T;
}

export class ChunkManager {
  private mapFeaturesCache:{pois:any[];buildings:any[]}|null=null;
  private loaded = new Map<string, Loaded>();
  private pending = new Map<string, Promise<void>>();
  private loadQueue: LoadJob[] = [];
  private activeLoads = 0;
  private readonly maxConcurrentLoads = 3;
  private failedUntil = new Map<string, number>();
  private available = new Set<string>();
  private bundleFiles = new Map<string, string>();
  // Fetches stay parallel; CPU-heavy Three.js geometry construction is serialized below.
  private buildTail: Promise<void> = Promise.resolve();
  private indexReady = false;
  private useIndex = false;
  private center = "";
  private target = "";
  private loading: Promise<void> | null = null;
  private totalFeatures = 0;
  private chunkSize = 500;
  // The spawn cell is loaded before gameplay; neighbouring cells are scheduled independently after start.
  private deferredRingPending = false;
  private scheduledCenter = "";
  private scheduledAt = 0;
  private abortController = new AbortController();
  private disposed = false;
  private architecture=new ArchitectureKit();
  private architectureReady:Promise<void>|null=null;
  private collisionWorld: CollisionWorld | null = null;
  private progressCallback: ((message: string,fraction?:number) => void) | null = null;

  constructor(private scene: THREE.Scene) {}

  setCollisionWorld(world: CollisionWorld) {
    this.collisionWorld = world;
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.abortController.abort();
    this.architecture.dispose();
    for (const [id, { group }] of this.loaded) {
      this.collisionWorld?.unregisterBuildingChunk?.(id);
      this.collisionWorld?.unregisterPropChunk?.(id+":base");this.collisionWorld?.unregisterPropChunk?.(id+":detail");
      this.scene.remove(group);
      group.traverse(object => { if (object instanceof THREE.Mesh) object.geometry.dispose(); });
    }
    this.loaded.clear();this.mapFeaturesCache=null;
    for (const job of this.loadQueue.splice(0)) {
      this.pending.delete(job.id);
      job.reject(new Error("Chunk loading cancelled"));
    }
    this.totalFeatures = 0;
  }

  private queueLoad(id: string, priority = false) {
    if(this.loaded.has(id))return Promise.resolve();
    const existing = this.pending.get(id);
    if (existing) {
      // Promote a prefetched cell when the player actually enters it.
      if (priority) {
        const queuedIndex = this.loadQueue.findIndex(job => job.id === id);
        if (queuedIndex > 0) this.loadQueue.unshift(...this.loadQueue.splice(queuedIndex, 1));
      }
      return existing;
    }

    let resolveTask!: () => void;
    let rejectTask!: (error: unknown) => void;
    const task = new Promise<void>((resolve, reject) => {
      resolveTask = resolve;
      rejectTask = reject;
    });
    this.pending.set(id, task);
    const job = { id, resolve: resolveTask, reject: rejectTask };
    if (priority) this.loadQueue.unshift(job);
    else this.loadQueue.push(job);
    this.pumpLoadQueue();
    return task;
  }

  private pumpLoadQueue() {
    while (!this.disposed && this.activeLoads < this.maxConcurrentLoads && this.loadQueue.length) {
      const job = this.loadQueue.shift()!;
      this.activeLoads++;
      void this.load(job.id)
        .then(() => {
          this.failedUntil.delete(job.id);
          job.resolve();
        })
        .catch(error => {
          this.failedUntil.set(job.id, Date.now() + 5000);
          job.reject(error);
        })
        .finally(() => {
          this.pending.delete(job.id);
          this.activeLoads--;
          this.pumpLoadQueue();
        });
    }
  }

  private scheduleBuild(task: () => Promise<void>) {
    const next = this.buildTail.then(task);
    this.buildTail = next.catch(() => {});
    return next;
  }

  private skipMappedFeature(feature: Feature) {
    if (!this.collisionWorld?.onRoad || !["tree", "lamp"].includes(feature.type)) return false;
    const point = feature.geometry[0];
    return !!point && this.collisionWorld.onRoad(point.x, -point.z, feature.type === "tree" ? 0.1 : 0.05);
  }

  async loadAround(position: WorldPosition, onProgress?: (message: string,fraction?:number) => void) {
    if (this.disposed) throw new Error("Chunk manager has been disposed");
    this.progressCallback = onProgress ?? null;
    try {
      await this.ensureIndex();
      if (this.disposed) return 0;

      const cx = Math.floor(position.x / this.chunkSize);
      const cz = Math.floor(position.z / this.chunkSize);
      const id = `${cx}:${cz}`;
      const chunkKey = id.replace(":", "_");
      if (this.useIndex && !this.available.has(chunkKey)) {
        throw new Error(`Нет стартового квартала ${chunkKey} в world-index.json. Проверьте сборку карты.`);
      }

      // Startup is intentionally a single-cell operation. Do not route it through the
      // neighbourhood transition: one slow or broken neighbour must never hold the game boot.
      this.target = id;
      const task = this.queueLoad(id, true);
      this.loading = task;
      try {
        await task;
      } finally {
        if (this.loading === task) this.loading = null;
      }
      if (this.disposed) return 0;

      this.center = id;
      this.deferredRingPending = true;
      this.scheduledCenter = "";
      this.progressCallback?.(`Стартовый квартал ${chunkKey} подключён · ${this.totalFeatures.toLocaleString("ru-RU")} объектов. Остальные загрузятся в фоне…`);
      return this.totalFeatures;
    } finally {
      // The callback belongs to the loading screen only. Background streaming must not
      // keep mutating a stale startup overlay after the game has entered the world.
      this.progressCallback = null;
    }
  }

  /** Only the bounded visible start neighbourhood, never the entire city. */
  async prepareNeighbourhood(position:WorldPosition,onProgress:(message:string)=>void=()=>{}){
    await this.ensureIndex();const cx=Math.floor(position.x/this.chunkSize),cz=Math.floor(position.z/this.chunkSize);this.target=`${cx}:${cz}`;
    const ids:string[]=[];for(let x=cx-1;x<=cx+1;x++)for(let z=cz-1;z<=cz+1;z++){const id=`${x}:${z}`;if(!this.useIndex||this.available.has(id.replace(':','_')))ids.push(id);}
    for(let i=0;i<ids.length;i++){onProgress(`Подготавливаем стартовые кварталы · ${i+1}/${ids.length}`);await this.queueLoad(ids[i],true);}
    this.center=this.target;this.deferredRingPending=false;this.refreshVisibility();this.prune();this.scheduledCenter=this.center;this.scheduledAt=Date.now();
  }

  async update(position: WorldPosition, force = false) {
    if (this.disposed) return;
    await this.ensureIndex();
    if (this.disposed) return;
    const cx = Math.floor(position.x / this.chunkSize);
    const cz = Math.floor(position.z / this.chunkSize);
    this.target = `${cx}:${cz}`;

    // Current-cell loading is the only awaited part of a transition. Neighbours are
    // queued independently so a single slow request cannot block the rest of the city.
    if (this.loading) {
      await this.loading;
      return;
    }
    if (!force && this.target === this.center && !this.deferredRingPending) {
      this.scheduleNeighbourhood(this.center);
      return;
    }

    const task = this.loadTargetRing();
    this.loading = task;
    try {
      await task;
    } finally {
      if (this.loading === task) this.loading = null;
    }
  }

  nearestRoad(x: number, z: number, maxDistance = 1500): RoadSpawn | null {
    let best: RoadSpawn | null = null;
    const excluded = new Set(["footway", "path", "steps", "pedestrian", "cycleway", "bridleway"]);
    for (const chunk of this.loaded.values()) {
      for (const road of chunk.roads) {
        const highway = road.tags?.highway ?? "";
        if (excluded.has(highway)) continue;
        const dx = road.b.x - road.a.x, dz = road.b.z - road.a.z;
        const lengthSq = dx * dx + dz * dz;
        if (lengthSq < 0.01) continue;
        const t = THREE.MathUtils.clamp(((x - road.a.x) * dx + (z - road.a.z) * dz) / lengthSq, 0, 1);
        const px = road.a.x + dx * t, pz = road.a.z + dz * t;
        const distance = Math.hypot(x - px, z - pz);
        if (distance <= maxDistance && (!best || distance < best.distance)) {
          best = { x: px, z: pz, yaw: Math.atan2(dx, dz), distance };
        }
      }
    }
    return best;
  }

  private async ensureIndex() {
    this.architectureReady ??= this.architecture.load().catch(error=>console.warn("Authored architecture unavailable; keeping OSM fallback",error));
    await Promise.all([buildingStylesReady,this.architectureReady]);
    if (this.indexReady) return;
    try {
      const response = await fetch(`${import.meta.env.BASE_URL}data/world-index.json`, { cache: "no-cache", signal: AbortSignal.any([this.abortController.signal, AbortSignal.timeout(20000)]) });
      if (!response.ok) throw new Error(`HTTP ${response.status} loading world-index.json`);
      const index = await response.json() as WorldIndex;
      if (!Array.isArray(index.chunks)) throw new Error("world-index.json has an invalid chunks list");
      this.available = new Set(index.chunks);
      this.bundleFiles = new Map(Object.entries(index.files ?? index.bundles ?? {}));
      this.chunkSize = index.chunkSize ?? 500;
      this.useIndex = true;
      this.indexReady = true;
    } catch (error) {
      // Keep indexReady false: a transient network failure must be retryable on the next attempt.
      this.indexReady = false;
      throw new Error(`Не удалось загрузить индекс карты: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  private async loadTargetRing() {
    while (!this.disposed && this.target) {
      const target = this.target;
      const chunkKey = target.replace(":", "_");

      // Only the cell the player is entering is on the critical path. Keep the old
      // visible window until this cell is ready; every surrounding cell is background work.
      if (this.useIndex && this.available.has(chunkKey) && !this.loaded.has(target)) {
        const retryAt = this.failedUntil.get(target) ?? 0;
        if (retryAt > Date.now()) return;
        await this.queueLoad(target, true);
      }
      if (this.disposed) return;
      if (this.target !== target) continue;

      this.center = target;
      this.deferredRingPending = false;
      this.refreshVisibility();
      this.prune();
      this.scheduledCenter = "";
      this.scheduleNeighbourhood(target);
      return;
    }
  }

  private scheduleNeighbourhood(center: string) {
    if (!center || this.disposed) return;
    const now = Date.now();
    if (this.scheduledCenter === center && now - this.scheduledAt < 750) return;
    this.scheduledCenter = center;
    this.scheduledAt = now;

    const [cx, cz] = center.split(":").map(Number);
    for (let x = cx - 1; x <= cx + 1; x++) {
      for (let z = cz - 1; z <= cz + 1; z++) {
        const id = `${x}:${z}`;
        if (id === center || this.loaded.has(id) || this.pending.has(id)) continue;
        if (this.useIndex && !this.available.has(id.replace(":", "_"))) continue;
        if ((this.failedUntil.get(id) ?? 0) > now) continue;

        void this.queueLoad(id).then(() => {
          if (this.disposed) return;
          // Each chunk becomes visible as soon as its own build finishes. There is no
          // Promise.all barrier for the whole 3×3 area.
          this.refreshVisibility();
        }).catch(error => {
          console.warn(`Background Sochi chunk ${id} will be retried after a short cooldown`, error);
        });
      }
    }
  }

  private async load(id: string) {
    try {
      const chunkKey = id.replace(":", "_");
      let data: ChunkData | undefined;
      const filePath = this.bundleFiles.get(chunkKey);
      this.progressCallback?.(`Загружаем данные квартала ${chunkKey}…`);
      if (filePath) {
        const response = await fetch(`${import.meta.env.BASE_URL}data/${filePath}`, { cache: "default", signal: AbortSignal.any([this.abortController.signal, AbortSignal.timeout(60000)]) });
        if (!response.ok) throw new Error(`HTTP ${response.status} loading ${filePath}`);
        const parsed = await readJsonAsset<ChunkData | Record<string, ChunkData>>(response, filePath.endsWith(".gz"));
        // Accept previous 2x2 region bundles while stale CDN/browser indexes are being revalidated.
        const candidate = parsed as ChunkData;
        data = Array.isArray(candidate.features) ? candidate : (parsed as Record<string, ChunkData>)[chunkKey];
      } else {
        const response = await fetch(`${import.meta.env.BASE_URL}data/chunks/${chunkKey}.json`, { cache: "no-cache", signal: AbortSignal.timeout(60000) });
        if (!response.ok) throw new Error(`HTTP ${response.status} loading chunk ${chunkKey}`);
        data = await response.json() as ChunkData;
      }
      if (!data || !Array.isArray(data.features)) throw new Error(`Chunk ${chunkKey} is missing or has an invalid feature list`);
      this.progressCallback?.(`Данные квартала ${chunkKey} загружены · ${data.features.length.toLocaleString("ru-RU")} объектов. Строим…`);
      await this.scheduleBuild(async () => {
        if (this.disposed) return;
        const group = new THREE.Group();
        const roads: RoadSegment[] = [];
        const batches = new Map<string, GeometryBatch>();
        const buildingFootprints: Array<{pts:[number,number][];h:number;base:number;sourceId:string|number}> = [];
        const builtProps:any[]=[];
        let count = 0;
        let processed = 0;
        let skippedPolygons = 0;
        let sliceStarted = performance.now();
        const features = data.features ?? [];
        const detailed = this.isVisible(id);
        const reportProgress = () => this.progressCallback?.(
          `Строим квартал ${chunkKey} · ${processed.toLocaleString("ru-RU")}/${features.length.toLocaleString("ru-RU")} объектов…`,processed/Math.max(1,features.length)
        );
        this.progressCallback?.(`Строим квартал ${chunkKey} · 0/${features.length.toLocaleString("ru-RU")} объектов…`);

        for (const feature of features) {
          if (this.disposed) throw new Error("Chunk loading cancelled");
          if (!this.skipMappedFeature(feature)) {
            if (feature.type === "road" && feature.geometry.length >= 2) {
              roads.push({ a: feature.geometry[0], b: feature.geometry[1], tags: feature.tags });
            }
            if (detailed || !this.isDetailFeature(feature)) {
              try {
                const object = this.buildFeature(feature);
                if (object) {
                  builtProps.push(...this.featureProps(feature),...(object.userData.generatedProps??[]));
                  if(object.userData.buildingCollider)buildingFootprints.push({...object.userData.buildingCollider,sourceId:feature.id});
                  this.collectFeatureGeometry(object, batches, group);
                  count++;
                }
              } catch (error) {
                if (!["building", "park", "water", "beach"].includes(feature.type)) throw error;
                skippedPolygons++;
                if (skippedPolygons <= 5) {
                  console.warn(`Skipped malformed ${feature.type} polygon ${feature.id} in chunk ${chunkKey}`, error);
                }
              }
            }
          }
          // Report only after the current feature has actually been handled. Large OSM rings are
          // simplified before triangulation below, so one bad footprint cannot hold this counter.
          processed++;
          if (processed % 16 === 0 || performance.now() - sliceStarted >= 3) {
            reportProgress();
            await yieldToBrowser();
            sliceStarted = performance.now();
          }
        }
        if (processed && processed % 16 !== 0) reportProgress();

        await this.flushBatchesAsync(group, batches);
        // Baked chunks have no transform animation (tree/water motion is shader-driven).
        // Keep LOD visibility dynamic, but do not rebuild every local matrix every frame.
        group.updateMatrixWorld(true);
        group.traverse(object=>{object.matrixAutoUpdate=false;});
        if(this.disposed){group.traverse(o=>{if(o instanceof THREE.Mesh)o.geometry.dispose();});return;}
        this.collisionWorld?.registerBuildingChunk?.(id, buildingFootprints);
        this.collisionWorld?.registerPropChunk?.(id+":base",builtProps);
        if (skippedPolygons) {
          this.progressCallback?.(`Квартал ${chunkKey}: пропущено сложных контуров · ${skippedPolygons}`);
        }
        const entry: Loaded = { id, group, features: count, data, roads, detailed };
        this.loaded.set(id, entry);this.mapFeaturesCache=null;
        this.totalFeatures += count;
        this.scene.add(group);
        group.visible = this.isVisible(id);
        this.progressCallback?.(`Квартал ${chunkKey} готов · ${count.toLocaleString("ru-RU")} объектов`);
        await yieldToBrowser();
      });
    } catch (error) {
      if (!this.disposed) {
        console.warn(`Could not load Greater Sochi chunk ${id}`, error);
        this.progressCallback?.(`Не удалось загрузить квартал ${id}: ${error instanceof Error ? error.message : String(error)}`);
      }
      throw error;
    }
  }
  private architectureBatches = new WeakMap<THREE.Group, Map<string, Map<string, GeometryBatch>[]>>();
  private treeBatches = new WeakMap<THREE.Group, Map<string, Map<string, GeometryBatch>[]>>();
  private collectFeatureGeometry(object:THREE.Object3D,batches:Map<string,GeometryBatch>,group:THREE.Group){
    if(object.userData.landscape){for(const child of [...object.children])this.collectFeatureGeometry(child,batches,group);return;}
    if(!object.userData.sharedVegetation && !object.userData.lodArchitecture){this.collectGeometry(object,batches);return;}
    const tree=!!object.userData.sharedVegetation;
    let levels:Map<string,GeometryBatch>[]|undefined;
    if(tree){
      // Spatial micro-batches bound LOD error to ~17 m instead of an entire 500 m chunk.
      let cells=this.treeBatches.get(group);
      if(!cells){cells=new Map();this.treeBatches.set(group,cells);}
      const key=`${Math.floor(object.position.x/24)}:${Math.floor(object.position.z/24)}`;
      levels=cells.get(key);
      if(!levels){levels=[new Map(),new Map(),new Map()];cells.set(key,levels);}
    }else{
      // Keep authored buildings local to 192m cells; a whole 500m chunk must not
      // switch every facade together when its aggregate centre crosses the LOD threshold.
      let cells=this.architectureBatches.get(group);
      if(!cells){cells=new Map();this.architectureBatches.set(group,cells);}
      const key=architectureLodCellKey(object.position.x,object.position.z);
      levels=cells.get(key);
      if(!levels){levels=[new Map(),new Map()];cells.set(key,levels);}
    }
    object.updateMatrixWorld(true);
    const lod=object.children.find(o=>o instanceof THREE.LOD) as THREE.LOD;
    for(let i=0;i<levels.length;i++){
      const proxy=new THREE.Group();
      // The far tree level is deliberately empty, including the trunk.
      if(!tree||i<2){
        for(const child of object.children){if(child===lod)continue;const copy=child.clone();copy.applyMatrix4(object.matrix);proxy.add(copy);}
        const level=lod.levels[i].object.clone();level.applyMatrix4(object.matrix);proxy.add(level);
      }
      this.collectGeometry(proxy,levels[i],true);
    }
  }
  private collectGeometry(object: THREE.Object3D, batches: Map<string, GeometryBatch>, shared = false) {
    object.updateMatrixWorld(true);
    object.traverse(child => {
      if (!(child instanceof THREE.Mesh)) return;

      const geometry = child.geometry.clone();
      geometry.applyMatrix4(child.matrixWorld);
      const material = child.material;
      const materialKey = Array.isArray(material) ? material.map(item => item.uuid).join(",") : material.uuid;
      const attributeKey = Object.keys(geometry.attributes).sort().join(",");
      const key = `${materialKey}|${attributeKey}|${geometry.index ? "indexed" : "non-indexed"}`;
      let batch = batches.get(key);
      if (!batch) {
        batch = { material, geometries: [], castShadow: false, receiveShadow: false };
        batches.set(key, batch);
      }
      batch.geometries.push(geometry);
      batch.castShadow ||= child.castShadow;
      batch.receiveShadow ||= child.receiveShadow;
      if(!shared) child.geometry.dispose();
    });
  }

  private mergeBatch(group: THREE.Group, batch: GeometryBatch, geometries: THREE.BufferGeometry[]) {
    const merged = mergeGeometries(geometries, false);
    if (!merged) { for (const geometry of geometries) geometry.dispose(); return; }
    let offset = 0;
    if (Array.isArray(batch.material)) {
      for (const source of geometries) {
        const vertexCount = source.index?.count ?? source.getAttribute("position").count;
        if (source.groups.length) for (const sourceGroup of source.groups) merged.addGroup(offset + sourceGroup.start, sourceGroup.count, sourceGroup.materialIndex);
        else merged.addGroup(offset, vertexCount, 0);
        offset += vertexCount;
      }
    }
    for (const geometry of geometries) geometry.dispose();
    merged.computeBoundingBox(); merged.computeBoundingSphere();
    const mesh = new THREE.Mesh(merged, batch.material);
    mesh.castShadow = batch.castShadow; mesh.receiveShadow = batch.receiveShadow; group.add(mesh);
  }

  private async flushBatchesAsync(group: THREE.Group, batches: Map<string, GeometryBatch>) {
    const architecture=this.architectureBatches.get(group);
    if(architecture){
      this.architectureBatches.delete(group);
      for(const [cell,levels] of architecture){
        const [cellX,cellZ]=cell.split(":").map(Number);
        const anchor={x:(cellX+0.5)*ARCHITECTURE_LOD_CELL_SIZE,z:(cellZ+0.5)*ARCHITECTURE_LOD_CELL_SIZE};
        await this.flushDistanceLevels(group,levels,[0,architectureLodSwitchDistance()],`Architecture cell ${cell}`,anchor);
      }
    }
    const trees=this.treeBatches.get(group);
    if(trees){
      this.treeBatches.delete(group);
      for(const [cell,levels] of trees)await this.flushDistanceLevels(group,levels,[0,85,220],`Tree cell ${cell}`);
    }
    // Keep individual merge operations bounded to prevent multi-second mobile main-thread stalls.
    const mergeBatchSize = 128;
    for (const batch of batches.values()) {
      for (let offset = 0; offset < batch.geometries.length; offset += mergeBatchSize) {
        this.mergeBatch(group, batch, batch.geometries.slice(offset, offset + mergeBatchSize));
        await yieldToBrowser();
      }
    }
  }
  private async flushDistanceLevels(group:THREE.Group,levels:Map<string,GeometryBatch>[],distances:number[],name:string,anchor?:{x:number;z:number}){
    const lod=new THREE.LOD();lod.name=name;
    for(let i=0;i<levels.length;i++){
      const level=new THREE.Group();await this.flushBatchesAsync(level,levels[i]);
      lod.addLevel(level,distances[i],.1);
    }
    const bounds=new THREE.Box3().setFromObject(lod),boundsCenter=bounds.getCenter(new THREE.Vector3());
    const center=anchor?new THREE.Vector3(anchor.x,boundsCenter.y,anchor.z):boundsCenter;
    lod.position.copy(center);for(const level of lod.levels)level.object.position.sub(center);
    group.add(lod);
  }
  private refreshVisibility() {
    for (const [id, entry] of this.loaded) {
      const visible = this.isVisible(id);
      entry.group.visible = visible;
      if (visible && !entry.detailed && !entry.detailPending) {
        entry.detailPending = true;
        void this.addDetailObjects(entry).catch(error => console.warn("Could not add chunk details " + id, error));
      }
    }
  }

  private async addDetailObjects(entry: Loaded) {
    const batches = new Map<string, GeometryBatch>();
    const builtProps:any[]=[];
    let added = 0, processed = 0, sliceStarted = performance.now();
    for (const feature of entry.data.features ?? []) {
      if (this.disposed) throw new Error("Chunk detail build cancelled");
      processed++;
      if (processed % 32 === 0 || performance.now() - sliceStarted >= 3) {
        await yieldToBrowser();
        sliceStarted = performance.now();
      }
      if (!this.isDetailFeature(feature) || this.skipMappedFeature(feature)) continue;
      const object = this.buildFeature(feature);
      if (!object) continue;
      builtProps.push(...this.featureProps(feature),...(object.userData.generatedProps??[]));
      this.collectFeatureGeometry(object, batches, entry.group);
      added++;
    }
    await this.flushBatchesAsync(entry.group, batches);
    if(this.disposed||(entry.id&&this.loaded.get(entry.id)!==entry)){entry.group.traverse(o=>{if(o instanceof THREE.Mesh)o.geometry.dispose();});return;}
    if(entry.id)this.collisionWorld?.registerPropChunk?.(entry.id+":detail",builtProps);
    entry.features += added;
    this.totalFeatures += added;
    entry.detailed = true;
    entry.detailPending = false;
  }

  private isDetailFeature(feature: Feature) {
    return feature.type === "tree" || feature.type === "lamp" || feature.type === "signal" || feature.type === "poi";
  }

  private isVisible(id: string) {
    const target = this.target || this.center;
    if (!target) return true;
    const [cx, cz] = target.split(":").map(Number);
    const [x, z] = id.split(":").map(Number);
    return Math.abs(x - cx) <= renderRadius && Math.abs(z - cz) <= renderRadius;
  }

  private prune() {
    if (!this.center) return;
    const [cx, cz] = this.center.split(":").map(Number);
    for (const [id, value] of this.loaded) {
      const [x, z] = id.split(":").map(Number);
      if (Math.abs(x - cx) <= preloadRadius && Math.abs(z - cz) <= preloadRadius) continue;
      this.collisionWorld?.unregisterBuildingChunk?.(id);
      this.collisionWorld?.unregisterPropChunk?.(id+":base");this.collisionWorld?.unregisterPropChunk?.(id+":detail");
      this.scene.remove(value.group);
      value.group.traverse(object => {
        if (object instanceof THREE.Mesh) object.geometry.dispose();
      });
      this.totalFeatures -= value.features;
      this.loaded.delete(id);this.mapFeaturesCache=null;
    }
  }

  private featureProps(feature:Feature):any[]{
    const p=feature.geometry[0];if(!p)return [];
    const base=TerrainBuilder.heightAt(p.x,p.z),common={x:p.x,y:-p.z,ref:{y:base},id:feature.id};
    if(feature.type==='tree'){
      const seed=Math.abs(Number(feature.id)||1),height=THREE.MathUtils.clamp(feature.height??(5.5+seed%7*.65),3.5,16);
      return [{...common,kind:'tree',r:height*.044,height}];
    }
    if(feature.type==='lamp')return [{...common,kind:'lamp',r:.095,height:6.5}];
    if(feature.type==='signal')return [{...common,kind:'sign',r:.065,height:3.4}];
    if(feature.type==='poi'&&feature.tags?.amenity==='bench')return benchColliders(p.x,-p.z).map((prop:any,index:number)=>({...prop,id:feature.id+':'+index,ref:{y:base}}));
    if(feature.type==='poi')return [{...common,kind:'sign',r:.045,height:2.2}];
    if(feature.type==='road'&&feature.tags?.bridge&&!['no','false'].includes(feature.tags.bridge)&&(!feature.tags.tunnel||feature.tags.tunnel==='no'))
      return railColliders(p,feature.geometry[1],feature.width??5,(x:number,z:number)=>TerrainBuilder.roadHeightAt(x,z,feature.tags)).map((prop:any,index:number)=>({...prop,id:feature.id+':'+index}));
    return [];
  }

  getMapFeatures(){
    if(this.mapFeaturesCache)return this.mapFeaturesCache;
    const pois:any[]=[],buildings:any[]=[];
    for(const entry of this.loaded.values())for(const feature of entry.data.features??[]){
      const poi=featurePOI(feature);if(poi)pois.push(poi);
      if(feature.type==='building')buildings.push({id:feature.id,name:feature.name,tags:feature.tags,height:feature.height,pts:feature.geometry,kind:poi?.kind??null});
    }
    return this.mapFeaturesCache={pois,buildings};
  }

  private buildFeature(feature: Feature): THREE.Object3D | null {
    const points = feature.geometry;
    if (!points?.length) return null;
    if (feature.type === "road" && points.length >= 2) return this.buildRoad(points[0], points[1], feature.width ?? 5, feature.tags,feature.roadOffset);
    if (feature.type === "coast" && points.length >= 2) return this.buildCoast(points[0], points[1], feature.width ?? 4500);
    if ((feature.type === "building" || feature.type === "park" || feature.type === "water" || feature.type === "beach") && points.length >= 4) {
      return this.buildPolygon(feature);
    }
    const point = points[0], y = TerrainBuilder.heightAt(point.x, point.z);
    if (feature.type === "tree") return this.buildTree(feature, point, y);
    if (feature.type === "lamp") {
      const lamp = new THREE.Group();
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.095, 6.5, 7), lampMaterial);
      pole.position.set(point.x, y + 3.25, point.z);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.1, 0.1), lampMaterial);
      arm.position.set(point.x + 0.34, y + 6.35, point.z);
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.16, 0.32), lampMaterial);
      head.position.set(point.x + 0.68, y + 6.29, point.z);
      lamp.add(pole, arm, head);
      return lamp;
    }
    if (feature.type === "signal") {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 3.4, 7), lampMaterial);
      post.position.set(point.x, y + 1.7, point.z);
      return post;
    }
    if (feature.type === "poi" && feature.tags?.amenity === "bench") return parkBench(point.x, point.z);
    if (feature.type === "poi") {
      const marker = new THREE.Group();
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 2.2, 6), lampMaterial);
      post.position.set(point.x, y + 1.1, point.z);
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.42, 0.08), poiMaterial);
      plate.position.set(point.x, y + 2.05, point.z);
      marker.add(post, plate);
      return marker;
    }
    return null;
  }

  private buildTree(feature: Feature, point: Point, ground: number) {
    const seed = Math.abs(Number(feature.id) || 1);
    const height = THREE.MathUtils.clamp(feature.height ?? (5.5 + (seed % 7) * .65), 3.5, 16);
    const conifer = feature.tags?.leaf_type === "needleleaved" || (feature.tags?.leaf_type !== "broadleaved" && seed % 3 === 0);
    return createVegetation(point.x, point.z, ground, height, conifer, seed * .13);
  }

  private buildRoad(a: Point, b: Point, width: number, tags?: Record<string, string>,roadOffset?:number) {
    const dx = b.x - a.x, dz = b.z - a.z, length = Math.hypot(dx, dz);
    if (length < 0.5) return null;
    const nx = -dz / length, nz = dx / length;
    const half = width / 2;
    const at = (distance: number, side: number, yOffset = 0.02) => {
      const x = a.x + dx / length * distance + nx * half * side;
      const z = a.z + dz / length * distance + nz * half * side;
      return { x, y: TerrainBuilder.roadHeightAt(x, z, tags) + yOffset, z };
    };
    const leftA = at(0, 1), rightA = at(0, -1), leftB = at(length, 1), rightB = at(length, -1);
    const group = new THREE.Group();
    const isBridge = !!tags?.bridge && tags.bridge !== "no" && tags.bridge !== "false";
    const roadType = tags?.surface ?? "";
    const isUnpaved = /^(dirt|ground|earth|unpaved|gravel|fine_gravel|compacted)$/i.test(roadType) ||
      (tags?.tracktype !== undefined && tags.tracktype !== "grade1");
    const surface = this.quad([leftA, rightA, leftB, rightB], isUnpaved ? dirtRoadMaterial : roadMaterial, [leftA,rightA,leftB,rightB].flatMap(p=>roadUV(p.x,p.z)));
    if (!isBridge) drapeSurface(surface.geometry, 0.02);
    surface.receiveShadow = true;
    group.add(surface);
    // Rounded asphalt ends close surveyed corners without extending a square slab along the road.
    if(!isBridge){
      const positions:number[]=[],uvs:number[]=[];
      for(const center of [a,b])for(let i=0;i<12;i++)for(const p of [{x:center.x,z:center.z},{x:center.x+Math.cos(i*Math.PI/6)*half,z:center.z+Math.sin(i*Math.PI/6)*half},{x:center.x+Math.cos((i+1)*Math.PI/6)*half,z:center.z+Math.sin((i+1)*Math.PI/6)*half}]){positions.push(p.x,0,p.z);uvs.push(...roadUV(p.x,p.z));}
      const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
      // Clockwise XZ is upward-facing in Three's Y-up frame.
      const index=[];for(let i=0;i<positions.length/3;i+=3)index.push(i,i+2,i+1);g.setIndex(index);drapeSurface(g,.02);g.computeVertexNormals();group.add(new THREE.Mesh(g,isUnpaved?dirtRoadMaterial:roadMaterial));
    }

    if (width >= 4.5 && !["footway", "path", "steps"].includes(tags?.highway ?? "")) {
      for (const side of [-1, 1]) {
        const innerA = at(0, side * 0.96, 0.05), innerB = at(length, side * 0.96, 0.05);
        const outerA = at(0, side * (half + 0.72) / half, 0.02);
        const outerB = at(length, side * (half + 0.72) / half, 0.02);
        const curb = this.quad(side === 1 ? [outerA, innerA, outerB, innerB] : [innerA, outerA, innerB, outerB], curbMaterial,[0,0,0,.72,length,0,length,.72]);
        if (!isBridge) drapeSurface(curb.geometry, null);
        group.add(curb);
      }
    }

    const linePositions: number[] = [], lineUvs: number[] = [], lineIndices: number[] = [];
    const appendLine = (distance: number, dashLength: number, offset: number, thickness: number) => {
      const start = Math.max(0, distance), end = Math.min(length, distance + dashLength);
      if (end - start < 0.6) return;
      const x1 = a.x + dx / length * start + nx * offset;
      const z1 = a.z + dz / length * start + nz * offset;
      const x2 = a.x + dx / length * end + nx * offset;
      const z2 = a.z + dz / length * end + nz * offset;
      const y1 = TerrainBuilder.roadHeightAt(x1, z1, tags) + 0.045;
      const y2 = TerrainBuilder.roadHeightAt(x2, z2, tags) + 0.045;
      const base = linePositions.length / 3;
      linePositions.push(
        x1 + nx * thickness / 2, y1, z1 + nz * thickness / 2,
        x1 - nx * thickness / 2, y1, z1 - nz * thickness / 2,
        x2 + nx * thickness / 2, y2, z2 + nz * thickness / 2,
        x2 - nx * thickness / 2, y2, z2 - nz * thickness / 2
      );
      lineUvs.push(0, 0, 0, 1, 1, 0, 1, 1);
      lineIndices.push(base, base + 2, base + 1, base + 2, base + 3, base + 1);
    };

    const highway = tags?.highway ?? "";
    const driveable = !["footway", "path", "steps", "pedestrian", "cycleway"].includes(highway);
    if (driveable && width >= 5.5 && length > .5) {
      for (const [start,end]of dashIntervals(length,roadOffset??(a.x*dx/length+a.z*dz/length)))appendLine(start,end-start,0,.1);
    }
    if (driveable && width >= 9 && length > 3) {
      appendLine(0, length, half - 0.35, 0.075);
      appendLine(0, length, -(half - 0.35), 0.075);
    }
    if (linePositions.length) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.Float32BufferAttribute(linePositions, 3));
      geometry.setAttribute("uv", new THREE.Float32BufferAttribute(lineUvs, 2));
      geometry.setIndex(lineIndices);
      if (!isBridge) drapeSurface(geometry, null);
      else geometry.computeVertexNormals();
      group.add(new THREE.Mesh(geometry, roadMarking));
    }
    const bridge = bridgeDetails(a,b,width,tags);
    if (bridge) group.add(bridge);
    return group;
  }

  private buildCoast(a: Point, b: Point, width: number) {
    const dx = b.x - a.x, dz = b.z - a.z, length = Math.hypot(dx, dz);
    if (length < 0.5) return null;
    // OSM coastline ways keep land on their left and sea on their right.
    const nx = -dz / length, nz = dx / length;
    const seaA = { x: a.x + nx * width, z: a.z + nz * width };
    const seaB = { x: b.x + nx * width, z: b.z + nz * width };
    const points = [
      { x: a.x, y: 0.28, z: a.z }, { x: seaA.x, y: 0.28, z: seaA.z },
      { x: b.x, y: 0.28, z: b.z }, { x: seaB.x, y: 0.28, z: seaB.z }
    ];
    const water = this.quad(points, waterMaterial);
    water.geometry.setAttribute("shoreDistance", new THREE.Float32BufferAttribute([0, width, 0, width], 1));
    water.receiveShadow = false;
    water.renderOrder = 2;
    return water;
  }

  private quad(
    points: Array<{ x: number; y: number; z: number }>,
    material: THREE.Material,
    uv?: number[]
  ) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(points.flatMap(point => [point.x, point.y, point.z]), 3));
    if (uv) geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    geometry.setIndex([0, 2, 1, 2, 3, 1]);
    geometry.computeVertexNormals();
    return new THREE.Mesh(geometry, material);
  }

  private buildPolygon(feature: Feature) {
    // OSM can contain repeated, highly detailed or malformed rings. Earcut/ExtrudeGeometry runs
    // synchronously on the main thread, so bound every polygon before making a Three.js shape.
    const points = sanitizePolygonRing(feature.geometry);
    if (points.length < 3) return null;
    const shape = new THREE.Shape();
    shape.moveTo(points[0].x, -points[0].z);
    for (let i = 1; i < points.length; i++) shape.lineTo(points[i].x, -points[i].z);
    shape.closePath();

    let centerX = 0, centerZ = 0;
    for (const point of points) { centerX += point.x / points.length; centerZ += point.z / points.length; }
    if (feature.type === "building") {
      let base = Infinity, top = -Infinity;
      for (const point of points) {
        const height = TerrainBuilder.heightAt(point.x, point.z);
        base = Math.min(base, height);
        top = Math.max(top, height);
      }
      const tags = feature.tags ?? {};
      const taggedLevels = Number(tags["building:levels"] ?? tags["building:levels:underground"] ?? 0);
      const baseHeight = Number(feature.height ?? (taggedLevels > 0 ? taggedLevels * 3.05 : 9));
      const buildingHeight = Math.max(3, baseHeight + Math.max(0, top - base));
      const seed = Math.abs(Number(feature.id) || 1);
      // Keep named landmarks/shops and irregular footprints in their existing mapped representation.
      const authored=this.architecture.create(points,buildingHeight,base,{...tags,...(feature.name?{name:feature.name}:{})},seed);
      if(authored)return authored;
      const geometry = new THREE.ExtrudeGeometry(shape, {
        depth: buildingHeight,
        bevelEnabled: false,
        curveSegments: 1
      });
      geometry.rotateX(-Math.PI / 2);
      const era = classifyBuilding(feature);
      const palette = buildingStyles![era];
      // Extrude caps use slot 0, vertical walls slot 1.
      const [facade, roof] = palette[seed % palette.length];
      const material = [roof, facade];
      mapBuildingUV(geometry);
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.y = base;
      mesh.castShadow = true;
      mesh.receiveShadow = true;

      const building = new THREE.Group();
      building.add(mesh);
      building.userData.buildingCollider={pts:points.map(p=>[p.x,-p.z]),base,h:buildingHeight};
      const detailData = buildBuildingDetailData(points, base, buildingHeight, {
        era,
        seed,
        levels: taggedLevels,
        balconies: tags.balcony !== "no" && tags.balcony !== "false"
      });
      for (const [part, data] of Object.entries(detailData)) {
        if(facade.userData.authoredWindows&&["glass","litGlass","frame"].includes(part))continue;
        const detailMesh = makeBuildingDetailMesh(
          data.positions,
          data.normals,
          buildingDetailMaterials[part as keyof typeof buildingDetailMaterials],
          `Building ${feature.id} ${part}`
        );
        if (detailMesh) building.add(detailMesh);
      }
      const retail = retailDetails(points, tags, feature.name ?? "", base, buildingHeight);
      if (retail) building.add(retail);
      return building;
    }

    const geometry = new THREE.ShapeGeometry(shape);
    geometry.rotateX(-Math.PI / 2);
    const isWater = feature.type === "water";
    const isBeach = feature.type === "beach";
    if (!isWater) drapeSurface(geometry, isBeach ? 0.035 : 0.11);
    if(isWater) geometry.setAttribute("shoreDistance",new THREE.Float32BufferAttribute(new Float32Array(geometry.attributes.position.count).fill(80),1));
    const mesh = new THREE.Mesh(geometry, isWater ? waterMaterial : isBeach ? sandMaterial : parkMaterial);
    mesh.position.y = isWater ? TerrainBuilder.heightAt(centerX, centerZ) + 0.25 : 0;
    mesh.receiveShadow = !isWater;
    if (isWater) mesh.renderOrder = 2;
    if(feature.type==='park'){
      const landscape=parkLandscape(points,Math.abs(Number(feature.id)||1),this.collisionWorld,isConstrainedDevice());landscape.add(mesh);return landscape;
    }
    return mesh;
  }
}
