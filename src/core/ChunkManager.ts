import * as THREE from "three";
import type { WorldPosition } from "../types";
import { TerrainBuilder } from "../world/TerrainBuilder";
type Point = { x: number; z: number };
type Feature = { type: string; id: string; geometry: Point[]; height?: number; width?: number; name?: string; tags?: Record<string, string> };
type ChunkData = { features?: Feature[] };
type Loaded = { group: THREE.Group; features: number };
const materials = {
  road: new THREE.MeshStandardMaterial({ color: 0x343b3c, roughness: 0.96 }),
  building: [0xb7a58f, 0xc4b9a5, 0x9daca9, 0xd0c3ad, 0xaaa49a].map(color => new THREE.MeshStandardMaterial({ color, roughness: 0.92 })),
  park: new THREE.MeshStandardMaterial({ color: 0x527b55, roughness: 1 }),
  water: new THREE.MeshStandardMaterial({ color: 0x246b83, roughness: 0.25, metalness: 0.12 }),
  tree: new THREE.MeshStandardMaterial({ color: 0x315e3d, roughness: 1 }),
  trunk: new THREE.MeshStandardMaterial({ color: 0x72563b, roughness: 1 }),
  lamp: new THREE.MeshStandardMaterial({ color: 0x394244, metalness: 0.55, roughness: 0.5 })
};
export class ChunkManager {
  private loaded = new Map<string, Loaded>();
  private center = "";
  private totalFeatures = 0;
  constructor(private scene: THREE.Scene) {}
  async loadAround(position: WorldPosition) { await this.update(position, true); return this.totalFeatures; }
  async update(position: WorldPosition, force = false) {
    const cx = Math.floor(position.x / 250), cz = Math.floor(position.z / 250), key = `${cx}:${cz}`;
    if (!force && key === this.center) return;
    this.center = key;
    const keep = new Set<string>(), tasks: Promise<void>[] = [];
    for (let x = cx - 1; x <= cx + 1; x++) for (let z = cz - 1; z <= cz + 1; z++) {
      const id = `${x}:${z}`; keep.add(id);
      if (!this.loaded.has(id)) tasks.push(this.load(id));
    }
    await Promise.all(tasks);
    for (const [id, value] of this.loaded) if (!keep.has(id)) {
      this.scene.remove(value.group);
      value.group.traverse(object => { if (object instanceof THREE.Mesh) object.geometry.dispose(); });
      this.totalFeatures -= value.features;
      this.loaded.delete(id);
    }
  }
  private async load(id: string) {
    try {
      const response = await fetch(`${import.meta.env.BASE_URL}data/chunks/${id.replace(":", "_")}.json`);
      if (!response.ok) return;
      const data = await response.json() as ChunkData, group = new THREE.Group();
      let count = 0;
      for (const feature of data.features ?? []) { const object = this.buildFeature(feature); if (object) { group.add(object); count++; } }
      this.scene.add(group); this.loaded.set(id, { group, features: count }); this.totalFeatures += count;
    } catch (error) { console.warn(`Could not load Sochi map chunk ${id}`, error); }
  }
  private buildFeature(feature: Feature): THREE.Object3D | null {
    const points = feature.geometry;
    if (!points?.length) return null;
    if (feature.type === "road" && points.length >= 2) return this.buildRoad(points[0], points[1], feature.width ?? 5);
    if ((feature.type === "building" || feature.type === "park" || feature.type === "water") && points.length >= 4) return this.buildPolygon(feature);
    const p = points[0], y = TerrainBuilder.heightAt(p.x, p.z);
    if (feature.type === "tree") {
      const tree = new THREE.Group(), height = feature.height ?? 7;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.2, height * 0.42, 6), materials.trunk);
      trunk.position.set(p.x, y + height * 0.21, p.z);
      const crown = new THREE.Mesh(new THREE.ConeGeometry(height * 0.27, height * 0.78, 7), materials.tree);
      crown.position.set(p.x, y + height * 0.65, p.z); tree.add(trunk, crown); return tree;
    }
    if (feature.type === "lamp") {
      const lamp = new THREE.Group(), pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.11, 6, 6), materials.lamp);
      pole.position.set(p.x, y + 3, p.z);
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.12, 0.25), materials.lamp);
      head.position.set(p.x + 0.25, y + 5.85, p.z); lamp.add(pole, head); return lamp;
    }
    if (feature.type === "signal") {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.2, 6), materials.lamp);
      post.position.set(p.x, y + 1.6, p.z); return post;
    }
    if (feature.type === "poi") {
      const marker = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.18, 12), new THREE.MeshStandardMaterial({ color: 0xe4bd67 }));
      marker.position.set(p.x, y + 0.1, p.z); return marker;
    }
    return null;
  }
  private buildRoad(a: Point, b: Point, width: number) {
    const dx = b.x - a.x, dz = b.z - a.z, length = Math.hypot(dx, dz);
    if (length < 0.5) return new THREE.Group();
    const nx = -dz / length * width / 2, nz = dx / length * width / 2;
    const positions = [
      a.x + nx, TerrainBuilder.heightAt(a.x + nx, a.z + nz) + 0.14, a.z + nz,
      a.x - nx, TerrainBuilder.heightAt(a.x - nx, a.z - nz) + 0.14, a.z - nz,
      b.x + nx, TerrainBuilder.heightAt(b.x + nx, b.z + nz) + 0.14, b.z + nz,
      b.x - nx, TerrainBuilder.heightAt(b.x - nx, b.z - nz) + 0.14, b.z - nz
    ];
    const geometry = new THREE.BufferGeometry(); geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setIndex([0, 1, 2, 2, 1, 3]); geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, materials.road); mesh.receiveShadow = true; return mesh;
  }
  private buildPolygon(feature: Feature) {
    const points = feature.geometry, shape = new THREE.Shape();
    shape.moveTo(points[0].x, -points[0].z);
    for (let i = 1; i < points.length - 1; i++) shape.lineTo(points[i].x, -points[i].z);
    shape.closePath();
    const center = points.reduce((v, p) => ({ x: v.x + p.x / points.length, z: v.z + p.z / points.length }), { x: 0, z: 0 });
    if (feature.type === "building") {
      const geometry = new THREE.ExtrudeGeometry(shape, { depth: feature.height ?? 9, bevelEnabled: false, curveSegments: 1 });
      geometry.rotateX(-Math.PI / 2);
      const mesh = new THREE.Mesh(geometry, materials.building[Math.abs(Number(feature.id) || 0) % materials.building.length]);
      mesh.position.y = TerrainBuilder.heightAt(center.x, center.z); mesh.castShadow = true; mesh.receiveShadow = true; return mesh;
    }
    const geometry = new THREE.ShapeGeometry(shape); geometry.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geometry, feature.type === "water" ? materials.water : materials.park);
    mesh.position.y = TerrainBuilder.heightAt(center.x, center.z) + (feature.type === "water" ? 0.22 : 0.08);
    mesh.receiveShadow = true; return mesh;
  }
}
