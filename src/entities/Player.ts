import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import type { WorldPosition } from "../types";

type Wheel = { mesh: THREE.Mesh; pivot: THREE.Group; x: number; z: number; front: boolean };

export class Player {
  readonly position: WorldPosition = { x: 0, y: 0, z: 0 };
  readonly object = new THREE.Group();
  private yaw = 0;
  private speed = 0;
  private pitch = 0;
  private roll = 0;
  private keys = new Set<string>();
  private ground = (_x: number, _z: number) => 0;
  private wheels: Wheel[] = [];
  private steering = 0;

  constructor(private camera: THREE.PerspectiveCamera) {
    addEventListener("keydown", event => {
      this.keys.add(event.code);
      if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.code)) event.preventDefault();
    });
    addEventListener("keyup", event => this.keys.delete(event.code));
    this.buildCar();
    this.camera.position.set(0, 7, 15);
  }

  private buildCar() {
    const paint = new THREE.MeshStandardMaterial({ color: 0xa92f2a, metalness: 0.62, roughness: 0.28 });
    const accent = new THREE.MeshStandardMaterial({ color: 0x171d20, metalness: 0.42, roughness: 0.36 });
    const glass = new THREE.MeshStandardMaterial({ color: 0x172b32, metalness: 0.42, roughness: 0.16, side: THREE.DoubleSide });
    const rubber = new THREE.MeshStandardMaterial({ color: 0x101214, roughness: 0.96 });
    const alloy = new THREE.MeshStandardMaterial({ color: 0xaab3b4, metalness: 0.86, roughness: 0.24 });
    const chrome = new THREE.MeshStandardMaterial({ color: 0x727d7e, metalness: 0.92, roughness: 0.2 });
    const headlamp = new THREE.MeshStandardMaterial({ color: 0xfff1cc, emissive: 0x887044, emissiveIntensity: 0.7 });
    const tailLamp = new THREE.MeshStandardMaterial({ color: 0xb61e21, emissive: 0x6a090b, emissiveIntensity: 0.8 });

    const underbody = new THREE.Mesh(new RoundedBoxGeometry(1.86, 0.28, 4.12, 3, 0.07), accent);
    underbody.position.y = 0.48;
    this.object.add(underbody);

    const body = new THREE.Mesh(new RoundedBoxGeometry(2.04, 0.62, 4.38, 5, 0.13), paint);
    body.position.y = 0.79;
    body.castShadow = true;
    this.object.add(body);

    const hood = new THREE.Mesh(new RoundedBoxGeometry(1.88, 0.18, 1.28, 4, 0.07), paint);
    hood.position.set(0, 1.08, 1.38);
    hood.castShadow = true;
    this.object.add(hood);

    const trunk = new THREE.Mesh(new RoundedBoxGeometry(1.86, 0.16, 0.72, 4, 0.06), paint);
    trunk.position.set(0, 1.03, -1.78);
    this.object.add(trunk);

    const cabin = new THREE.Mesh(new RoundedBoxGeometry(1.72, 0.78, 2.35, 5, 0.14), paint);
    cabin.position.set(0, 1.38, -0.22);
    cabin.castShadow = true;
    this.object.add(cabin);

    const roof = new THREE.Mesh(new RoundedBoxGeometry(1.58, 0.12, 1.55, 4, 0.07), paint);
    roof.position.set(0, 1.79, -0.27);
    this.object.add(roof);

    const windshield = new THREE.Mesh(new RoundedBoxGeometry(1.48, 0.54, 0.055, 3, 0.025), glass);
    windshield.position.set(0, 1.42, 0.88);
    windshield.rotation.x = -0.42;
    this.object.add(windshield);

    const rearGlass = new THREE.Mesh(new RoundedBoxGeometry(1.43, 0.48, 0.05, 3, 0.02), glass);
    rearGlass.position.set(0, 1.43, -1.34);
    rearGlass.rotation.x = 0.43;
    this.object.add(rearGlass);

    for (const side of [-1, 1]) {
      const sideWindow = new THREE.Mesh(new RoundedBoxGeometry(0.055, 0.46, 1.46, 3, 0.025), glass);
      sideWindow.position.set(side * 0.865, 1.43, -0.25);
      this.object.add(sideWindow);

      const frontPillar = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.66, 0.1), paint);
      frontPillar.position.set(side * 0.82, 1.43, 0.63);
      frontPillar.rotation.x = -0.25;
      this.object.add(frontPillar);

      const rearPillar = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.62, 0.1), paint);
      rearPillar.position.set(side * 0.82, 1.43, -1.08);
      rearPillar.rotation.x = 0.25;
      this.object.add(rearPillar);

      const mirror = new THREE.Mesh(new RoundedBoxGeometry(0.22, 0.16, 0.26, 3, 0.05), accent);
      mirror.position.set(side * 1.03, 1.33, 0.58);
      this.object.add(mirror);

      for (const z of [-0.95, 0.25]) {
        const handle = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, 0.25), chrome);
        handle.position.set(side * 1.025, 0.98, z);
        this.object.add(handle);
      }
    }

    const frontBumper = new THREE.Mesh(new RoundedBoxGeometry(1.96, 0.2, 0.2, 4, 0.06), accent);
    frontBumper.position.set(0, 0.51, 2.18);
    this.object.add(frontBumper);
    const rearBumper = frontBumper.clone();
    rearBumper.position.z = -2.18;
    this.object.add(rearBumper);

    const grille = new THREE.Mesh(new RoundedBoxGeometry(0.7, 0.22, 0.055, 3, 0.025), accent);
    grille.position.set(0, 0.76, 2.205);
    this.object.add(grille);
    for (const x of [-0.12, 0, 0.12]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.17, 0.02), chrome);
      bar.position.set(x, 0.76, 2.24);
      this.object.add(bar);
    }

    for (const x of [-0.72, 0.72]) {
      const head = new THREE.Mesh(new RoundedBoxGeometry(0.46, 0.19, 0.08, 3, 0.035), headlamp);
      head.position.set(x, 0.91, 2.17);
      this.object.add(head);
      const tail = new THREE.Mesh(new RoundedBoxGeometry(0.48, 0.19, 0.075, 3, 0.035), tailLamp);
      tail.position.set(x, 0.9, -2.17);
      this.object.add(tail);
      const fog = new THREE.Mesh(new THREE.CircleGeometry(0.075, 12), headlamp);
      fog.position.set(x * 0.82, 0.57, 2.285);
      this.object.add(fog);
    }

    const plate = new THREE.Mesh(new RoundedBoxGeometry(0.62, 0.14, 0.025, 2, 0.01), new THREE.MeshStandardMaterial({ color: 0xe9e5d7, roughness: 0.8 }));
    plate.position.set(0, 0.58, 2.29);
    this.object.add(plate);

    const wheelGeometry = new THREE.CylinderGeometry(0.425, 0.425, 0.34, 24);
    const hubGeometry = new THREE.CylinderGeometry(0.245, 0.245, 0.36, 20);
    const rimRing = new THREE.TorusGeometry(0.28, 0.035, 7, 20);
    for (const x of [-1.04, 1.04]) {
      for (const z of [-1.38, 1.38]) {
        const pivot = new THREE.Group();
        pivot.position.set(x, 0.435, z);
        const tire = new THREE.Mesh(wheelGeometry, rubber);
        tire.rotation.z = Math.PI / 2;
        tire.castShadow = true;
        pivot.add(tire);

        const hub = new THREE.Mesh(hubGeometry, alloy);
        hub.rotation.z = Math.PI / 2;
        pivot.add(hub);

        for (const side of [-1, 1]) {
          const ring = new THREE.Mesh(rimRing, chrome);
          ring.rotation.y = Math.PI / 2;
          ring.position.x = side * 0.19;
          pivot.add(ring);
        }

        this.object.add(pivot);
        this.wheels.push({ mesh: tire, pivot, x, z, front: z > 0 });
      }
    }

    const roofAntenna = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.018, 0.3, 5), accent);
    roofAntenna.position.set(0.45, 1.98, -0.85);
    roofAntenna.rotation.x = -0.18;
    this.object.add(roofAntenna);
  }

  setGroundSampler(fn: (x: number, z: number) => number) {
    this.ground = fn;
  }

  setSpawn(x: number, z: number, yaw: number) {
    this.position.x = x;
    this.position.z = z;
    this.yaw = yaw;
    this.position.y = this.ground(x, z) + 0.16;
    this.object.position.set(x, this.position.y, z);
    this.object.rotation.set(0, yaw, 0);
  }

  update(dt: number) {
    const forward = Number(this.keys.has("KeyW") || this.keys.has("ArrowUp")) -
      Number(this.keys.has("KeyS") || this.keys.has("ArrowDown"));
    const steer = Number(this.keys.has("KeyD") || this.keys.has("ArrowRight")) -
      Number(this.keys.has("KeyA") || this.keys.has("ArrowLeft"));
    const handbrake = this.keys.has("Space");

    if (forward) this.speed += forward * (forward * this.speed < -0.5 ? 34 : 19) * dt;
    else this.speed *= Math.exp(-(handbrake ? 3.8 : 1.05) * dt);
    if (handbrake && Math.abs(this.speed) > 2) this.speed *= Math.exp(-1.6 * dt);
    this.speed = THREE.MathUtils.clamp(this.speed, -10, 42);

    this.steering = THREE.MathUtils.damp(this.steering, steer, 8, dt);
    const steeringAngle = this.steering * 0.52 * Math.max(0.14, 1 - Math.abs(this.speed) / 44);
    const wheelbase = 2.76;
    this.yaw += Math.tan(steeringAngle) * this.speed / wheelbase * dt;
    this.position.x += Math.sin(this.yaw) * this.speed * dt;
    this.position.z += Math.cos(this.yaw) * this.speed * dt;

    const contacts = this.wheels.map(wheel => {
      const wx = this.position.x + Math.cos(this.yaw) * wheel.x + Math.sin(this.yaw) * wheel.z;
      const wz = this.position.z - Math.sin(this.yaw) * wheel.x + Math.cos(this.yaw) * wheel.z;
      return this.ground(wx, wz);
    });
    const front = (contacts[1] + contacts[3]) / 2;
    const rear = (contacts[0] + contacts[2]) / 2;
    const left = (contacts[0] + contacts[1]) / 2;
    const right = (contacts[2] + contacts[3]) / 2;
    const targetPitch = Math.atan2(rear - front, 2.76);
    const targetRoll = Math.atan2(right - left, 2.08);
    this.pitch = THREE.MathUtils.damp(this.pitch, targetPitch, 9, dt);
    this.roll = THREE.MathUtils.damp(this.roll, targetRoll, 9, dt);
    this.position.y = contacts.reduce((sum, value) => sum + value, 0) / contacts.length + 0.16;

    this.object.position.set(this.position.x, this.position.y, this.position.z);
    this.object.rotation.order = "YXZ";
    this.object.rotation.set(this.pitch, this.yaw, this.roll);
    for (const wheel of this.wheels) {
      wheel.mesh.rotation.x += this.speed * dt / 0.425;
      if (wheel.front) wheel.pivot.rotation.y = this.steering * 0.38;
    }

    const target = new THREE.Vector3(
      this.position.x - Math.sin(this.yaw) * 11,
      this.position.y + 5.2,
      this.position.z - Math.cos(this.yaw) * 11
    );
    this.camera.position.lerp(target, 1 - Math.exp(-4.2 * dt));
    this.camera.lookAt(this.position.x, this.position.y + 1.1, this.position.z);
  }
}
