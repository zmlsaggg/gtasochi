import * as THREE from "three";
import { retailDetails, bridgeDetails, parkBench } from "../world/MapDetails";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { AssetFactory } from "./AssetFactory";
import type { WorldPosition } from "../types";
import { TerrainBuilder } from "../world/TerrainBuilder";
import { drapeGeometry } from "../lux/render/terrain-mesh.js";

type Point = { x: number; z: number };
type Feature = {
  type: string;
  id: string;
  geometry: Point[];
  height?: number;
  width?: number;
  name?: string;
  tags?: Record<string, string>;
};
type ChunkData = { features?: Feature[] };
type WorldIndex = { chunks: string[]; chunkSize?: number; bundles?: Record<string, string> };
type CollisionWorld = { onRoad?: (x: number, y: number, margin?: number) => boolean };
type RoadSegment = { a: Point; b: Point; tags?: Record<string, string> };
type Loaded = { group: THREE.Group; features: number; data: ChunkData; roads: RoadSegment[]; detailed: boolean };
type GeometryBatch = {
  material: THREE.Material | THREE.Material[];
  geometries: THREE.BufferGeometry[];
  castShadow: boolean;
  receiveShadow: boolean;
};
export type RoadSpawn = { x: number; z: number; yaw: number; distance: number };

const drapeSurface = drapeGeometry as unknown as (geometry: THREE.BufferGeometry, offset?: number | null) => void;
const roadMaterial = new THREE.MeshStandardMaterial({ map: AssetFactory.asphalt(), roughness: 0.98 });
const roadMarking = new THREE.MeshBasicMaterial({ color: 0xe6dfc9, side: THREE.DoubleSide });
const curbMaterial = new THREE.MeshStandardMaterial({ color: 0x777b76, roughness: 0.95 });
type BuildingEra = "soviet" | "modern" | "historic";
const facadePalettes: Record<BuildingEra, [string,string][]> = {
  soviet: [["#b9b6a8","#888b82"],["#c1bba9","#8e8d82"],["#a9b0a7","#777f7b"],["#c6bda8","#989184"]],
  modern: [["#aeb9b8","#596b70"],["#c6c7bd","#78858a"],["#b7c3c4","#526d78"],["#d0c9b8","#8e9692"]],
  historic: [["#c9b99c","#9d8064"],["#d1c2a8","#9b8872"],["#b9a58f","#827568"],["#d3c7b1","#a28f78"]]
};
const buildingStyles = Object.fromEntries((Object.keys(facadePalettes) as BuildingEra[]).map(era => [
  era,
  facadePalettes[era].map(([wall, roof], index) => [
    new THREE.MeshStandardMaterial({ map: AssetFactory.facade(71 + index * 37 + (era==="modern"?500:era==="historic"?900:0), wall, era), roughness: era==="modern" ? 0.62 : 0.9, metalness: era==="modern" ? 0.12 : 0 }),
    new THREE.MeshStandardMaterial({ color: roof, roughness: 0.96 })
  ])
])) as unknown as Record<BuildingEra, THREE.Material[][]>;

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
const waterMaterial = new THREE.MeshStandardMaterial({ color: 0x286d83, roughness: 0.23, metalness: 0.12, side: THREE.DoubleSide });
const sandMaterial = new THREE.MeshStandardMaterial({ color: 0xcbb88d, roughness: 1, side: THREE.DoubleSide });
const treeMaterials = [
  new THREE.MeshStandardMaterial({ color: 0x315e3d, roughness: 1 }),
  new THREE.MeshStandardMaterial({ color: 0x426b43, roughness: 1 }),
  new THREE.MeshStandardMaterial({ color: 0x54794b, roughness: 1 })
];
const trunkMaterial = new THREE.MeshStandardMaterial({ color: 0x70533b, roughness: 1 });
const lampMaterial = new THREE.MeshStandardMaterial({ color: 0x394244, metalness: 0.55, roughness: 0.5 });
const poiMaterial = new THREE.MeshStandardMaterial({ color: 0xe4bd67, emissive: 0x332008 });

// A 5×5 visible area keeps roads in view for longer; a 7×7 outer ring is loaded ahead of the car.
const preloadRadius = 3;
const renderRadius = 2;

export class ChunkManager {
  private loaded = new Map<string, Loaded>();
  private pending = new Map<string, Promise<void>>();
  private available = new Set<string>();
  private bundleFiles = new Map<string, string>();
  private bundleCache = new Map<string, Promise<Record<string, ChunkData>>>();
  // Fetches stay parallel; CPU-heavy Three.js geometry construction is serialized below.
  private buildTail: Promise<void> = Promise.resolve();
  private indexReady = false;
  private useIndex = false;
  private center = "";
  private target = "";
  private loading: Promise<void> | null = null;
  private totalFeatures = 0;
  private chunkSize = 500;
  private startup = true;
  private collisionWorld: CollisionWorld | null = null;
  private progressCallback: ((message: string) => void) | null = null;

  constructor(private scene: THREE.Scene) {}

  setCollisionWorld(world: CollisionWorld) {
    this.collisionWorld = world;
  }

  private queueLoad(id: string) {
    const existing = this.pending.get(id);
    if (existing) return existing;
    const task = this.load(id).finally(() => this.pending.delete(id));
    this.pending.set(id, task);
    return task;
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

  async loadAround(position: WorldPosition, onProgress?: (message: string) => void) {
    this.progressCallback = onProgress ?? null;
    await this.update(position, true);
    return this.totalFeatures;
  }

  async update(position: WorldPosition, force = false) {
    await this.ensureIndex();
    const cx = Math.floor(position.x / this.chunkSize);
    const cz = Math.floor(position.z / this.chunkSize);
    this.target = `${cx}:${cz}`;

    // A caller arriving mid-transition joins the same load operation. The transition loop
    // will observe the latest target and finish there, leaving the previous visible area intact.
    if (this.loading) {
      await this.loading;
      return;
    }
    if (!force && this.target === this.center) {
      this.refreshVisibility();
      this.prune();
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
    if (this.indexReady) return;
    try {
      const response = await fetch(`${import.meta.env.BASE_URL}data/world-index.json`, { cache: "force-cache" });
      if (!response.ok) throw new Error(`HTTP ${response.status} loading world-index.json`);
      const index = await response.json() as WorldIndex;
      if (!Array.isArray(index.chunks)) throw new Error("world-index.json has an invalid chunks list");
      this.available = new Set(index.chunks);
      this.bundleFiles = new Map(Object.entries(index.bundles ?? {}));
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
    // Don't move the visibility window until the complete next ring is ready. This avoids
    // exposing the map boundary while a player crosses a 500m chunk seam.
    while (this.target && this.target !== this.center) {
      const target = this.target;
      const [cx, cz] = target.split(":").map(Number);
      const tasks: Promise<void>[] = [];

      const ring = this.startup ? 1 : preloadRadius;
      for (let x = cx - ring; x <= cx + ring; x++) {
        for (let z = cz - ring; z <= cz + ring; z++) {
          const id = `${x}:${z}`;
          if (this.useIndex && !this.available.has(id.replace(":", "_"))) continue;
          if (this.loaded.has(id)) continue;

          tasks.push(this.queueLoad(id));
        }
      }

      await Promise.all(tasks);
      // The player may have driven into another chunk while this ring was loading.
      // In that case, keep the old visible ring and load directly around the newest position.
      if (this.target !== target) continue;

      this.center = target;
      const wasStartup = this.startup;
      this.startup = false;
      this.refreshVisibility();
      this.prune();
      if (wasStartup) void this.prefetchRing(target);
    }

    this.refreshVisibility();
    this.prune();
  }

  private async prefetchRing(target: string) {
    const [cx, cz] = target.split(":").map(Number);
    const ids: string[] = [];
    for (let x = cx - preloadRadius; x <= cx + preloadRadius; x++) {
      for (let z = cz - preloadRadius; z <= cz + preloadRadius; z++) {
        if (Math.abs(x-cx) <= 1 && Math.abs(z-cz) <= 1) continue;
        const id = `${x}:${z}`;
        if (this.useIndex && !this.available.has(id.replace(":", "_"))) continue;
        if (this.loaded.has(id)) continue;
        ids.push(id);
      }
    }

    // Work outward from the player, and don't flood the build queue with all 40 outer chunks.
    ids.sort((a, b) => {
      const [ax, az] = a.split(":").map(Number);
      const [bx, bz] = b.split(":").map(Number);
      return (ax-cx) ** 2 + (az-cz) ** 2 - ((bx-cx) ** 2 + (bz-cz) ** 2);
    });
    for (let offset = 0; offset < ids.length; offset += 4) {
      if (this.center !== target) return;
      await Promise.all(ids.slice(offset, offset + 4).map(id => this.queueLoad(id)));
    }
    if (this.center === target) this.refreshVisibility();
  }

  private async load(id: string) {
    try {
      const chunkKey = id.replace(":", "_");
      let data: ChunkData | undefined;
      const bundlePath = this.bundleFiles.get(chunkKey);
      if (bundlePath) {
        let bundleTask = this.bundleCache.get(bundlePath);
        if (bundleTask) {
          // Refresh insertion order so recently used regions survive eviction.
          this.bundleCache.delete(bundlePath);
          this.bundleCache.set(bundlePath, bundleTask);
        }
        if (!bundleTask) {
          bundleTask = fetch(`${import.meta.env.BASE_URL}data/${bundlePath}`).then(async response => {
            if (!response.ok) throw new Error(`HTTP ${response.status} loading ${bundlePath}`);
            return await response.json() as Record<string, ChunkData>;
          }).catch(error => {
            this.bundleCache.delete(bundlePath);
            throw error;
          });
          this.bundleCache.set(bundlePath, bundleTask);
          // Bound retained region JSON as the player travels across the full coastal map.
          if (this.bundleCache.size > 6) {
            const oldest = this.bundleCache.keys().next().value;
            if (oldest !== undefined) this.bundleCache.delete(oldest);
          }
        }
        const bundle = await bundleTask;
        data = bundle[chunkKey];
      } else {
        // Backward compatibility with older published world-index/chunk layouts.
        const response = await fetch(`${import.meta.env.BASE_URL}data/chunks/${chunkKey}.json`);
        if (!response.ok) throw new Error(`HTTP ${response.status} loading chunk ${chunkKey}`);
        data = await response.json() as ChunkData;
      }
      if (!data || !Array.isArray(data.features)) throw new Error(`Chunk ${chunkKey} is missing or has an invalid feature list`);
      this.progressCallback?.(`Готовим квартал ${chunkKey} · ${data.features.length.toLocaleString("ru-RU")} объектов…`);
      await this.scheduleBuild(async () => {
        const group = new THREE.Group();
        const roads: RoadSegment[] = [];
        const batches = new Map<string, GeometryBatch>();
        let count = 0;
        let processed = 0;
        const detailed = this.isVisible(id);

        for (const feature of data.features ?? []) {
          // Yield on raw feature count, including skipped details, so large chunks stay responsive.
          if (++processed % 384 === 0) {
            this.progressCallback?.(`Строим квартал ${chunkKey} · ${processed.toLocaleString("ru-RU")}/${(data.features?.length ?? 0).toLocaleString("ru-RU")} объектов…`);
            await new Promise<void>(resolve => setTimeout(resolve, 0));
          }
          if (this.skipMappedFeature(feature)) continue;
          if (feature.type === "road" && feature.geometry.length >= 2) {
            roads.push({ a: feature.geometry[0], b: feature.geometry[1], tags: feature.tags });
          }
          if (!detailed && this.isDetailFeature(feature)) continue;
          const object = this.buildFeature(feature);
          if (!object) continue;
          this.collectGeometry(object, batches);
          count++;
        }

        this.flushBatches(group, batches);
        const entry: Loaded = { group, features: count, data, roads, detailed };
        this.loaded.set(id, entry);
        this.totalFeatures += count;
        this.scene.add(group);
        group.visible = this.isVisible(id);
        this.progressCallback?.(`Квартал ${chunkKey} готов · ${count.toLocaleString("ru-RU")} объектов`);
      });
    } catch (error) {
      console.warn(`Could not load Greater Sochi chunk ${id}`, error);
      // Do not turn a failed request into a successful Promise<void>. The caller must keep
      // the previous visible ring and surface the error so the loading screen can offer retry.
      throw error;
    }
  }

  private collectGeometry(object: THREE.Object3D, batches: Map<string, GeometryBatch>) {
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
      child.geometry.dispose();
    });
  }

  private flushBatches(group: THREE.Group, batches: Map<string, GeometryBatch>) {
    for (const batch of batches.values()) {
      const merged = mergeGeometries(batch.geometries, false);
      if (!merged) {
        for (const geometry of batch.geometries) geometry.dispose();
        continue;
      }

      // mergeGeometries deliberately omits source groups unless useGroups is enabled.
      // Rebuild the original material groups so building facades and roofs keep separate materials.
      let offset = 0;
      if (Array.isArray(batch.material)) {
        for (const source of batch.geometries) {
          const vertexCount = source.index?.count ?? source.getAttribute("position").count;
          if (source.groups.length) {
            for (const sourceGroup of source.groups) {
              merged.addGroup(offset + sourceGroup.start, sourceGroup.count, sourceGroup.materialIndex);
            }
          } else {
            merged.addGroup(offset, vertexCount, 0);
          }
          offset += vertexCount;
        }
      }
      for (const geometry of batch.geometries) geometry.dispose();

      merged.computeBoundingBox();
      merged.computeBoundingSphere();
      const mesh = new THREE.Mesh(merged, batch.material);
      mesh.castShadow = batch.castShadow;
      mesh.receiveShadow = batch.receiveShadow;
      group.add(mesh);
    }
  }

  private refreshVisibility() {
    for (const [id, entry] of this.loaded) {
      const visible = this.isVisible(id);
      entry.group.visible = visible;
      if (visible && !entry.detailed) this.addDetailObjects(entry);
    }
  }

  private addDetailObjects(entry: Loaded) {
    const batches = new Map<string, GeometryBatch>();
    let added = 0;
    for (const feature of entry.data.features ?? []) {
      if (!this.isDetailFeature(feature) || this.skipMappedFeature(feature)) continue;
      const object = this.buildFeature(feature);
      if (!object) continue;
      this.collectGeometry(object, batches);
      added++;
    }
    this.flushBatches(entry.group, batches);
    entry.features += added;
    this.totalFeatures += added;
    entry.detailed = true;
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
      this.scene.remove(value.group);
      value.group.traverse(object => {
        if (object instanceof THREE.Mesh) object.geometry.dispose();
      });
      this.totalFeatures -= value.features;
      this.loaded.delete(id);
    }
  }

  private buildFeature(feature: Feature): THREE.Object3D | null {
    const points = feature.geometry;
    if (!points?.length) return null;
    if (feature.type === "road" && points.length >= 2) return this.buildRoad(points[0], points[1], feature.width ?? 5, feature.tags);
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
    const tree = new THREE.Group();
    const seed = Math.abs(Number(feature.id) || 1);
    const height = THREE.MathUtils.clamp(feature.height ?? (5.5 + (seed % 7) * 0.65), 3.5, 16);
    const broadleaf = feature.tags?.leaf_type === "broadleaved" || seed % 3 !== 0;
    const trunkHeight = height * (broadleaf ? 0.42 : 0.34);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.22, trunkHeight, 7), trunkMaterial);
    trunk.position.set(point.x, ground + trunkHeight / 2, point.z);
    tree.add(trunk);

    const foliage = treeMaterials[seed % treeMaterials.length];
    if (broadleaf) {
      const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(height * 0.29, 1), foliage);
      crown.position.set(point.x, ground + trunkHeight + height * 0.2, point.z);
      crown.scale.set(1, 0.9, 1);
      tree.add(crown);
      const side = new THREE.Mesh(new THREE.IcosahedronGeometry(height * 0.2, 1), foliage);
      side.position.set(point.x + height * 0.16, ground + trunkHeight + height * 0.08, point.z + height * 0.08);
      tree.add(side);
    } else {
      for (let layer = 0; layer < 3; layer++) {
        const radius = height * (0.23 - layer * 0.045);
        const cone = new THREE.Mesh(new THREE.ConeGeometry(radius, height * 0.43, 8), foliage);
        cone.position.set(point.x, ground + trunkHeight + height * (0.17 + layer * 0.22), point.z);
        tree.add(cone);
      }
    }
    return tree;
  }

  private buildRoad(a: Point, b: Point, width: number, tags?: Record<string, string>) {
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
    const surface = this.quad([leftA, rightA, leftB, rightB], roadMaterial, [0, 0, 0, width / 7, length / 7, 0, length / 7, width / 7]);
    if (!isBridge) drapeSurface(surface.geometry, 0.02);
    surface.receiveShadow = true;
    group.add(surface);

    if (width >= 4.5 && !["footway", "path", "steps"].includes(tags?.highway ?? "")) {
      for (const side of [-1, 1]) {
        const innerA = at(0, side * 0.96, 0.05), innerB = at(length, side * 0.96, 0.05);
        const outerA = at(0, side * (half + 0.72) / half, 0.02);
        const outerB = at(length, side * (half + 0.72) / half, 0.02);
        const curb = this.quad(side === 1 ? [outerA, innerA, outerB, innerB] : [innerA, outerA, innerB, outerB], curbMaterial);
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
    if (driveable && width >= 5.5 && length > 7) {
      for (let distance = 3; distance < length - 1; distance += 12) appendLine(distance, 4.2, 0, 0.1);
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
    water.receiveShadow = false;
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
    const points = feature.geometry;
    const shape = new THREE.Shape();
    shape.moveTo(points[0].x, -points[0].z);
    for (let i = 1; i < points.length - 1; i++) shape.lineTo(points[i].x, -points[i].z);
    shape.closePath();

    const center = points.reduce(
      (value, point) => ({ x: value.x + point.x / points.length, z: value.z + point.z / points.length }),
      { x: 0, z: 0 }
    );
    if (feature.type === "building") {
      const base = Math.min(...points.map(point => TerrainBuilder.heightAt(point.x, point.z)));
      const top = Math.max(...points.map(point => TerrainBuilder.heightAt(point.x, point.z)));
      const geometry = new THREE.ExtrudeGeometry(shape, {
        depth: (feature.height ?? 9) + Math.max(0, top - base),
        bevelEnabled: false,
        curveSegments: 1
      });
      geometry.rotateX(-Math.PI / 2);
      const seed = Math.abs(Number(feature.id) || 1);
      const era = classifyBuilding(feature);
      const palette = buildingStyles[era];
      const material = palette[seed % palette.length];
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.y = base;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      const details = retailDetails(points, feature.tags ?? {}, feature.name ?? "", base, feature.height ?? 9);
      if (!details) return mesh;
      const building = new THREE.Group(); building.add(mesh, details); return building;
    }

    const geometry = new THREE.ShapeGeometry(shape);
    geometry.rotateX(-Math.PI / 2);
    const isWater = feature.type === "water";
    const isBeach = feature.type === "beach";
    if (!isWater) drapeSurface(geometry, isBeach ? 0.035 : 0.11);
    const mesh = new THREE.Mesh(geometry, isWater ? waterMaterial : isBeach ? sandMaterial : parkMaterial);
    mesh.position.y = isWater ? TerrainBuilder.heightAt(center.x, center.z) + 0.25 : 0;
    mesh.receiveShadow = true;
    return mesh;
  }
}
