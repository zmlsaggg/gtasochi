/** Bounded directed road routing. Never invent a straight cross-country shortcut. */
export function roadRoute(world,from,to,maxVisited=12000){
 const nearest=p=>{let best=null,d=Infinity;for(const s of world.roadGrid.near(p.x,p.y,160,[])){const e=s.edge;if(e.pedestrianZone)continue;for(const [id,point] of [[e.a,e.pts[0]],[e.b,e.pts.at(-1)]]){const n=Math.hypot(point[0]-p.x,point[1]-p.y);if(n<d){d=n;best=id;}}}return best;};
 const start=nearest(from),goal=nearest(to);if(start==null||goal==null)return [];
 const queue=[start],seen=new Set(queue),previous=new Map();let index=0;
 while(index<queue.length&&index<maxVisited){const id=queue[index++];if(id===goal)break;for(const eid of world.nodes[id].edges){const e=world.edges[eid];if(e.pedestrianZone||e.oneway&&e.a!==id)continue;const next=e.a===id?e.b:e.a;if(seen.has(next))continue;seen.add(next);previous.set(next,{id,e});queue.push(next);}}
 if(start!==goal&&!previous.has(goal))return [];
 const parts=[];let id=goal;while(id!==start){const step=previous.get(id);parts.push(step.e.a===step.id?step.e.pts:[...step.e.pts].reverse());id=step.id;}
 return parts.reverse().flat();
}
