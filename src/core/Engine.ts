import * as THREE from "three";
import { ChunkManager } from "./ChunkManager";
import { TerrainBuilder } from "../world/TerrainBuilder";
import { Player } from "../entities/Player";
import { buildWorld } from "../lux/world/model.js";
import { configureTerrain, surfaceHeight, surfaceNormal } from "../lux/world/terrain.js";
import { setGroundSampler, setNormalSampler } from "../lux/world/ground.js";
import { roadUnder } from "../lux/game/car.js";
import type { WorldPosition } from "../types";

type CityData = {
  roads: Array<{ pts: [number, number][]; kind: string; width?: number; name?: string | null; oneway?: boolean; bridge?: boolean; tunnel?: boolean; layer?: number; id?: number }>;
  buildings: Array<{ pts: [number, number][]; h: number }>;
  trees?: [number, number][];
  lamps?: [number, number][];
};

type SochiWorld = ReturnType<typeof buildWorld>;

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

export class Engine {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(65, innerWidth / innerHeight, 0.1, 5200);
  readonly renderer: THREE.WebGLRenderer;
  private clock = new THREE.Clock();
  private player: Player;
  private chunks: ChunkManager;
  private callback?: (position: WorldPosition) => void;
  private running = false;
  private world: SochiWorld | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.scene.background = new THREE.Color(0x9bbbc1);
    this.scene.fog = new THREE.Fog(0x9bbbc1, 1000, 4200);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    this.renderer.setSize(innerWidth, innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.player = new Player(this.camera);
    this.chunks = new ChunkManager(this.scene);
    this.scene.add(this.player.object);
    addEventListener("resize", this.resize);
    this.lights();
  }

  private lights() {
    this.scene.add(new THREE.HemisphereLight(0xd8efff, 0x65705c, 1.8));
    const sun = new THREE.DirectionalLight(0xffe2b0, 2.8);
    sun.position.set(-180, 260, 120);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -300;
    sun.shadow.camera.right = 300;
    sun.shadow.camera.top = 300;
    sun.shadow.camera.bottom = -300;
    sun.shadow.camera.far = 700;
    sun.shadow.bias = -0.00015;
    this.scene.add(sun);
  }

  async loadWorld(progress: (message: string) => void) {
    const base = import.meta.env.BASE_URL;
    progress("Загружаем единый рельеф и физическую поверхность…");
    this.scene.add(await TerrainBuilder.create());

    progress("Строим дорожный граф Большого Сочи…");
    const response = await fetch(`${base}data/city.json`, { cache: "force-cache" });
    if (!response.ok) throw new Error(`Sochi world database is missing (HTTP ${response.status}). Rebuild the OSM snapshot before deploying.`);
    const city = await response.json() as CityData;
    this.world = buildWorld(city);
    configureTerrain(this.world);
    // The simulation and visual car alignment both read the exact same ground/bridge sampler.
    setGroundSampler((x, y, reference) => surfaceHeight(x, -y, reference));
    setNormalSampler((x, y, reference) => surfaceNormal(x, -y, reference));

    // Every mapped tree and lamp that is rendered is also a physical obstacle. Keep those
    // positions out of carriageways so an OSM tree node cannot become an invisible roadblock.
    const props: Array<{ x: number; y: number; kind: string }> = [];
    for (const [x, y] of city.trees ?? []) {
      if (!this.world.onRoad(x, y, 0.25)) props.push({ x, y, kind: "tree" });
    }
    for (const [x, y] of city.lamps ?? []) {
      if (!this.world.onRoad(x, y, 0.15)) props.push({ x, y, kind: "lamp" });
    }
    this.world.registerProps(props);
    this.player.setWorld(this.world);
    this.chunks.setCollisionWorld(this.world);

    progress("Открываем улицы, дома и окружение вокруг машины…");
    const count = await this.chunks.loadAround(this.player.position);
    const spawn = findSpawn(this.world);
    if (spawn) {
      this.player.setSpawn(spawn.x, -spawn.y, spawn.heading);
      await this.chunks.update(this.player.position, true);
      progress(`Нашли настоящую улицу · ${Math.round(spawn.distance)} м от центра Сочи`);
    } else {
      throw new Error("No drivable OSM road was found near the Sochi spawn point.");
    }

    progress(`Большой Сочи готов · ${count.toLocaleString("ru-RU")} объектов предварительно загружено`);
    progress("WASD — управление · Space — ручник · C — камера");
  }

  setUpdateCallback(fn: (position: WorldPosition) => void) {
    this.callback = fn;
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.clock.start();
    this.renderer.setAnimationLoop(this.frame);
  }

  private frame = () => {
    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.player.update(dt);
    void this.chunks.update(this.player.position);
    this.callback?.(this.player.position);
    this.renderer.render(this.scene, this.camera);
  };

  private resize = () => {
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(innerWidth, innerHeight);
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  };
}
