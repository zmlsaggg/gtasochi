import * as THREE from 'three';
import {createVegetationScatter} from './Vegetation';
import {TerrainBuilder} from '../world/TerrainBuilder';
import {groundHeight,groundNormal} from '../lux/world/terrain.js';
/** Bounded near-ground scatter. Never places visual rocks/grass in streets, buildings or water. */
function blades(){const positions:number[]=[];for(let i=0;i<5;i++){const a=i*2.4,x=Math.cos(a)*.08,z=Math.sin(a)*.08,w=.025,h=.25+i*.045;positions.push(x-w,0,z,x+w,0,z,x+Math.sin(a)*.09,h,z+Math.cos(a)*.09);}const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.computeVertexNormals();return geometry;}
export class LocalGroundDetails {
 readonly root=new THREE.Group();private key='';private shrubs=createVegetationScatter(80);
 private urbanCanvas=document.createElement('canvas');private urbanTexture:THREE.CanvasTexture;
 private grass=new THREE.InstancedMesh(blades(),new THREE.MeshStandardMaterial({color:0x637d43,roughness:1,side:THREE.DoubleSide}),1400);
 private stones=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.22,0),new THREE.MeshStandardMaterial({color:0x827e71,roughness:.96}),130);
 constructor(){this.urbanCanvas.width=this.urbanCanvas.height=256;this.urbanTexture=new THREE.CanvasTexture(this.urbanCanvas);this.grass.frustumCulled=this.stones.frustumCulled=false;this.grass.count=this.stones.count=0;this.root.add(this.grass,this.stones,this.shrubs.root);}
 update(x:number,z:number,world:any,low=false){
  const key=`${Math.floor(x/28)}:${Math.floor(z/28)}:${low}:${world.buildings.length}`;if(key===this.key)return;this.key=key;
  const ctx=this.urbanCanvas.getContext('2d')!,span=240,minX=x-span/2,minZ=z-span/2;
  ctx.fillStyle='black';ctx.fillRect(0,0,256,256);ctx.strokeStyle='white';ctx.lineCap='round';ctx.fillStyle='white';
  const edges=world.roadGrid.near(x,-z,170,[]);
  for(const segment of edges){ctx.lineWidth=(segment.edge.width+25)/span*256;ctx.beginPath();ctx.moveTo((segment.ax-minX)/span*256,(-segment.ay-minZ)/span*256);ctx.lineTo((segment.bx-minX)/span*256,(-segment.by-minZ)/span*256);ctx.stroke();}
  for(const b of world.grid.near(x,-z,170,[])){ctx.beginPath();b.pts.forEach((p:number[],i:number)=>i?ctx.lineTo((p[0]-minX)/span*256,(-p[1]-minZ)/span*256):ctx.moveTo((p[0]-minX)/span*256,(-p[1]-minZ)/span*256));ctx.closePath();ctx.fill();}
  this.urbanTexture.needsUpdate=true;TerrainBuilder.setUrbanMask(this.urbanTexture,minX,minZ,span);
  let g=0,r=0,shrubs=0;const matrix=new THREE.Matrix4(),q=new THREE.Quaternion(),scale=new THREE.Vector3(),scratch:any[]=[];
  const cx=Math.floor(x/28)*28,cz=Math.floor(z/28)*28;
  const mask=ctx.getImageData(0,0,256,256).data;
  const cells=low?24:38,step=150/cells,startX=Math.floor((cx-75)/step),startZ=Math.floor((cz-75)/step),shrubCandidates:{x:number;z:number;h:number;angle:number}[]=[];
  for(let i=0;i<cells*cells;i++){
   const cellX=startX+i%cells,cellZ=startZ+Math.floor(i/cells);
   const hash=(n:number)=>{const v=Math.sin(n*127.1+cellX*311.7+cellZ*74.7)*43758.5453;return v-Math.floor(v)};
   const px=(cellX+.15+hash(1)*.7)*step,pz=(cellZ+.15+hash(2)*.7)*step;
   if(world.onRoad(px,-pz,2.8)||world.isWater(px,-pz))continue;
   if(world.grid.near(px,-pz,1,scratch).some((b:any)=>px>b.aabb.minX-1&&px<b.aabb.maxX+1&&-pz>b.aabb.minY-1&&-pz<b.aabb.maxY+1))continue;
   const mx=Math.max(0,Math.min(255,Math.floor((px-minX)/span*256))),my=Math.max(0,Math.min(255,Math.floor((pz-minZ)/span*256))),urban=mask[(my*256+mx)*4]>128;
   if(urban&&hash(77)>.35)continue;
   // Fill rural verges with shared photographic foliage, not invented buildings.
   // Deterministic, bounded and excluded from road/water/building footprints above.
   if(!urban&&hash(611)<.10){
    const height=1.1+hash(612)*3.5;shrubCandidates.push({x:px,z:pz,h:height,angle:hash(613)*6.28});
   }
   const h=groundHeight(px,pz),n=groundNormal(px,pz);q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP,hash(99)*6.28);
   const rock=n.y<.87||hash(321)>.94;
   if(rock){if(r>=130)continue;scale.set(.5+hash(7)*1.8,.4+hash(8),.5+hash(9));matrix.compose(new THREE.Vector3(px,h+.05,pz),q,scale);this.stones.setMatrixAt(r++,matrix);}
   else{if(g>=1400)continue;scale.setScalar(.5+hash(10));matrix.compose(new THREE.Vector3(px,h+.18*scale.x,pz),q,scale);this.grass.setMatrixAt(g++,matrix);}
  }
  shrubCandidates.sort((a,b)=>(a.x-cx)**2+(a.z-cz)**2-(b.x-cx)**2-(b.z-cz)**2);for(const plant of shrubCandidates.slice(0,low?28:80))this.shrubs.set(shrubs++,plant.x,groundHeight(plant.x,plant.z),plant.z,plant.h,plant.angle);
  this.shrubs.finish(shrubs);
  this.grass.count=g;this.stones.count=r;this.grass.instanceMatrix.needsUpdate=this.stones.instanceMatrix.needsUpdate=true;
 }
 dispose(){this.shrubs.dispose();this.urbanTexture.dispose();for(const mesh of [this.grass,this.stones]){mesh.geometry.dispose();(mesh.material as THREE.Material).dispose();}this.root.removeFromParent();}
}
