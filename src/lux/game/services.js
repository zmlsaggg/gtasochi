import * as THREE from "three";
import { createCar, stepCar } from "./car.js";
import { groundAt } from "../world/ground.js";
import { orientToGround } from "./carvisual.js";

const TYPES = {
  ambulance: { color:0xf0f0eb, label:"Скорая помощь", body:"van", roof:0xfff4e8 },
  fire: { color:0xb92b22, label:"Пожарная служба", body:"van", roof:0xffdf35 },
  taxi: { color:0xe4b82f, label:"Такси", body:"wagon", roof:0xf6d66a }
};

function makeHeap() {
  const values=[];
  return {
    push(item) {
      values.push(item); let i=values.length-1;
      while(i>0){const p=(i-1)>>1;if(values[p].score<=item.score)break;values[i]=values[p];i=p;}
      values[i]=item;
    },
    pop() {
      if(!values.length)return null;
      const first=values[0],last=values.pop();
      if(values.length){let i=0;while(true){let c=i*2+1;if(c>=values.length)break;if(c+1<values.length&&values[c+1].score<values[c].score)c++;if(values[c].score>=last.score)break;values[i]=values[c];i=c;}values[i]=last;}
      return first;
    },
    get length(){return values.length;}
  };
}

function edgeParameter(edge,x,y){
 let best={distance:Infinity,at:0};
 for(let i=1;i<edge.pts.length;i++){const a=edge.pts[i-1],b=edge.pts[i],dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy||1))),distance=Math.hypot(x-a[0]-dx*t,y-a[1]-dy*t);if(distance<best.distance)best={distance,at:i-1+t};}
 return best.at;
}
function edgeSection(edge,from,to){
 const a=edgeParameter(edge,from.x,from.y),b=edgeParameter(edge,to.x,to.y),inner=[];
 for(let i=Math.floor(Math.min(a,b))+1;i<Math.max(a,b);i++)inner.push({x:edge.pts[i][0],y:edge.pts[i][1]});
 if(b<a)inner.reverse();return [from,...inner,to];
}
function releaseVehicle(root){root.traverse(o=>{if(o instanceof THREE.Mesh&&!o.userData.sharedService){o.geometry.dispose();for(const m of Array.isArray(o.material)?o.material:[o.material])m.dispose();}});}

export function createServices(world, scene, makeCar) {
  const active=[];
  const scratch=[];
  let nextId=1;

  function nearestRoad(x,y) {
    const candidates=world.roadGrid?.near(x,y,240,scratch)??[];
    let best=null;
    for(const segment of candidates){
      if(segment.edge.pedestrianZone||segment.edge.tunnel||segment.edge.width<3.2)continue;
      const dx=segment.bx-segment.ax,dy=segment.by-segment.ay;
      const length2=dx*dx+dy*dy;
      const t=length2?Math.max(0,Math.min(1,((x-segment.ax)*dx+(y-segment.ay)*dy)/length2)):0;
      const px=segment.ax+dx*t,py=segment.ay+dy*t,d2=(x-px)**2+(y-py)**2;
      if(!best||d2<best.d2)best={x:px,y:py,d2,edge:segment.edge,heading:Math.atan2(dy,dx)};
    }
    return best;
  }

  function* routeBetween(from,to) {
    if(!from?.edge||!to?.edge)return null;
    if(from.edge===to.edge){
      if(!from.edge.oneway||edgeParameter(from.edge,to.x,to.y)>=edgeParameter(from.edge,from.x,from.y))return edgeSection(from.edge,from,to);
    }
    // A unit already on a one-way segment must continue toward its downstream node.
    // Starting at edge.a sent it backwards to the junction on the wrong side of the road.
    const start=from.edge.oneway?[from.edge.b]:[from.edge.a,from.edge.b];
    const goals=new Set(to.edge.oneway?[to.edge.a]:[to.edge.a,to.edge.b]);
    const goalPoints=[...goals].map(id=>world.nodes[id]);
    const heuristic=id=>Math.min(...goalPoints.map(p=>Math.hypot(p.x-world.nodes[id].x,p.y-world.nodes[id].y)));
    const dist=new Map(),previous=new Map(),via=new Map(),heap=makeHeap();
    for(const id of start){const cost=Math.hypot(world.nodes[id].x-from.x,world.nodes[id].y-from.y);dist.set(id,cost);heap.push({id,score:cost+heuristic(id)});}
    let reached=null,iterations=0;
    while(heap.length&&iterations++<24000){
      if(iterations%64===0)yield null;
      const current=heap.pop(),known=dist.get(current.id);
      if(current.score>known+heuristic(current.id)+0.01)continue;
      if(goals.has(current.id)){reached=current.id;break;}
      const node=world.nodes[current.id];
      for(const edgeId of node.edges){
        const edge=world.edges[edgeId];
        if(!edge||edge.pedestrianZone||edge.width<3.2||edge.tunnel)continue;
        if(edge.oneway&&edge.a!==current.id)continue;
        const next=edge.a===current.id?edge.b:edge.a;
        const cost=known+edge.length;
        if(cost>=(dist.get(next)??Infinity))continue;
        dist.set(next,cost);previous.set(next,current.id);via.set(next,edge);
        heap.push({id:next,score:cost+heuristic(next)});
      }
    }
    if(reached===null)return null;
    const ids=[reached];while(previous.has(ids.at(-1)))ids.push(previous.get(ids.at(-1)));ids.reverse();
    const startNode=world.nodes[ids[0]],endNode=world.nodes[ids.at(-1)];
    const points=edgeSection(from.edge,from,{x:startNode.x,y:startNode.y});
    for(let i=1;i<ids.length;i++){const edge=via.get(ids[i]),pts=edge.a===ids[i-1]?edge.pts:[...edge.pts].reverse();for(const p of pts)points.push({x:p[0],y:p[1]});}
    points.push(...edgeSection(to.edge,{x:endNode.x,y:endNode.y},to).slice(1));return points;
  }

  function addBeacon(mesh,type) {
    if(type!=="taxi"){
      const bar=new THREE.Group();
      const red=new THREE.Mesh(new THREE.BoxGeometry(.36,.13,.2),new THREE.MeshStandardMaterial({color:0x551111,emissive:0xff2020,emissiveIntensity:.08}));
      const blue=new THREE.Mesh(new THREE.BoxGeometry(.36,.13,.2),new THREE.MeshStandardMaterial({color:0x101b55,emissive:0x204cff,emissiveIntensity:.08}));
      red.position.x=-.21;blue.position.x=.21;bar.add(red,blue);bar.position.set(0,1.08,0);mesh.add(bar);
      mesh.userData.lightbar={red:red.material,blue:blue.material,type};
    } else {
      const sign=new THREE.Mesh(new THREE.BoxGeometry(.5,.12,.18),new THREE.MeshStandardMaterial({color:0xf5df79,emissive:0x9a6b0a,emissiveIntensity:.35}));
      sign.position.y=1.2;mesh.add(sign);
    }
  }

  function call(type,player) {
    if(type==="police")return {ok:false,message:"Полиция вызывается через 102"};
    const spec=TYPES[type];
    if(!spec)return {ok:false,message:"Номер не найден"};
    const destination=nearestRoad(player.x,player.y);
    if(!destination)return {ok:false,message:"Не удалось определить ближайшую улицу"};
    const angle=Math.atan2(player.y-destination.y,player.x-destination.x);
    const spawn=nearestRoad(destination.x+Math.cos(angle+Math.PI)*115,destination.y+Math.sin(angle+Math.PI)*115);
    if(!spawn)return {ok:false,message:"Нет доступной дороги для отправки машины"};
    if(active.some(unit=>unit.type===type&&unit.status!=="finished"))return {ok:false,message:"Машина уже направлена к вам"};
    const route=[spawn,destination];
    while(active.length>=8){const old=active.shift();scene.remove(old.mesh);releaseVehicle(old.mesh);}
    const car=createCar(spawn.x,spawn.y,spawn.heading);
    const mesh=makeCar(spec.color,{body:spec.body});
    // Donor wheels/materials may be global caches. Only this unit's private clones are disposable.
    mesh.traverse(o=>{if(o instanceof THREE.Mesh){o.geometry=o.geometry.clone();o.material=Array.isArray(o.material)?o.material.map(m=>m.clone()):o.material.clone();}});
    addBeacon(mesh,type);scene.add(mesh);
    const unit={id:nextId++,type,spec,car,mesh,route,index:1,status:"dispatching",age:0,repath:8,routeJob:routeBetween(spawn,destination),destination};
    active.push(unit);
    return {ok:true,message:spec.label+" приняла вызов · машина в пути",id:unit.id};
  }

  function update(dt,player,clock=0) {
    const deadline=performance.now()+2;
    for(const unit of active){
      if(unit.status==='finished')continue;
      if(unit.routeJob&&performance.now()<deadline){
        let result;do{result=unit.routeJob.next();}while(!result.done&&performance.now()<deadline);
        if(result.done){unit.routeJob=null;if(result.value?.length>1){unit.route=result.value;unit.index=1;unit.status='responding';}else if(unit.status==='dispatching'){unit.status='finished';scene.remove(unit.mesh);releaseVehicle(unit.mesh);}}
      }
      if(unit.status==='finished')continue;
      if(unit.status==="responding"){
        unit.repath-=dt;
        if(unit.repath<=0&&!unit.routeJob&&Math.hypot(player.x-unit.destination.x,player.y-unit.destination.y)>40){
          unit.repath=8;
          const destination=nearestRoad(player.x,player.y);
          const current=nearestRoad(unit.car.x,unit.car.y);
          if(destination){unit.destination=destination;unit.routeJob=routeBetween(current,destination);}
        }
        let waypoint=unit.route[Math.min(unit.index,unit.route.length-1)];
        while(waypoint&&Math.hypot(waypoint.x-unit.car.x,waypoint.y-unit.car.y)<9&&unit.index<unit.route.length-1){
          waypoint=unit.route[++unit.index];
        }
        const distance=waypoint?Math.hypot(waypoint.x-unit.car.x,waypoint.y-unit.car.y):Infinity;
        if(distance<11&&unit.index===unit.route.length-1&&Math.hypot(player.x-unit.car.x,player.y-unit.car.y)<22){
          if(unit.status!=="arrived"){unit.status="arrived";unit.arrivedAt=unit.age;unit.car.vx=unit.car.vy=unit.car.speed=0;}
        } else if(waypoint){
          const desired=Math.atan2(waypoint.y-unit.car.y,waypoint.x-unit.car.x);
          let diff=desired-unit.car.heading;while(diff>Math.PI)diff-=Math.PI*2;while(diff<-Math.PI)diff+=Math.PI*2;
          stepCar(unit.car,{throttle:Math.abs(diff)>1.65?.25:1,steer:THREE.MathUtils.clamp(diff*1.35,-1,1),handbrake:false},dt,world,scratch);
        }
      }
      unit.age+=dt;
      if(unit.status==="arrived"&&unit.age-(unit.arrivedAt??unit.age)>38){
        unit.status="finished";
        scene.remove(unit.mesh);releaseVehicle(unit.mesh);
        continue;
      }
      orientToGround(unit.mesh,unit.car.x,unit.car.y,unit.car.heading,groundAt(unit.car.x,unit.car.y));
      const light=unit.mesh.userData.lightbar;
      if(light){
        const flash=Math.floor(clock*7)%2===0;
        light.blue.emissiveIntensity=unit.status==="responding"&&flash?3.5:.05;
        light.red.emissiveIntensity=unit.status==="responding"&&!flash?3.5:.05;
      }
    }
  }

  return {call,update,get active(){return active;},dispose(){for(const unit of active){scene.remove(unit.mesh);releaseVehicle(unit.mesh);}active.length=0;}};
}
