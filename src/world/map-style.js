// Pure OSM classification shared by the bake and renderer. Never infer a brand from building size.
export function retailStyle(tags = {}, name = '') {
  const label = `${tags.brand ?? ''} ${tags.name ?? name}`;
  if (/пят[её]рочка|pyaterochka/i.test(label)) return { kind: 'grocery', label: 'Пятёрочка', color: 0xa82929 };
  if (/моремолл?|moremall/i.test(label)) return { kind: 'mall', label: 'МореМолл', color: 0x316d81 };
  if (tags.shop === 'mall' || tags.building === 'retail' && tags.shop === 'department_store') return { kind: 'mall', label: tags.name || name || 'Торговый центр', color: 0x577078 };
  if (tags.shop === 'supermarket' || tags.shop === 'convenience') return { kind: 'grocery', label: tags.name || name || 'Продукты', color: 0x54734a };
  return null;
}

export function pointInFootprint(point, polygon) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i], b = polygon[j];
    if ((a.z > point.z) !== (b.z > point.z) && point.x < (b.x-a.x)*(point.z-a.z)/(b.z-a.z)+a.x) inside = !inside;
  }
  return inside;
}

// Shared footprint of the rendered 1.7m bench, represented by overlapping immovable circles.
export function benchColliders(x, y) {
  return [-.6, 0, .6].map(offset => ({ x: x+offset, y, r: .32, kind: 'bench', hp: 0 }));
}

// XZ inputs match the renderer; output uses simulation XY. Overlap closes gaps for walkers.
export function railColliders(a, b, width, heightAt) {
  const dx=b.x-a.x, dz=b.z-a.z, length=Math.hypot(dx,dz);
  if (length < .5) return [];
  const count=Math.ceil(length/.5), result=[];
  for(let i=0;i<=count;i++) for(const side of [-1,1]) {
    const t=i/count, x=a.x+dx*t-dz/length*width/2*side, z=a.z+dz*t+dx/length*width/2*side;
    result.push({x,y:-z,r:.27,kind:'bridge_rail',hp:0,ref:{y:heightAt(x,z)}});
  }
  return result;
}
