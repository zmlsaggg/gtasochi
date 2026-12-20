import * as THREE from 'three';
/** Resize ordinary model/photo images on upload; keep source images for reversible preset changes.
 * Data/depth/cube/video/compressed textures, atlases and animated canvases are deliberately untouched.
 */
export class TextureQuality {
 private originals=new WeakMap<THREE.Source<any>,HTMLImageElement|ImageBitmap>();
 private applied=new WeakMap<THREE.Source<any>,number>();
 private next=0;
 update(scene:THREE.Scene,limit:number,now:number,force=false){
  if(!force&&now<this.next)return;this.next=now+.25;
  let uploads=0;const materials=new Set<THREE.Material>(),sources=new Set<THREE.Source<any>>();
  scene.traverse(o=>{if(!(o instanceof THREE.Mesh))return;
   for(const m of Array.isArray(o.material)?o.material:[o.material]){
    if(materials.has(m))continue;materials.add(m);
    for(const key of ['map','normalMap','roughnessMap','metalnessMap','emissiveMap','aoMap']){
     const texture=(m as any)[key] as THREE.Texture|undefined;if(!texture||texture instanceof THREE.DataTexture||texture instanceof THREE.CubeTexture||texture instanceof THREE.CompressedTexture)continue;
     const source=texture.source,image=source.data;if(sources.has(source))continue;sources.add(source);if(this.applied.get(source)===limit)continue;
     // Atlases can have pixel-sized colour cells: preserve their UV addressing exactly.
     if(/atlas|colormap/i.test(texture.name+String((image as {src?:string}|null)?.src??''))||texture.magFilter===THREE.NearestFilter)continue;
     const valid=(typeof HTMLImageElement!=='undefined'&&image instanceof HTMLImageElement)||(typeof ImageBitmap!=='undefined'&&image instanceof ImageBitmap);
     if(!this.originals.has(source)&&!valid)continue;
     const original=(this.originals.get(source)??image) as HTMLImageElement|ImageBitmap;
     if(!original.width||!original.height||uploads>=2)continue;
     this.originals.set(source,original);this.applied.set(source,limit);
     const ratio=Math.min(1,limit/Math.max(original.width,original.height));
     if(ratio<1){const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(original.width*ratio));canvas.height=Math.max(1,Math.round(original.height*ratio));const ctx=canvas.getContext('2d');if(!ctx)continue;ctx.drawImage(original,0,0,canvas.width,canvas.height);source.data=canvas;}else source.data=original;
     texture.anisotropy=Math.max(texture.anisotropy,limit<=512?1:limit<=1024?2:4);texture.needsUpdate=true;uploads++;
    }
   }
  });
  return uploads;
 }
}
