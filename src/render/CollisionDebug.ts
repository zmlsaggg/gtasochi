import * as THREE from 'three';
import {hullCorners} from '../lux/game/static-contact.js';
import {groundHeight} from '../lux/world/terrain.js';

type DebugWorld={buildings:any[];obstacles:{near:Function};bounds:any;boundaryCollision?:boolean;collisionDebug:{enabled:boolean;contacts:any[]}};
/** Opt-in F8 diagnostic; no per-frame broad-phase work or geometry allocation while disabled. */
export class CollisionDebug {
  private world:DebugWorld|null=null;
  private elapsed=0;
  private lines=new THREE.LineSegments(new THREE.BufferGeometry(),new THREE.LineBasicMaterial({vertexColors:true,depthTest:false,depthWrite:false,transparent:true,opacity:.85}));
  private label=document.createElement('pre');
  constructor(scene:THREE.Scene){
    this.lines.visible=false;this.lines.renderOrder=1000;scene.add(this.lines);
    this.label.style.cssText='display:none;position:fixed;top:65px;left:12px;z-index:900;max-width:75vw;white-space:pre-wrap;pointer-events:none;background:#101820dc;color:white;padding:10px;font:12px monospace';
    document.body.append(this.label);addEventListener('keydown',this.toggle);
  }
  setWorld(world:DebugWorld){this.world=world;}
  private toggle=(event:KeyboardEvent)=>{
    if(event.code!=='F8'||event.repeat||event.target instanceof HTMLInputElement||event.target instanceof HTMLTextAreaElement)return;
    if(this.world){
      event.preventDefault();
      if(event.shiftKey){
        const blob=new Blob([JSON.stringify({scope:'static-collision-diagnostics',contacts:this.world.collisionDebug.contacts},null,2)],{type:'application/json'});
        const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download='gts-collision-contacts.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);return;
      }
      this.world.collisionDebug.enabled=!this.world.collisionDebug.enabled;this.elapsed=1;
    }
  };
  update(car:any,dt:number){
    const world=this.world,enabled=!!world?.collisionDebug.enabled;
    this.lines.visible=enabled;this.label.style.display=enabled?'block':'none';if(!world||!enabled)return;
    this.elapsed+=dt;if(this.elapsed<.2)return;this.elapsed=0;
    const positions:number[]=[],colors:number[]=[];
    const segment=(a:number[],b:number[],color:THREE.Color)=>{positions.push(...a,...b);for(let i=0;i<2;i++)colors.push(color.r,color.g,color.b);};
    const ring=(points:number[][],base:number,color:number)=>{const c=new THREE.Color(color);for(let i=0;i<points.length;i++){const a=points[i],b=points[(i+1)%points.length];segment([a[0],base+.15,-a[1]],[b[0],base+.15,-b[1]],c);}};
    for(const building of world.buildings){
      const b=building.aabb;if(car.x<b.minX-120||car.x>b.maxX+120||car.y<b.minY-120||car.y>b.maxY+120)continue;
      const base=building.base??groundHeight(building.pts[0][0],-building.pts[0][1]);ring(building.pts,base,0xffa943);ring(building.pts,base+(building.h??12),0xffa943);
    }
    for(const prop of world.obstacles.near(car.x,car.y,120,[])){
      if(prop.broken)continue;
      const points=Array.from({length:12},(_,i)=>[prop.x+Math.cos(i*Math.PI/6)*prop.r,prop.y+Math.sin(i*Math.PI/6)*prop.r]);
      ring(points,prop.ref?.y??groundHeight(prop.x,-prop.y),0xff5577);
    }
    ring(hullCorners(car),car.elevation??0,0x65ff91);
    const b=world.bounds;if(b)ring([[b.minX,b.minY],[b.maxX,b.minY],[b.maxX,b.maxY],[b.minX,b.maxY]],car.elevation??0,0x65baff);
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    this.lines.geometry.dispose();this.lines.geometry=geometry;geometry.computeBoundingSphere();this.lines.frustumCulled=false;
    const recent=world.collisionDebug.contacts.slice(-4);
    this.label.textContent='F8 COLLIDERS (Shift+F8 export) · orange: walls · pink: props · green: car\nBlue: data extent (collision '+(world.boundaryCollision?'ON':'OFF')+')\n'+recent.map(c=>`${c.kind} id=${c.id} chunk=${c.chunk??'-'} x=${c.x.toFixed(2)} y=${c.y.toFixed(2)} h=${c.elevation.toFixed(2)}`).join('\n');
  }
  dispose(){removeEventListener('keydown',this.toggle);this.lines.removeFromParent();this.lines.geometry.dispose();(this.lines.material as THREE.Material).dispose();this.label.remove();}
}
