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
  readonly camera = new THREE.PerspectiveCamera(65, innerWidth / innerHeight, 0.1, 1800);
  readonly renderer: THREE.WebGLRenderer;
  private clock = new THREE.Clock();
  private player: Player;
  private chunks: ChunkManager;
  private callback?: (position: WorldPosition) => void;
  private running = false;

  constructor(canvas: HTMLCanvasElement) {
    this.scene.background = new THREE.Color(0x9bbbc1);
    this.scene.fog = new THREE.Fog(0x9bbbc1, 420, 1500);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    this.renderer.setSize(innerWidth, innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.player = new Player(this.camera, canvas);
    this.chunks = new ChunkManager(this.scene);
    this.scene.add(this.player.object);
    addEventListener("resize", this.resize);
    this.lights();
  }

  private lights() {
    this.scene.add(new THREE.HemisphereLight(0xd8efff, 0x65705c, 2));
    const sun = new THREE.DirectionalLight(0xffe2b0, 3);
    sun.position.set(-180, 260, 120);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -260; sun.shadow.camera.right = 260;
    sun.shadow.camera.top = 260; sun.shadow.camera.bottom = -260;
    this.scene.add(sun);
  }

  async loadWorld(progress: (message: string) => void) {
    progress("Поднимаем рельеф Центрального Сочи…");
    this.scene.add(await TerrainBuilder.create());
    this.player.setGroundSampler((x, z) => TerrainBuilder.heightAt(x, z));
    progress("Загружаем реальные кварталы OpenStreetMap…");
    const count = await this.chunks.loadAround(this.player.position);
    if (count === 0) {
      progress("Карта ещё не собрана — запускаем резервный прототип…");
      this.scene.add(await RoadNetwork.create(), await BuildingBuilder.create(), FoliageSystem.create(), StreetProps.create());
    } else {
      progress(`Открыт мир Сочи: ${count.toLocaleString("ru-RU")} объектов карты`);
    }
    progress("Готово. Добро пожаловать в Сочи.");
  }

  setUpdateCallback(fn: (position: WorldPosition) => void) { this.callback = fn; }
  start() { if (this.running) return; this.running = true; this.renderer.setAnimationLoop(this.frame); }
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