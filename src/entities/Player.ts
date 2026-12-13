import * as THREE from "three";
import { makeCar } from "../lux/render/car.js";
import { createCar, stepCar } from "../lux/game/car.js";
import { stepVertical } from "../lux/game/vertical.js";
import { createCarVisual, updateCarVisual } from "../lux/game/carvisual.js";
import { createChaseCamera, updateChase, resetChase } from "../lux/game/camera.js";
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
  private camera: THREE.PerspectiveCamera;
  private simulation: any = createCar(0, 0, 0);
  private world: CollisionWorld | null = null;
  private chase: any;
  private visual: any;
  private keys = new Set<string>();

  constructor(camera: THREE.PerspectiveCamera) {
    this.camera = camera;
    this.object = makeCar(0xb72d25);
    this.visual = createCarVisual(this.object);
    this.chase = createChaseCamera();

    addEventListener("keydown", this.onKeyDown);
    addEventListener("keyup", this.onKeyUp);
    addEventListener("blur", this.clearKeys);
  }

  private onKeyDown = (event: KeyboardEvent) => {
    this.keys.add(event.code);
    if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.code)) {
      event.preventDefault();
    }
  };

  private onKeyUp = (event: KeyboardEvent) => {
    this.keys.delete(event.code);
  };

  private clearKeys = () => {
    this.keys.clear();
  };

  setWorld(world: CollisionWorld) {
    this.world = world;
  }

  setSpawn(x: number, threeZ: number, threeYaw: number) {
    const mapY = -threeZ;
    this.simulation = createCar(x, mapY, toMapHeading(threeYaw));
    this.simulation.elevation = undefined;
    this.simulation.airborne = false;
    this.simulation.verticalVelocity = 0;
    this.simulation = stepVertical(this.simulation, 0) === 0 ? this.simulation : this.simulation;
    this.syncPosition();
    resetChase(this.chase);
  }

  update(dt: number) {
    if (!this.world) return;

    const throttle =
      Number(this.keys.has("KeyW") || this.keys.has("ArrowUp")) -
      Number(this.keys.has("KeyS") || this.keys.has("ArrowDown"));
    // The donor simulation defines positive steering as left (counter-clockwise).
    const steer =
      Number(this.keys.has("KeyA") || this.keys.has("ArrowLeft")) -
      Number(this.keys.has("KeyD") || this.keys.has("ArrowRight"));
    const input: DrivingInput = {
      throttle,
      steer,
      handbrake: this.keys.has("Space")
    };

    stepCar(this.simulation, input, dt, this.world, scratch);
    stepVertical(this.simulation, dt);

    this.syncPosition();
    updateCarVisual(this.visual, this.simulation, dt);
    updateChase(this.chase, this.simulation, this.camera, dt, this.world);
  }

  private syncPosition() {
    const car = this.simulation;
    const elevation = Number.isFinite(car.elevation) ? car.elevation : 0;
    this.object.position.set(car.x, elevation, -car.y);
    this.position.x = car.x;
    this.position.y = elevation;
    this.position.z = -car.y;
  }

  get speedKmh() {
    return Math.round(Math.abs(this.simulation.speed ?? 0) * 3.6);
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
  }
}
