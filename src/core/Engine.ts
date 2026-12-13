import * as THREE from "three";
import { ChunkManager } from "./ChunkManager";
import { TerrainBuilder } from "../world/TerrainBuilder";
import { RoadNetwork } from "../world/RoadNetwork";
import { BuildingBuilder } from "../world/BuildingBuilder";
import { FoliageSystem } from "../world/FoliageSystem";
import { StreetProps } from "../world/StreetProps";
import { Player } from "../entities/Player";
import type { WorldPosition } from "../types";

export class Engine {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(65, innerWidth / innerHeight, 0.1, 5200);
  readonly renderer: THREE.WebGLRenderer;
  private clock = new THREE.Clock();
  private player: Player;
  private chunks: ChunkManager;
  private callback?: (position: WorldPosition) => void;
  private running = false;

  constructor(canvas: HTMLCanvasElement) {
    this.scene.background = new THREE.Color(0x9bbbc1);
    this.scene.fog = new THREE.Fog(0x9bbbc1, 650, 2600);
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
    progress("Поднимаем рельеф Большого Сочи…");
    this.scene.add(await TerrainBuilder.create());
    this.player.setGroundSampler((x, z) => TerrainBuilder.heightAt(x, z));

    progress("Открываем прибрежные районы и готовим потоковую загрузку…");
    const count = await this.chunks.loadAround(this.player.position);
    const spawn = this.chunks.nearestRoad(this.player.position.x, this.player.position.z, 1800);
    if (spawn) {
      this.player.setSpawn(spawn.x, spawn.z, spawn.yaw);
      await this.chunks.update(this.player.position, true);
      progress(`Нашли улицу для старта · ${Math.round(spawn.distance)} м от центра карты`);
    }

    if (count === 0) {
      progress("OSM-снимок недоступен — запускаем резервный прототип…");
      this.scene.add(await RoadNetwork.create(), await BuildingBuilder.create(), FoliageSystem.create(), StreetProps.create());
    } else {
      progress(`Большой Сочи готов: ${count.toLocaleString("ru-RU")} объектов в потоке чанков`);
    }
    progress("Готово. WASD — ехать, Space — ручник.");
  }

  setUpdateCallback(fn: (position: WorldPosition) => void) {
    this.callback = fn;
  }

  start() {
    if (this.running) return;
    this.running = true;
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
