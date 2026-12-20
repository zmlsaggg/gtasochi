import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/** One textured skinned hero, not a separate high-detail model for every NPC. */
export class CharacterVisual {
  private mixer: THREE.AnimationMixer | null = null;
  private actions = new Map<string,THREE.AnimationAction>();
  private active: THREE.AnimationAction | null = null;
  private loaded: THREE.Group | null = null;
  private disposed = false;
  ready = false;
  constructor(private parent: THREE.Group,private modelName="Superhero_Male_FullBody.gltf") {}
  async load() {
    const loader=new GLTFLoader(),base=`${import.meta.env.BASE_URL}models/player/`;
    const [model,animations]=await Promise.all([loader.loadAsync(`${base}${this.modelName}`),loader.loadAsync(`${base}locomotion.glb`)]);
    if(this.disposed){this.disposeObject(model.scene);return;}
    const root=model.scene;
    root.updateMatrixWorld(true);
    let triangles=0;
    root.traverse(object=>{
      if(!(object instanceof THREE.Mesh))return;
      triangles+=(object.geometry.index?.count ?? object.geometry.attributes.position.count)/3;
      object.castShadow=true;object.receiveShadow=true;
      // Animated bounds are not static bind-pose bounds. Only this hero bypasses mesh culling.
      object.frustumCulled=false;
      for(const material of Array.isArray(object.material)?object.material:[object.material]) {
        if(!(material instanceof THREE.MeshStandardMaterial))continue;
        material.side=THREE.FrontSide;
        if(material.map)material.map.anisotropy=2;
        if(material.name==='MI_Superhero_Male'||material.name==='MI_Superhero_Female') {
          if(object instanceof THREE.SkinnedMesh&&!object.geometry.hasAttribute('garmentCoordinates')){
            object.skeleton.update();const points=new Float32Array(object.geometry.attributes.position.count*3),v=new THREE.Vector3();
            for(let i=0;i<object.geometry.attributes.position.count;i++){v.fromBufferAttribute(object.geometry.attributes.position,i);object.applyBoneTransform(i,v);v.applyMatrix4(object.matrixWorld);v.toArray(points,i*3);}object.geometry.setAttribute('garmentCoordinates',new THREE.Float32BufferAttribute(points,3));
          }
          material.normalMap=null;material.roughnessMap=null;material.metalnessMap=null;material.roughness=.95;material.metalness=0;
          // Original inexpensive clothing treatment in bind space, preserving textured face/hands.
          material.onBeforeCompile=shader=>{
            shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute vec3 garmentCoordinates;varying vec3 garmentPosition;').replace('#include <begin_vertex>','#include <begin_vertex>\ngarmentPosition=garmentCoordinates;');
            shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 garmentPosition;').replace('#include <map_fragment>',`#include <map_fragment>
              vec3 p=garmentPosition;
              float pants=1.-smoothstep(.98,1.01,p.y);
              float shirt=smoothstep(.99,1.02,p.y)*(1.-smoothstep(1.48,1.54,p.y));
              float hands=smoothstep(.64,.76,abs(p.x));
              pants*=1.-hands; shirt*=1.-hands;
              vec3 cloth=mix(vec3(.06,.09,.14),vec3(.40,.28,.17),shirt);
              float weave=.96+.04*sin(p.y*450.)*sin(p.x*400.);
              diffuseColor.rgb=mix(diffuseColor.rgb,cloth*weave,max(pants,shirt));`);
          };
          material.customProgramCacheKey=()=> 'gts-hero-garments-v3';
        }
      }
    });
    if(triangles>40000){this.disposeObject(root);throw new Error('Player model exceeds 40k triangle budget');}
    this.mixer=new THREE.AnimationMixer(root);
    for(const clip of animations.animations){const action=this.mixer.clipAction(clip);this.actions.set(clip.name,action);}
    // Only replace the fallback once all resources and the locomotion clips have loaded.
    for(const child of [...this.parent.children]) {this.parent.remove(child);this.disposeObject(child);}
    this.parent.add(root);this.loaded=root;this.ready=true;
    this.update(0,0);
  }
  update(dt:number,speed:number) {
    if(!this.mixer)return;
    const name=speed<.12?'Idle_Loop':speed>3.5?'Sprint_Loop':'Walk_Loop';
    const next=this.actions.get(name);
    if(next && next!==this.active){next.reset().fadeIn(.22).play();this.active?.fadeOut(.22);this.active=next;}
    if(this.active)this.active.timeScale=name==='Idle_Loop'?1:THREE.MathUtils.clamp(speed/(name==='Sprint_Loop'?5:2.7),.5,1.5);
    this.mixer.update(Math.min(Math.max(dt,0),.05));
  }
  private disposeObject(object:THREE.Object3D) {
    const geometries=new Set<THREE.BufferGeometry>(),materials=new Set<THREE.Material>(),textures=new Set<THREE.Texture>();
    object.traverse(child=>{if(child instanceof THREE.Mesh){geometries.add(child.geometry);for(const m of Array.isArray(child.material)?child.material:[child.material])materials.add(m);}});
    for(const m of materials){for(const value of Object.values(m))if(value instanceof THREE.Texture)textures.add(value);m.dispose();}
    for(const g of geometries)g.dispose();for(const t of textures)t.dispose();
  }
  dispose(){this.disposed=true;if(this.loaded){this.mixer?.stopAllAction();this.mixer?.uncacheRoot(this.loaded);this.disposeObject(this.loaded);this.loaded.removeFromParent();this.loaded=null;}}
}
