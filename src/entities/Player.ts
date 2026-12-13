import * as THREE from "three";
import { makeCar } from "../lux/render/car.js";
import { createCar, stepCar } from "../lux/game/car.js";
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
  private camera: THREE.PerspectiveCamera;
  private simulation: any = createCar(0, 0, 0);
  private world: CollisionWorld | null = null;
  private chase: any;
  private bird: any;
  private cameraMode: "chase" | "bird" = "chase";
  private visual: any;
  private keys = new Set<string>();
  private sensitivity = 1;

  constructor(camera: THREE.PerspectiveCamera) {
    this.camera = camera;
    this.object = makeCar(0xb72d25);
    this.visual = createCarVisual(this.object);
    this.chase = createChaseCamera();
    this.bird = createBirdCamera();

    addEventListener("keydown", this.onKeyDown);
    addEventListener("keyup", this.onKeyUp);
    addEventListener("blur", this.clearKeys);
    addEventListener("wheel", this.onWheel, { passive: false });
  }

  private onKeyDown = (event: KeyboardEvent) => {
    if (event.code === "KeyC" && !event.repeat) {
      this.cameraMode = this.cameraMode === "chase" ? "bird" : "chase";
      if (this.cameraMode === "chase") restoreUp(this.camera);
      resetChase(this.chase);
    }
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

  private onWheel = (event: WheelEvent) => {
    if (this.cameraMode !== "bird" || !event.ctrlKey) return;
    event.preventDefault();
    zoomBird(this.bird, event.deltaY > 0 ? 1.12 : 1 / 1.12);
  };

  setSensitivity(value: number) { this.sensitivity = Math.min(2, Math.max(0.5, value)); }

  setWorld(world: CollisionWorld) {
    this.world = world;
  }

  setSpawn(x: number, threeZ: number, threeYaw: number) {
    const mapY = -threeZ;
    Object.assign(this.simulation, createCar(x, mapY, toMapHeading(threeYaw)));
    this.simulation.elevation = undefined;
    this.simulation.airborne = false;
    this.simulation.verticalVelocity = 0;
    stepVertical(this.simulation, 0);
    this.syncPosition();
    resetChase(this.chase);
  }

  get state() {
    return this.simulation;
  }

  get cameraEye() {
    return this.chase.ready ? this.chase : null;
  }

  update(dt: number) {
    this.updateSimulation(dt);
    this.updatePresentation(dt);
  }

  updateSimulation(dt: number) {
    if (!this.world) return;

    const throttle =
      Number(this.keys.has("KeyW") || this.keys.has("ArrowUp")) -
      Number(this.keys.has("KeyS") || this.keys.has("ArrowDown"));
    // The donor simulation defines positive steering as left (counter-clockwise).
    const steer = (
      Number(this.keys.has("KeyA") || this.keys.has("ArrowLeft")) -
      Number(this.keys.has("KeyD") || this.keys.has("ArrowRight"))
    ) * this.sensitivity;
    const input: DrivingInput = {
      throttle,
      steer,
      handbrake: this.keys.has("Space")
    };

    stepCar(this.simulation, input, dt, this.world, scratch);
    stepVertical(this.simulation, dt);
  }

  updatePresentation(dt: number) {
    if (!this.world) return;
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
    removeEventListener("wheel", this.onWheel);
  }
}
