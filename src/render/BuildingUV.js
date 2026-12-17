// ExtrudeGeometry material 0 = caps, 1 = walls. World-metre UVs retain window scale.
export function mapBuildingUV(geometry) {
 const p=geometry.attributes.position,n=geometry.attributes.normal,uv=geometry.attributes.uv;
 for(let i=0;i<p.count;i++) {
   if(Math.abs(n.getY(i))>.9) uv.setXY(i,p.getX(i),p.getZ(i));
   else uv.setXY(i,Math.abs(n.getX(i))>Math.abs(n.getZ(i))?p.getZ(i):p.getX(i),p.getY(i));
 }
 uv.needsUpdate=true;
 return geometry;
}
