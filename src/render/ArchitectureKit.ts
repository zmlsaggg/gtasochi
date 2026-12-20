import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {architectureFit} from './architecture-fit.js';

type Template={high:THREE.BufferGeometry;low:THREE.BufferGeometry;bounds:THREE.Box3;wallWidth:number;wallDepth:number};
/** Authored MIT Strada architecture, adapted to standard Three lighting and mapped footprints. */
export class ArchitectureKit {
  private templates:Template[]=[];
  private material:THREE.MeshStandardMaterial|null=null;
  private disposed=false;
  async load(){
    const base=`${import.meta.env.BASE_URL}models/architecture/`,loader=new GLTFLoader();
    const atlas=await new THREE.TextureLoader().loadAsync(base+'atlas.webp');
    atlas.colorSpace=THREE.SRGBColorSpace;atlas.anisotropy=4;
    if(this.disposed){atlas.dispose();return;}
    const material=this.material=new THREE.MeshStandardMaterial({map:atlas,vertexColors:true,roughness:.86});
    material.onBeforeCompile=shader=>{
      shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute float _tile; varying float architectureTile;')
        .replace('#include <begin_vertex>','#include <begin_vertex>\narchitectureTile=_tile;');
      // Atlas addressing adapted from Strada src/villages.js, MIT (see asset license).
      shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying float architectureTile;')
        .replace('#include <map_fragment>',`
          vec2 repeatUV=vMapUv;
          vec2 dx=dFdx(repeatUV),dy=dFdy(repeatUV);
          float tile=floor(architectureTile+.5);
          vec2 st=vec2(mod(tile,8.),7.-floor(tile*.125))*.125;
          float spread=min(.065,.416*max(length(dx),length(dy)));
          vec2 f=clamp(fract(repeatUV),vec2(spread),vec2(1.-spread));
          vec2 atlasUV=st+(f*376.+4.)/3072.;
          vec4 architecturalTexel=textureGrad(map,atlasUV,clamp(dx,-.133,.133)*.12239583,clamp(dy,-.133,.133)*.12239583);
          diffuseColor*=architecturalTexel;
        `)
        .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
          // Small texture-derived relief: geometric normals still determine real silhouette.
          float value=dot(architecturalTexel.rgb,vec3(.39,.5,.11));
          vec3 a=dFdx(-vViewPosition),b=dFdy(-vViewPosition);
          vec3 rx=cross(b,normal),ry=cross(normal,a);
          float det=dot(a,rx);
          vec3 slope=(dFdx(value)*rx+dFdy(value)*ry)*sign(det)/max(abs(det),.0000001);
          normal=normalize(normal-clamp(.009*slope,vec3(-.12),vec3(.12)));
        `);
    };
    material.customProgramCacheKey=()=> 'strada-architecture-standard-v1';
    try{
      // Main vertical wall planes measured from the local GLB (source quantization: 1/512 m).
      const wallDimensions:Record<string,[number,number]>={luna:[12.1484375,8.740234375],castello:[10.28125,8.3203125],alba:[13.48828125,8.91015625],pineta:[10.44921875,7.66796875],duepini:[13.421875,8.470703125],rocca:[14.0703125,8.279296875]};
      const names=['luna','castello','alba','pineta','duepini','rocca'];
      const models=await Promise.all(names.map(name=>loader.loadAsync(base+name+'.glb')));
      for(const [index,name] of names.entries()){
        const model=models[index];
        const high=model.scene.getObjectByName('high') as THREE.Mesh,low=model.scene.getObjectByName('low') as THREE.Mesh;
        if(!high?.isMesh||!low?.isMesh)throw new Error('Architecture LOD missing');
        high.geometry.computeBoundingBox();
        for(const mesh of [high,low]){for(const m of Array.isArray(mesh.material)?mesh.material:[mesh.material])m.dispose();}
        if(this.disposed){high.geometry.dispose();low.geometry.dispose();continue;}
        this.templates.push({high:high.geometry,low:low.geometry,bounds:high.geometry.boundingBox!.clone(),wallWidth:wallDimensions[name][0],wallDepth:wallDimensions[name][1]});
      }
    }catch(error){this.dispose();throw error;}
  }
  create(points:{x:number;z:number}[],height:number,base:number,tags:Record<string,string>,seed:number){
    const fit=architectureFit(points,height,tags);
    if(!fit||!this.material||!this.templates.length)return null;
    const candidates=this.templates.filter(t=>{const size=t.bounds.getSize(new THREE.Vector3());return Math.abs(Math.log(fit.width/fit.depth/(size.x/size.z)))<.32 && fit.height/t.bounds.max.y>.65 && fit.height/t.bounds.max.y<1.45;});
    if(!candidates.length)return null;
    const template=candidates[seed%candidates.length],size=template.bounds.getSize(new THREE.Vector3()),center=template.bounds.getCenter(new THREE.Vector3());
    const root=new THREE.Group();root.name='Mapped Strada architecture';root.position.set(fit.x,base,fit.z);root.rotation.y=-fit.angle;
    root.userData.lodArchitecture=true;
    const lod=new THREE.LOD();root.add(lod);
    for(const [i,geometry] of [template.high,template.low].entries()){
      const mesh=new THREE.Mesh(geometry,this.material);mesh.scale.set(fit.width/size.x,fit.height/template.bounds.max.y,fit.depth/size.z);
      mesh.position.set(-center.x*mesh.scale.x,0,-center.z*mesh.scale.z);
      mesh.castShadow=true;mesh.receiveShadow=true;lod.addLevel(mesh,i===0?0:110);
    }
    root.updateMatrixWorld(true);
    const wall=lod.levels[0].object;
    const wallPoints=[[-template.wallWidth/2,-template.wallDepth],[template.wallWidth/2,-template.wallDepth],[template.wallWidth/2,0],[-template.wallWidth/2,0]];
    root.userData.buildingCollider={base,h:fit.height,pts:wallPoints.map(([x,z])=>{const p=new THREE.Vector3(x,0,z).applyMatrix4(wall.matrixWorld);return [p.x,-p.z];})};
    return root;
  }
  dispose(){this.disposed=true;for(const t of this.templates){t.high.dispose();t.low.dispose();}this.templates=[];this.material?.map?.dispose();this.material?.dispose();this.material=null;}
}
