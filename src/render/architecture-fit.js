/** Conservative model-to-map fit. Irregular/landmark/high-rise footprints retain OSM geometry. */
export function architectureFit(points,height,tags={}) {
  if(points.length<4 || !Number.isFinite(height) || height<7 || height>28)return null
  if(tags.name || tags.shop || tags.amenity || tags.brand || tags.historic || tags.heritage || tags.man_made || tags['building:part'] || ['church','cathedral','mosque','stadium','industrial','warehouse','garages','roof'].includes(tags.building))return null
  let area=0,longest=0,angle=0
  for(let i=0;i<points.length;i++){
    const a=points[i],b=points[(i+1)%points.length],dx=b.x-a.x,dz=b.z-a.z
    area+=a.x*b.z-b.x*a.z
    if(dx*dx+dz*dz>longest){longest=dx*dx+dz*dz;angle=Math.atan2(dz,dx)}
  }
  const c=Math.cos(angle),s=Math.sin(angle)
  let x0=Infinity,x1=-Infinity,z0=Infinity,z1=-Infinity
  for(const p of points){const x=p.x*c+p.z*s,z=-p.x*s+p.z*c;x0=Math.min(x0,x);x1=Math.max(x1,x);z0=Math.min(z0,z);z1=Math.max(z1,z)}
  let width=x1-x0,depth=z1-z0
  if(width<depth){angle+=Math.PI/2;[width,depth]=[depth,width]}
  const coverage=Math.abs(area)/2/(width*depth)
  if(width<8||width>38||depth<6||depth>25||coverage<.91||width/depth>2)return null
  // Slightly inset envelope keeps roof overhangs inside the original collision footprint.
  return {x:(x0+x1)/2*c-(z0+z1)/2*s,z:(x0+x1)/2*s+(z0+z1)/2*c,angle,width:width*.96,depth:depth*.96,height,coverage}
}
