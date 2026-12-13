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

export function createServices(world, scene, makeCar) {
  const active=[];
  const scratch=[];
  let nextId=1;

  function nearestRoad(x,y) {
    const candidates=world.roadGrid?.near(x,y,1200,scratch)??[];
    let best=null;
    for(const segment of candidates){
      const dx=segment.bx-segment.ax,dy=segment.by-segment.ay;
      const length2=dx*dx+dy*dy;
      const t=length2?Math.max(0,Math.min(1,((x-segment.ax)*dx+(y-segment.ay)*dy)/length2)):0;
      const px=segment.ax+dx*t,py=segment.ay+dy*t,d2=(x-px)**2+(y-py)**2;
      if(!best||d2<best.d2)best={x:px,y:py,d2,edge:segment.edge,heading:Math.atan2(dy,dx)};
    }
    return best;
  }

  function routeBetween(from,to) {
    if(!from?.edge||!to?.edge)return null;
    // A unit already on a one-way segment must continue toward its downstream node.
    // Starting at edge.a sent it backwards to the junction on the wrong side of the road.
    const start=from.edge.oneway?[from.edge.b]:[from.edge.a,from.edge.b];
    const goals=new Set(to.edge.oneway?[to.edge.a]:[to.edge.a,to.edge.b]);
    const goalPoints=[...goals].map(id=>world.nodes[id]);
    const heuristic=id=>Math.min(...goalPoints.map(p=>Math.hypot(p.x-world.nodes[id].x,p.y-world.nodes[id].y)));
    const dist=new Map(),previous=new Map(),heap=makeHeap();
    for(const id of start){const cost=Math.hypot(world.nodes[id].x-from.x,world.nodes[id].y-from.y);dist.set(id,cost);heap.push({id,score:cost+heuristic(id)});}
    let reached=null,iterations=0;
    while(heap.length&&iterations++<180000){
      const current=heap.pop(),known=dist.get(current.id);
      if(current.score>known+heuristic(current.id)+0.01)continue;
      if(goals.has(current.id)){reached=current.id;break;}
      const node=world.nodes[current.id];
      for(const edgeId of node.edges){
        const edge=world.edges[edgeId];
        if(!edge)continue;
        if(edge.oneway&&edge.a!==current.id)continue;
        const next=edge.a===current.id?edge.b:edge.a;
        const cost=known+edge.length;
        if(cost>=(dist.get(next)??Infinity))continue;
        dist.set(next,cost);previous.set(next,current.id);
        heap.push({id:next,score:cost+heuristic(next)});
      }
    }
    if(reached===null)return null;
    const ids=[reached];while(previous.has(ids[0]))ids.unshift(previous.get(ids[0]));
    return [{x:from.x,y:from.y},...ids.map(id=>({x:world.nodes[id].x,y:world.nodes[id].y})),{x:to.x,y:to.y}];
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
    const route=routeBetween(spawn,destination);
    if(!route||route.length<2)return {ok:false,message:"Не удалось построить маршрут по дорогам"};
    while(active.length>=8){const old=active.shift();scene.remove(old.mesh);}
    const car=createCar(spawn.x,spawn.y,spawn.heading);
    const mesh=makeCar(spec.color,{body:spec.body});
    addBeacon(mesh,type);scene.add(mesh);
    const unit={id:nextId++,type,spec,car,mesh,route,index:1,status:"responding",age:0,repath:0};
    active.push(unit);
    return {ok:true,message:spec.label+" приняла вызов · машина в пути",id:unit.id};
  }

  function update(dt,player,clock=0) {
    for(const unit of active){
      if(unit.status==="responding"){
        unit.repath-=dt;
        if(unit.repath<=0){
          unit.repath=3;
          const destination=nearestRoad(player.x,player.y);
          const current=nearestRoad(unit.car.x,unit.car.y);
          const route=routeBetween(current,destination);
          if(route?.length>1){unit.route=route;unit.index=1;}
        }
        let waypoint=unit.route[Math.min(unit.index,unit.route.length-1)];
        while(waypoint&&Math.hypot(waypoint.x-unit.car.x,waypoint.y-unit.car.y)<9&&unit.index<unit.route.length-1){
          waypoint=unit.route[++unit.index];
        }
        const distance=waypoint?Math.hypot(waypoint.x-unit.car.x,waypoint.y-unit.car.y):Infinity;
        if(distance<11&&unit.index===unit.route.length-1&&Math.hypot(player.x-unit.car.x,player.y-unit.car.y)<22){
          if(unit.status!=="arrived"){unit.status="arrived";unit.arrivedAt=unit.age;}
        } else if(waypoint){
          const desired=Math.atan2(waypoint.y-unit.car.y,waypoint.x-unit.car.x);
          let diff=desired-unit.car.heading;while(diff>Math.PI)diff-=Math.PI*2;while(diff<-Math.PI)diff+=Math.PI*2;
          stepCar(unit.car,{throttle:Math.abs(diff)>1.65?.25:1,steer:THREE.MathUtils.clamp(diff*1.35,-1,1),handbrake:false},dt,world,scratch);
        }
      }
      unit.age+=dt;
      if(unit.status==="arrived"&&unit.age-(unit.arrivedAt??unit.age)>38){
        unit.status="finished";
        scene.remove(unit.mesh);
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

  return {call,update,get active(){return active;}};
}
