// This asset's painted panels/windows were material-batched, but retain disconnected topology.
// Recover WHOLE connected surface components; do not slice triangles through a guessed rectangle.
export function connectedSurfaceParts(positions,indices){
 const count=positions.length/3,parent=Int32Array.from({length:count},(_,i)=>i),weld=new Map();
 const find=i=>{while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i];}return i;};
 const union=(a,b)=>{parent[find(a)]=find(b);};
 for(let i=0;i<count;i++){const key=[0,1,2].map(k=>Math.round(positions[i*3+k]*10000)).join(':');if(weld.has(key))union(i,weld.get(key));else weld.set(key,i);}
 for(let i=0;i<indices.length;i+=3){union(indices[i],indices[i+1]);union(indices[i],indices[i+2]);}
 const parts=new Map();for(let i=0;i<indices.length;i+=3){const root=find(indices[i]);if(!parts.has(root))parts.set(root,{triangles:[],min:[Infinity,Infinity,Infinity],max:[-Infinity,-Infinity,-Infinity]});const p=parts.get(root);for(let j=0;j<3;j++){const v=indices[i+j];p.triangles.push(v);for(let k=0;k<3;k++){p.min[k]=Math.min(p.min[k],positions[v*3+k]);p.max[k]=Math.max(p.max[k],positions[v*3+k]);}}}return [...parts.values()];
}
export function octaviaDoorPart(material,part){
 if(!['primary','negru','glass.002','chrome','oglinzi','left','right'].includes(material))return null;
 const {min:a,max:b}=part;
 const side=a[0]>.58&&b[0]<1.13?'FR':b[0]<-.58&&a[0]>-1.13?'FL':null;
 if(!side||a[1]<-.24||b[1]>1.11||a[2]<-.59||b[2]>.71)return null;
 return side;
}
