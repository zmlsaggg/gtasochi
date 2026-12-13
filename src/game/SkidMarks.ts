import * as THREE from "three";
import { surfaceHeight } from "../lux/world/terrain.js";

/** Fixed-size ring buffer: two rear tyre ribbons, no per-frame mesh allocation. */
export class SkidMarks {
  private capacity = 768;
  private cursor = 0;
  private count = 0;
  private positions = new Float32Array(this.capacity * 18);
  private geometry = new THREE.BufferGeometry();
  private previous: [THREE.Vector3, THREE.Vector3] | null = null;
  private current: [THREE.Vector3, THREE.Vector3] = [new THREE.Vector3(), new THREE.Vector3()];

  constructor(scene: THREE.Scene) {
    this.geometry.setAttribute("position", new THREE.BufferAttribute(this.positions, 3).setUsage(THREE.DynamicDrawUsage));
    this.geometry.setDrawRange(0, 0);
    const mesh = new THREE.Mesh(this.geometry, new THREE.MeshBasicMaterial({ color: 0x13191b, transparent: true, opacity: 0.38, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
    mesh.frustumCulled = false;
    mesh.renderOrder = 1;
    scene.add(mesh);
  }

  update(x: number, y: number, heading: number, height: number, active: boolean) {
    if (!active) { this.previous = null; return; }
    const fx = Math.cos(heading), fy = Math.sin(heading);
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? -0.76 : 0.76;
      const px = x - fx * 1.25 - fy * side, py = y - fy * 1.25 + fx * side;
      this.current[i].set(px, surfaceHeight(px, -py, height) + 0.055, -py);
    }
    if (!this.previous) { this.previous = [this.current[0].clone(), this.current[1].clone()]; return; }
    const distance = this.current[0].distanceTo(this.previous[0]);
    if (distance < 0.35) return;
    if (distance < 5) {
      const nx = -fy * 0.105, nz = -fx * 0.105;
      for (let i = 0; i < 2; i++) {
        const a = this.previous[i], b = this.current[i];
        this.positions.set([
          a.x-nx,a.y,a.z-nz, b.x-nx,b.y,b.z-nz, a.x+nx,a.y,a.z+nz,
          a.x+nx,a.y,a.z+nz, b.x-nx,b.y,b.z-nz, b.x+nx,b.y,b.z+nz
        ], this.cursor * 18);
        this.cursor = (this.cursor + 1) % this.capacity;
        this.count = Math.min(this.capacity, this.count + 1);
      }
      this.geometry.attributes.position.needsUpdate = true;
      this.geometry.setDrawRange(0, this.count * 6);
    }
    for (let i = 0; i < 2; i++) this.previous[i].copy(this.current[i]);
  }
}
