import * as THREE from "three";
import { retailStyle } from "./map-style.js";
import { TerrainBuilder } from "./TerrainBuilder";
type Point = { x: number; z: number };
const metal = new THREE.MeshStandardMaterial({ color: 0x505856, roughness: .75 });
const wood = new THREE.MeshStandardMaterial({ color: 0x886343, roughness: .9 });
const glass = new THREE.MeshStandardMaterial({ color: 0x486e79, roughness: .35 });
const signs = new Map<string, THREE.Material>();
function box(group: THREE.Group, w: number, h: number, d: number, x: number, y: number, z: number, material: THREE.Material) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x,y,z); mesh.castShadow = true; mesh.receiveShadow = true; group.add(mesh);
}

/** Original procedural details: no external model downloads or trademark logo textures. */
export function retailDetails(points: Point[], tags: Record<string,string>, name: string, base: number, height: number) {
  const style = retailStyle(tags, name);
  if (!style) return null;
  let a = points[0], b = points[1], longest = 0;
  for (let i=1; i<points.length; i++) {
    const length = Math.hypot(points[i].x-points[i-1].x, points[i].z-points[i-1].z);
    if (length > longest) { longest=length; a=points[i-1]; b=points[i]; }
  }
  if (longest < 4) return null;
  const group = new THREE.Group();
  const width = Math.min(longest*.8, style.kind === 'mall' ? 30 : 13);
  // Sign geometry sits on the actual mapped wall, never substitutes an axis-aligned box for it.
  group.position.set((a.x+b.x)/2,base,(a.z+b.z)/2);
  group.rotation.y = -Math.atan2(b.z-a.z,b.x-a.x);
  let sign = signs.get(style.label);
  if (!sign) {
    const canvas=document.createElement('canvas'); canvas.width=512; canvas.height=64;
    const ctx=canvas.getContext('2d')!;
    ctx.fillStyle=`#${style.color.toString(16).padStart(6,'0')}`;ctx.fillRect(0,0,512,64);
    ctx.fillStyle='#fff4df';ctx.font='bold 38px Arial';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillText(style.label.slice(0,32),256,33,480);
    const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;
    sign=new THREE.MeshStandardMaterial({map,roughness:.85});
    // Bound material/texture residency across streamed chunks.
    if (signs.size < 64) signs.set(style.label,sign);
    else { map.dispose(); sign.dispose(); sign=metal; }
  }
  box(group,width,.75,.28,0,Math.min(height-.6,3.6),0,sign);
  box(group,Math.min(width,8),2.3,.12,0,1.2,0,glass);
  box(group,Math.min(width+1,10),.16,1.4,0,2.75,0,metal);
  return group;
}

export function bridgeDetails(a: Point,b: Point,width: number,tags?: Record<string,string>) {
  if (!tags?.bridge || ['no','false'].includes(tags.bridge) || (tags.tunnel && tags.tunnel !== 'no')) return null;
  const group=new THREE.Group(), dx=b.x-a.x,dz=b.z-a.z,length=Math.hypot(dx,dz);
  if (length < .5) return group;
  // Follow the exact same road deck sampler as the asphalt; no guessed bridge height.
  const count=Math.max(1,Math.ceil(length/5));
  for (let i=0;i<count;i++) for (const side of [-1,1]) {
    const t=(i+.5)/count, x=a.x+dx*t-dz/length*width/2*side,z=a.z+dz*t+dx/length*width/2*side;
    const y=TerrainBuilder.roadHeightAt(x,z,tags);
    const rail=new THREE.Group();rail.position.set(x,y,z);rail.rotation.y=-Math.atan2(dz,dx);
    box(rail,length/count+.06,.13,.12,0,.95,0,metal);
    box(rail,.12,.95,.12,0,.475,0,metal);group.add(rail);
  }
  return group;
}

export function parkBench(x: number,z: number,yaw=0) {
  const group=new THREE.Group();group.position.set(x,TerrainBuilder.heightAt(x,z),z);group.rotation.y=yaw;
  box(group,1.7,.12,.48,0,.48,0,wood);
  box(group,1.7,.4,.1,0,.82,-.22,wood);
  for(const side of [-.6,.6]) box(group,.1,.45,.42,side,.225,0,metal);
  return group;
}
