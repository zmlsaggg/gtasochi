import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {drapeGeometry} from '../lux/render/terrain-mesh.js';
import {edgeSupportHeight} from '../lux/world/terrain.js';
/** Visible infrastructure uses the SAME junction phases and road graph as traffic. */
export class RoadFurniture {
 readonly root=new THREE.Group();private key='';private world:any=null;
 private heads:{mesh:THREE.Mesh;junction:any;group:number;colour:string}[]=[];
 private white=new THREE.MeshStandardMaterial({color:0xdddcca,roughness:.96});private dark=new THREE.MeshStandardMaterial({color:0x353e3e,roughness:.85});
 private lamps=new Map<string,THREE.MeshStandardMaterial>(['red','amber','green'].map((name,i)=>[name,new THREE.MeshStandardMaterial({color:[0xff3333,0xffbd35,0x43e486][i],emissive:[0xff2222,0xffa522,0x22ee66][i],emissiveIntensity:2})]));
 update(x:number,z:number,world:any,signals:any,time:number){
  const key=`${Math.floor(x/80)}:${Math.floor(z/80)}`;if(this.key!==key){this.key=key;this.rebuild(x,z,world,signals);}
  for(const h of this.heads)h.mesh.visible=signals.lightFor(h.junction,h.group,time)===h.colour;
 }
 private clear(){for(const c of [...this.root.children]){c.traverse(o=>{if(o instanceof THREE.Mesh)o.geometry.dispose();});c.removeFromParent();}this.heads=[];this.world?.unregisterPropChunk?.('visible-road-furniture');}
 private rebuild(x:number,z:number,world:any,signals:any){
  this.clear();this.world=world;const stripes:THREE.BufferGeometry[]=[],posts:THREE.BufferGeometry[]=[],props:any[]=[],used=new Set<string>();
  const box=(w:number,h:number,d:number,px:number,py:number,pz:number,yaw=0)=>new THREE.BoxGeometry(w,h,d).rotateY(yaw).translate(px,py,pz);
  const crossing=(cx:number,cy:number,dx:number,dy:number,width:number,edge:any)=>{
   const key=`${Math.round(cx/6)}:${Math.round(cy/6)}`;if(used.has(key)||edge.tunnel||edge.bridge)return;used.add(key);
   const nx=-dy,ny=dx,count=Math.min(22,Math.floor((width-1)/.9));
   for(let i=0;i<count;i++){const offset=(i-(count-1)/2)*.9,ax=cx+nx*offset,ay=cy+ny*offset;
    const pts=[[-1.7,-.28],[1.7,-.28],[-1.7,.28],[1.7,.28]].map(([along,side])=>({x:ax+dx*along+nx*side,z:-(ay+dy*along+ny*side)}));
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pts.flatMap(p=>[p.x,.065,p.z]),3));g.setIndex([0,1,2,2,1,3]);(drapeGeometry as any)(g,.065);g.computeVertexNormals();stripes.push(g);
   }
  };
  const ids=new Set<number>();for(const segment of world.roadGrid.near(x,-z,240,[])){ids.add(segment.edge.a);ids.add(segment.edge.b);}
  const junctions=[...ids].map(id=>signals.junctions.get(id)).filter(Boolean).filter((j:any)=>Math.hypot(j.x-x,j.y+z)<220).sort((a:any,b:any)=>Math.hypot(a.x-x,a.y+z)-Math.hypot(b.x-x,b.y+z)).slice(0,10) as any[];
  for(const j of junctions)for(const [id,group]of j.groupOf){
   const edge=world.edges[id];if(!edge||edge.tunnel||edge.bridge||edge.pedestrianZone)continue;
   const far=edge.a===j.id?edge.pts[1]:edge.pts[edge.pts.length-2],length=Math.hypot(far[0]-j.x,far[1]-j.y);if(length<12)continue;
   const dx=(far[0]-j.x)/length,dy=(far[1]-j.y)/length,offset=Math.min(9,length*.35),cx=j.x+dx*offset,cy=j.y+dy*offset;
   crossing(cx,cy,dx,dy,edge.width,edge);
   const px=cx-dy*(edge.width/2+.65),py=cy+dx*(edge.width/2+.65),height=edgeSupportHeight(edge,px,py),yaw=Math.atan2(dx,dy);
   posts.push(new THREE.CylinderGeometry(.055,.065,3.4,6).translate(px,height+1.7,-py),box(.27,.82,.22,px,height+2.95,-py,yaw));
   props.push({x:px,y:py,r:.07,height:3.4,kind:'lamp',ref:{y:height}});
   for(const [i,colour]of ['red','amber','green'].entries()){
    const light=new THREE.Mesh(new THREE.SphereGeometry(.095,8,6),this.lamps.get(colour));light.position.set(px+dx*.15,height+3.2-i*.25,-py-dy*.15);this.root.add(light);this.heads.push({mesh:light,junction:j,group,colour});
   }
  }
  // Actual mapped mid-block crossings, snapped to the nearest eligible canonical segment.
  const mapped=(world.crossings??[]).filter(([cx,cy]:number[])=>Math.hypot(cx-x,cy+z)<220).slice(0,40);
  for(const [cx,cy]of mapped){let best:any=null,distance=15;for(const s of world.roadGrid.near(cx,cy,18,[])){if(s.edge.pedestrianZone||s.edge.width<4||s.edge.tunnel)continue;const dx=s.bx-s.ax,dy=s.by-s.ay,l=dx*dx+dy*dy,t=Math.max(0,Math.min(1,((cx-s.ax)*dx+(cy-s.ay)*dy)/(l||1))),px=s.ax+dx*t,py=s.ay+dy*t,d=Math.hypot(cx-px,cy-py);if(d<distance){best={s,px,py,dx:dx/Math.sqrt(l),dy:dy/Math.sqrt(l)};distance=d;}}if(best)crossing(best.px,best.py,best.dx,best.dy,best.s.edge.width,best.s.edge);}
  for(const [parts,material]of [[stripes,this.white],[posts,this.dark]] as [THREE.BufferGeometry[],THREE.Material][]){if(!parts.length)continue;const geometry=mergeGeometries(parts,false);for(const p of parts)p.dispose();if(geometry){const mesh=new THREE.Mesh(geometry,material);mesh.receiveShadow=true;this.root.add(mesh);}}
  world.registerPropChunk?.('visible-road-furniture',props);
 }
 dispose(){this.clear();this.white.dispose();this.dark.dispose();for(const m of this.lamps.values())m.dispose();this.root.removeFromParent();}
}
