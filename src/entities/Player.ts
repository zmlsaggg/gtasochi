import * as THREE from "three";
import type { WorldPosition } from "../types";
export class Player {
  readonly position: WorldPosition = { x: 0, y: 0, z: 0 };
  readonly object = new THREE.Group();
  private yaw = 0;
  private speed = 0;
  private keys = new Set<string>();
  private ground = (_x: number, _z: number) => 0;
  private wheels: THREE.Mesh[] = [];
  constructor(private camera: THREE.PerspectiveCamera, private canvas: HTMLCanvasElement) {
    addEventListener("keydown", event => { this.keys.add(event.code); if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.code)) event.preventDefault(); });
    addEventListener("keyup", event => this.keys.delete(event.code));
    this.buildCar();
    this.camera.position.set(0, 7, 15);
  }
  private buildCar() {
    const paint = new THREE.MeshStandardMaterial({ color: 0xb83f35, metalness: 0.55, roughness: 0.34 });
    const glass = new THREE.MeshStandardMaterial({ color: 0x253d45, metalness: 0.45, roughness: 0.2 });
    const rubber = new THREE.MeshStandardMaterial({ color: 0x151719, roughness: 0.95 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.62, 4.25), paint);
    body.position.y = 0.82; body.castShadow = true; this.object.add(body);
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.78, 2.15), glass);
    cabin.position.set(0, 1.48, -0.22); cabin.castShadow = true; this.object.add(cabin);
    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.12, 1.05), paint);
    hood.position.set(0, 1.12, 1.45); this.object.add(hood);
    const wheelGeometry = new THREE.CylinderGeometry(0.42, 0.42, 0.32, 14);
    for (const x of [-1.03, 1.03]) for (const z of [-1.35, 1.35]) {
      const wheel = new THREE.Mesh(wheelGeometry, rubber);
      wheel.rotation.z = Math.PI / 2; wheel.position.set(x, 0.48, z); wheel.castShadow = true;
      this.object.add(wheel); this.wheels.push(wheel);
    }
    const lampMaterial = new THREE.MeshStandardMaterial({ color: 0xfff0c4, emissive: 0x66552c });
    for (const x of [-0.68, 0.68]) {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.08), lampMaterial);
      lamp.position.set(x, 0.9, 2.14); this.object.add(lamp);
    }
  }
  setGroundSampler(fn: (x: number, z: number) => number) { this.ground = fn; }
  update(dt: number) {
    const forward = Number(this.keys.has("KeyW") || this.keys.has("ArrowUp")) - Number(this.keys.has("KeyS") || this.keys.has("ArrowDown"));
    const steer = Number(this.keys.has("KeyD") || this.keys.has("ArrowRight")) - Number(this.keys.has("KeyA") || this.keys.has("ArrowLeft"));
    const handbrake = this.keys.has("Space");
    if (forward) this.speed += forward * (forward * this.speed < -0.5 ? 34 : 19) * dt;
    else this.speed *= Math.exp(-(handbrake ? 3.8 : 1.15) * dt);
    if (handbrake && Math.abs(this.speed) > 2) this.speed *= Math.exp(-1.5 * dt);
    this.speed = THREE.MathUtils.clamp(this.speed, -10, 38);
    const steeringPower = 0.18 + Math.min(Math.abs(this.speed) / 12, 1) * 0.82;
    this.yaw += steer * steeringPower * dt * Math.sign(this.speed || 1);
    this.position.x += Math.sin(this.yaw) * this.speed * dt;
    this.position.z += Math.cos(this.yaw) * this.speed * dt;
    this.position.y = this.ground(this.position.x, this.position.z);
    this.object.position.set(this.position.x, this.position.y, this.position.z);
    this.object.rotation.y = this.yaw;
    for (const wheel of this.wheels) wheel.rotation.x += this.speed * dt / 0.42;
    const target = new THREE.Vector3(this.position.x - Math.sin(this.yaw) * 11, this.position.y + 5.3, this.position.z - Math.cos(this.yaw) * 11);
    this.camera.position.lerp(target, 1 - Math.exp(-4.5 * dt));
    this.camera.lookAt(this.position.x, this.position.y + 1.2, this.position.z);
  }
}