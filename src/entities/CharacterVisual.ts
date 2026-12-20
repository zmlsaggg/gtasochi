import {HERO_APPEARANCE} from '../game/appearance-profile.js';
import {citizenClothGLSL} from '../render/citizen-style.js';
import {addCitizenAccessories,updateCitizenAccessories} from '../render/CitizenAccessories';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export type CharacterAppearance={shirt:number;pants:number;pattern:number;hair:number;hairstyle:number;headwear:string;glasses:boolean};

/** One textured skinned hero, not a separate high-detail model for every NPC. */
export class CharacterVisual {
  private mixer: THREE.AnimationMixer | null = null;
  private actions = new Map<string,THREE.AnimationAction>();
  private active: THREE.AnimationAction | null = null;
  private loaded: THREE.Group | null = null;
  private disposed = false;
  private appearance:CharacterAppearance;
  private garmentUniforms={shirtColor:{value:new THREE.Color()},pantsColor:{value:new THREE.Color()},outfitPattern:{value:0}};
  ready = false;
  constructor(private parent: THREE.Group,private modelName="Superhero_Male_FullBody.gltf",appearance:Partial<CharacterAppearance>={}){this.appearance={...HERO_APPEARANCE,...appearance};this.setAppearance({});}
  setAppearance(appearance:Partial<CharacterAppearance>){
    Object.assign(this.appearance,appearance);this.garmentUniforms.shirtColor.value.setHex(this.appearance.shirt);this.garmentUniforms.pantsColor.value.setHex(this.appearance.pants);this.garmentUniforms.outfitPattern.value=this.appearance.pattern;
    if(this.loaded)updateCitizenAccessories(this.loaded,this.appearance);
  }
  get appearanceProfile(){return {...this.appearance};}
  private loadPromise:Promise<void>|null=null;
  load():Promise<void>{if(!this.loadPromise)this.loadPromise=this.loadAsset().catch(error=>{this.loadPromise=null;throw error;});return this.loadPromise;}
  private async loadAsset() {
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
          material.onBeforeCompile=shader=>{
            Object.assign(shader.uniforms,this.garmentUniforms);
            shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute vec3 garmentCoordinates;varying vec3 garment;').replace('#include <begin_vertex>','#include <begin_vertex>\ngarment=garmentCoordinates;');
            shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 garment;uniform vec3 shirtColor,pantsColor;uniform float outfitPattern;').replace('#include <map_fragment>',`#include <map_fragment>
              float hands=smoothstep(.64,.76,abs(garment.x));
              float legs=(1.-smoothstep(.98,1.01,garment.y))*(1.-hands);
              float shirt=smoothstep(.99,1.02,garment.y)*(1.-smoothstep(1.56,1.60,garment.y))*(1.-hands);
              shirt*=1.-smoothstep(1.48,1.54,garment.y)*(1.-smoothstep(.085,.12,abs(garment.x)));
              ${citizenClothGLSL}
              diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.025,.03,.035),1.-smoothstep(.12,.17,garment.y));`);
          };
          material.customProgramCacheKey=()=> 'gts-character-wardrobe-v4';
        }
      }
    });
    if(triangles>40000){this.disposeObject(root);throw new Error('Player model exceeds 40k triangle budget');}
    this.mixer=new THREE.AnimationMixer(root);
    for(const clip of animations.animations){const action=this.mixer.clipAction(clip);this.actions.set(clip.name,action);}
    // Only replace the fallback once all resources and the locomotion clips have loaded.
    for(const child of [...this.parent.children]) {this.parent.remove(child);this.disposeObject(child);}
    this.parent.add(root);this.loaded=root;addCitizenAccessories(root);this.setAppearance({});this.ready=true;
    this.update(0,0);
  }
  update(dt:number,speed:number) {
    if(!this.mixer)return;
    const name=speed<.12?'Idle_Loop':speed>3.5?'Sprint_Loop':'Walk_Loop';
    const next=this.actions.get(name);
    if(next && next!==this.active){next.reset();if(this.active){next.fadeIn(.22);this.active.fadeOut(.22);}else next.setEffectiveWeight(1);next.play();this.active=next;}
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
