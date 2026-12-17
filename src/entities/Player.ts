import * as THREE from "three";
import { touchInput, resetTouchInput } from "../input/TouchControls";
import { faceMaterial, fabricMaterial } from "../render/CharacterMaterials.js";
import { makeCar } from "../lux/render/car.js";
import { groundAt } from "../lux/world/ground.js";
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
  readonly pedestrian = new THREE.Group();
  private onFoot = false;
  private footX = 0;
  private footY = 0;
  private footHeading = 0;
  private footCameraDistance = 5.2;
  private footCameraReady = false;
  private walkPhase = 0;
  private visual: any;
  private keys = new Set<string>();
  private sensitivity = 1;

  constructor(camera: THREE.PerspectiveCamera) {
    this.camera = camera;
    this.object = makeCar(0xb72d25);
    this.visual = createCarVisual(this.object);
    this.buildPedestrian();
    this.chase = createChaseCamera();
    this.bird = createBirdCamera();

    addEventListener("keydown", this.onKeyDown);
    addEventListener("keyup", this.onKeyUp);
    addEventListener("blur", this.clearKeys);
    addEventListener("wheel", this.onWheel, { passive: false });
  }

  private onKeyDown = (event: KeyboardEvent) => {
    if (event.code === "KeyE" && !event.repeat) { this.toggleVehicle(); return; }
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
    const skin = faceMaterial(); skin.color.setHex(0xc98e69);
    const jacket = fabricMaterial(); jacket.color.setHex(0x283c48);
    const pants = fabricMaterial(); pants.color.setHex(0x25282b);
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.23, 0.55, 8, 16), jacket); body.position.y = 1.02; body.castShadow = true;
    const headGeo = new THREE.SphereGeometry(.1,24,16);
    headGeo.scale(.84,1.13,1.16); headGeo.translate(0,.176,.008);
    const p=headGeo.attributes.position, uv=headGeo.attributes.uv;
    for(let i=0;i<p.count;i++) uv.setXY(i,p.getX(i)/.19+.5,(p.getY(i)-.07)/.235);
    const head = new THREE.Mesh(headGeo, skin); head.position.y=1.3; head.castShadow=true;
    const hairGeo=new THREE.SphereGeometry(.104,20,12,Math.PI/2+.60,Math.PI*2-1.2,0,1.92);
    hairGeo.scale(.89,1.17,1.20);hairGeo.translate(0,.174,.008);
    const hair=new THREE.Mesh(hairGeo,new THREE.MeshStandardMaterial({color:0x30241d,roughness:.9}));hair.position.y=1.3;
    this.pedestrian.add(hair);
    const leftLeg = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.42, 6, 12), pants); leftLeg.position.set(-0.12, 0.48, 0); leftLeg.name = "leftLeg";
    const rightLeg = leftLeg.clone(); rightLeg.position.x = 0.12; rightLeg.name = "rightLeg";
    const leftArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.38, 6, 12), jacket); leftArm.position.set(-0.29, 1.02, 0); leftArm.name = "leftArm";
    const rightArm = leftArm.clone(); rightArm.position.x = 0.29; rightArm.name = "rightArm";
    this.pedestrian.add(body, head, leftLeg, rightLeg, leftArm, rightArm);
    this.pedestrian.visible = false;
  }

  private toggleVehicle() {
    if (!this.onFoot) {
      const h = this.simulation.heading, c = Math.cos(h), sn = Math.sin(h), x = this.simulation.x, y = this.simulation.y;
      const exits = [[x - c * 1.4 - sn * 2.1, y - sn * 1.4 + c * 2.1], [x - c * 1.4 + sn * 2.1, y - sn * 1.4 - c * 2.1], [x - c * 3.4, y - sn * 3.4]];
      const exit = exits.find(([px, py]) => this.canWalk(px, py)) ?? exits[2];
      this.onFoot = true;
      this.footX = exit[0];
      this.footY = exit[1];
      this.footHeading = this.simulation.heading;
      this.keys.clear();
      this.footCameraReady = false;
    } else {
      const distance = Math.hypot(this.footX - this.simulation.x, this.footY - this.simulation.y);
      if (distance > 5.5) return;
      this.onFoot = false;
      this.keys.clear();
      resetChase(this.chase);
    }
  }

  get isOnFoot() { return this.onFoot; }

  private canWalk(x: number, y: number) {
    if (!this.world) return false;
    const w = this.world as any;
    if (w.isWater?.(x, y)) return false;
    const elevation = groundAt(x, y);
    const obstacles = w.obstacles?.near?.(x, y, 1.2, []) ?? [];
    for (const obstacle of obstacles) {
      if (obstacle.broken || !["bench", "bridge_rail"].includes(obstacle.kind)) continue;
      const base = obstacle.ref?.y ?? groundAt(obstacle.x, obstacle.y);
      if (elevation + 1.7 < base || elevation > base + 1.1) continue;
      if (Math.hypot(x-obstacle.x, y-obstacle.y) < .3 + obstacle.r) return false;
    }
    const near = w.grid?.near?.(x, y, 0.8, scratch) ?? [];
    for (const b of near) {
      const pts = b.pts; if (!pts) continue;
      let inside = false;
      for (let i=0,j=pts.length-1;i<pts.length;j=i++) { const [xi,yi]=pts[i],[xj,yj]=pts[j]; if ((yi>y)!==(yj>y) && x < (xj-xi)*(y-yi)/(yj-yi+1e-12)+xi) inside=!inside; }
      if (inside) return false;
    }
    return true;
  }

  private updateOnFoot(dt: number) {
    const forward = touchInput.y + Number(this.keys.has("KeyW") || this.keys.has("ArrowUp")) - Number(this.keys.has("KeyS") || this.keys.has("ArrowDown"));
    const side = touchInput.x + Number(this.keys.has("KeyD") || this.keys.has("ArrowRight")) - Number(this.keys.has("KeyA") || this.keys.has("ArrowLeft"));
    const moving = Math.hypot(forward, side) > 0;
    if (moving) {
      const speed = this.keys.has("ShiftLeft") || this.keys.has("ShiftRight") || touchInput.handbrake ? 5.0 : 2.7;
      const length = Math.hypot(forward, side) || 1;
      const f = forward / length, s = side / length;
      const dx = (Math.cos(this.footHeading) * f + Math.cos(this.footHeading + Math.PI/2) * s) * speed * dt;
      const dy = (Math.sin(this.footHeading) * f + Math.sin(this.footHeading + Math.PI/2) * s) * speed * dt;
      if (this.canWalk(this.footX + dx, this.footY)) this.footX += dx;
      if (this.canWalk(this.footX, this.footY + dy)) this.footY += dy;
      this.footHeading = Math.atan2(dy || Math.sin(this.footHeading), dx || Math.cos(this.footHeading));
      this.walkPhase += dt * (speed > 3 ? 11 : 7);
    }
  }

  private updateFootCamera(dt: number) {
    let dist = this.footCameraDistance;
    let camX = this.footX - Math.cos(this.footHeading) * dist;
    let camY = this.footY - Math.sin(this.footHeading) * dist;
    while (dist > 1.6 && !this.canWalk(camX, camY)) { dist -= 0.6; camX = this.footX - Math.cos(this.footHeading) * dist; camY = this.footY - Math.sin(this.footHeading) * dist; }
    const tx = camX, tz = -camY;
    const ground = groundAt(camX, camY);
    const k = 1 - Math.exp(-7 * dt);
    if (!this.footCameraReady) { this.camera.position.set(tx, ground + 3.0, tz); this.footCameraReady = true; }
    else { this.camera.position.x += (tx - this.camera.position.x) * k; this.camera.position.y += (ground + 2.35 - this.camera.position.y) * k; this.camera.position.z += (tz - this.camera.position.z) * k; }
    this.camera.up.set(0,1,0);
    this.camera.lookAt(this.footX + Math.cos(this.footHeading)*1.2, ground + 1.15, -(this.footY + Math.sin(this.footHeading)*1.2));
  }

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
    this.onFoot = false; this.pedestrian.visible = false; this.object.visible = true;
    const mapY = -threeZ;
    Object.assign(this.simulation, createCar(x, mapY, toMapHeading(threeYaw)));
    this.simulation.elevation = undefined;
    this.simulation.airborne = false;
    this.simulation.verticalVelocity = 0;
    stepVertical(this.simulation, 0);
    this.syncPosition();
    resetChase(this.chase);
  }

  clearInput() { this.keys.clear(); resetTouchInput(); }

  saveState() {
    return this.onFoot
      ? { mode: "foot", footX: this.footX, footY: this.footY, footHeading: this.footHeading, vehicle: { x: this.simulation.x, y: this.simulation.y, heading: this.simulation.heading, speed: this.simulation.speed } }
      : { mode: "vehicle", vehicle: { x: this.simulation.x, y: this.simulation.y, heading: this.simulation.heading, speed: this.simulation.speed } };
  }

  restoreSaveState(value: any) {
    if (!value || !value.vehicle || ![value.vehicle.x,value.vehicle.y,value.vehicle.heading].every(Number.isFinite)) throw new Error("Позиция в сохранении некорректна.");
    const v=value.vehicle;
    Object.assign(this.simulation, createCar(v.x,v.y,v.heading));
    if (Number.isFinite(v.speed)) this.simulation.speed=v.speed;
    this.simulation.elevation=undefined; this.simulation.airborne=false; this.simulation.verticalVelocity=0;
    if (value.mode==="foot" && Number.isFinite(value.footX) && Number.isFinite(value.footY)) {
      this.onFoot=true; this.footX=value.footX; this.footY=value.footY; this.footHeading=Number.isFinite(value.footHeading)?value.footHeading:v.heading; this.footCameraReady=false;
    } else { this.onFoot=false; }
    this.syncPosition(); this.resetPresentationAfterLoad();
  }

  private resetPresentationAfterLoad() { this.object.visible=true; this.pedestrian.visible=this.onFoot; resetChase(this.chase); }

  get state() {
    return this.simulation;
  }

  get cameraEye() {
    return this.onFoot ? { x: this.footX, y: this.footY, ready: true } : (this.chase.ready ? this.chase : null);
  }

  update(dt: number) {
    this.updateSimulation(dt);
    this.updatePresentation(dt);
  }

  updateSimulation(dt: number) {
    if (!this.world) return;
    if (this.onFoot) { this.updateOnFoot(dt); return; }

    const throttle =
      touchInput.throttle - touchInput.brake + Number(this.keys.has("KeyW") || this.keys.has("ArrowUp")) -
      Number(this.keys.has("KeyS") || this.keys.has("ArrowDown"));
    // The donor simulation defines positive steering as left (counter-clockwise).
    const steer = (
      -touchInput.x + Number(this.keys.has("KeyA") || this.keys.has("ArrowLeft")) -
      Number(this.keys.has("KeyD") || this.keys.has("ArrowRight"))
    ) * this.sensitivity;
    const input: DrivingInput = {
      throttle: THREE.MathUtils.clamp(throttle,-1,1),
      steer,
      handbrake: this.keys.has("Space") || touchInput.handbrake
    };

    // Bounded microsteps reduce frame-rate dependence without an unbounded catch-up spiral.
    const elapsed = Math.max(0,Math.min(dt,.05));
    const steps = Math.max(1,Math.ceil(elapsed/(1/120)));
    for(let i=0;i<steps;i++) {
      stepCar(this.simulation, input, elapsed/steps, this.world, scratch);
      stepVertical(this.simulation, elapsed/steps);
    }
  }

  updatePresentation(dt: number) {
    if (!this.world) return;
    if (this.onFoot) {
      this.object.visible = true; this.pedestrian.visible = true;
      updateCarVisual(this.visual, this.simulation, dt);
      const h = groundAt(this.footX, this.footY);
      this.pedestrian.position.set(this.footX, h, -this.footY);
      this.pedestrian.rotation.y = -this.footHeading + Math.PI / 2;
      const swing = Math.sin(this.walkPhase) * (this.keys.size || Math.hypot(touchInput.x,touchInput.y)>.05 ? 0.48 : 0.04);
      for (const part of this.pedestrian.children) {
        if (part.name === "leftLeg" || part.name === "rightArm") part.rotation.x = swing;
        if (part.name === "rightLeg" || part.name === "leftArm") part.rotation.x = -swing;
      }
      this.position.x = this.footX; this.position.y = h; this.position.z = -this.footY;
      this.updateFootCamera(dt);
      return;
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
    this.pedestrian.traverse(object => { if (object instanceof THREE.Mesh) { object.geometry.dispose(); if (Array.isArray(object.material)) object.material.forEach(m=>m.dispose()); else object.material.dispose(); } });
  }
}
