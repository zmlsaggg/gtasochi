import { createCar, stepCar } from "./car.js";
import { groundAt } from "../world/ground.js";
import { orientToGround } from "./carvisual.js";

const TYPES = {
  police: { color: 0x244d9c, label: "Полиция", speed: 15 },
  ambulance: { color: 0xe9e9e4, label: "Скорая помощь", speed: 13 },
  fire: { color: 0xc52c20, label: "Пожарная служба", speed: 12 },
  taxi: { color: 0xe4b82f, label: "Такси", speed: 11 },
};

export function createServices(world, scene, makeCar) {
  const active = [];
  const scratch = [];
  let nextId = 1;

  function nearestRoad(x, y) {
    const candidates = world.roadGrid?.near(x, y, 1200, scratch) ?? [];
    let best = null;
    for (const edge of candidates) {
      const dx = edge.bx - edge.ax, dy = edge.by - edge.ay;
      const length2 = dx * dx + dy * dy;
      const t = length2 ? Math.max(0, Math.min(1, ((x-edge.ax)*dx+(y-edge.ay)*dy)/length2)) : 0;
      const px = edge.ax + dx*t, py = edge.ay + dy*t;
      const d2 = (x-px)**2 + (y-py)**2;
      if (!best || d2 < best.d2) best = { x:px, y:py, d2, heading:Math.atan2(dy,dx) };
    }
    return best;
  }

  function call(type, player) {
    const spec = TYPES[type];
    if (!spec) return { ok:false, message:"Неизвестный номер" };
    const road = nearestRoad(player.x, player.y);
    if (!road) return { ok:false, message:"Не удалось определить ближайшую улицу" };
    const angle = Math.atan2(player.y-road.y, player.x-road.x);
    const spawn = nearestRoad(road.x + Math.cos(angle+Math.PI)*55, road.y + Math.sin(angle+Math.PI)*55) ?? road;
    const car = createCar(spawn.x, spawn.y, spawn.heading);
    const mesh = makeCar(spec.color, type === "police" ? { police:true } : {});
    scene.add(mesh);
    const beacon = new (mesh.constructor)();
    const red = new (mesh.constructor)();
    // Lightweight roof beacons; no external model download is needed.
    const redLight = new (globalThis.THREE?.MeshBasicMaterial ?? Object)( { color:0xff2020 } );
    void beacon; void red; void redLight;
    const unit = { id:nextId++, type, spec, car, mesh, target:{x:player.x,y:player.y}, status:"responding", age:0 };
    active.push(unit);
    return { ok:true, message: spec.label + " выехала к вам", id:unit.id };
  }

  function update(dt, player, clock = 0) {
    for (const unit of active) {
      if (unit.status === "responding") {
        unit.target = { x:player.x, y:player.y };
        const dx = unit.target.x-unit.car.x, dy = unit.target.y-unit.car.y;
        const distance = Math.hypot(dx,dy);
        if (distance < 13) unit.status = "arrived";
        else {
          const desired = Math.atan2(dy,dx);
          let diff = desired-unit.car.heading;
          while(diff>Math.PI) diff-=Math.PI*2;
          while(diff<-Math.PI) diff+=Math.PI*2;
          stepCar(unit.car, {
            throttle: Math.abs(diff)>1.5 ? 0.35 : (distance>20 ? 1 : 0.4),
            steer: Math.max(-1,Math.min(1,diff*1.45)),
            handbrake:false
          }, dt, world, scratch);
        }
      }
      unit.age += dt;
      orientToGround(unit.mesh, unit.car.x, unit.car.y, unit.car.heading, groundAt(unit.car.x,unit.car.y));
      const light = unit.mesh.userData.lightbar;
      if (light) {
        const flash = Math.floor(clock*6)%2===0;
        if (light.blue) light.blue.emissiveIntensity = unit.status==="responding" && flash ? 3.2 : 0.08;
        if (light.red) light.red.emissiveIntensity = unit.status==="responding" && !flash ? 3.2 : 0.08;
      }
    }
  }

  return { call, update, get active(){ return active; } };
}
