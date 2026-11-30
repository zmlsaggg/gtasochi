import * as THREE from "three";
type ElevationGrid={width:number;height:number;step:number;heights:number[]};
export class TerrainBuilder{
 private static grid:ElevationGrid|null=null;
 static async create(){try{const r=await fetch(`${import.meta.env.BASE_URL}data/elevation-grid.json`);if(r.ok)this.grid=await r.json() as ElevationGrid;}catch{this.grid=null;}
 const grid=this.grid,w=grid?.width??80,h=grid?.height??80,step=grid?.step??25,v:number[]=[],idx:number[]=[];
 for(let z=0;z<h;z++)for(let x=0;x<w;x++){const y=grid?.heights[z*w+x]??Math.sin(x*.12)*3+Math.cos(z*.09)*4;v.push((x-(w-1)/2)*step,y,((h-1)/2-z)*step);}
 for(let z=0;z<h-1;z++)for(let x=0;x<w-1;x++){const a=z*w+x,b=a+1,c=a+w,d=c+1;idx.push(a,c,b,b,c,d);}
 const g=new THREE.BufferGeometry();g.setAttribute("position",new THREE.Float32BufferAttribute(v,3));g.setIndex(idx);g.computeVertexNormals();const mesh=new THREE.Mesh(g,new THREE.MeshStandardMaterial({color:0x789078,roughness:1}));mesh.receiveShadow=true;return mesh;}
 static heightAt(x:number,z:number){const g=this.grid;if(!g)return Math.sin(x*.012)*3+Math.cos(z*.009)*4;const gx=THREE.MathUtils.clamp(x/g.step+(g.width-1)/2,0,g.width-1),gz=THREE.MathUtils.clamp((g.height-1)/2-z/g.step,0,g.height-1),x0=Math.floor(gx),z0=Math.floor(gz),x1=Math.min(x0+1,g.width-1),z1=Math.min(z0+1,g.height-1),tx=gx-x0,tz=gz-z0,a=g.heights[z0*g.width+x0],b=g.heights[z0*g.width+x1],c=g.heights[z1*g.width+x0],d=g.heights[z1*g.width+x1];return THREE.MathUtils.lerp(THREE.MathUtils.lerp(a,b,tx),THREE.MathUtils.lerp(c,d,tx),tz);}
}