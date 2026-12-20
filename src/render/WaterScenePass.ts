import * as THREE from 'three';
import {waterMaterial,waterScreen} from './WaterSurface';

/** Bounded opaque colour/depth capture for water refraction and short screen-space reflection rays. */
export class WaterScenePass {
  private target=new THREE.WebGLRenderTarget(1,1,{depthBuffer:true});
  private size=new THREE.Vector2();
  private frustum=new THREE.Frustum();
  private matrix=new THREE.Matrix4();
  constructor(){this.target.depthTexture=new THREE.DepthTexture(1,1,THREE.UnsignedIntType);this.target.texture.name='Water opaque scene';}
  capture(renderer:THREE.WebGLRenderer,scene:THREE.Scene,camera:THREE.PerspectiveCamera,enabled:boolean){
    waterScreen.enabled.value=false;
    if(!enabled)return;
    scene.updateMatrixWorld(true);camera.updateMatrixWorld();this.matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);this.frustum.setFromProjectionMatrix(this.matrix);
    const hidden:THREE.Mesh[]=[];
    scene.traverseVisible(o=>{if(o instanceof THREE.Mesh&&o.material===waterMaterial&&this.frustum.intersectsObject(o))hidden.push(o);});
    if(!hidden.length)return;
    renderer.getDrawingBufferSize(this.size);
    const ratio=Math.min(.5,960/this.size.x,540/this.size.y),w=Math.max(1,Math.floor(this.size.x*ratio)),h=Math.max(1,Math.floor(this.size.y*ratio));
    if(this.target.width!==w||this.target.height!==h)this.target.setSize(w,h);
    const previous=renderer.getRenderTarget(),shadow=renderer.shadowMap.autoUpdate,tone=renderer.toneMapping;
    for(const mesh of hidden)mesh.visible=false;
    try{
      renderer.shadowMap.autoUpdate=false;renderer.toneMapping=THREE.NoToneMapping;
      renderer.setRenderTarget(this.target);renderer.clear();renderer.render(scene,camera);
    }finally{
      renderer.setRenderTarget(previous);renderer.shadowMap.autoUpdate=shadow;renderer.toneMapping=tone;
      for(const mesh of hidden)mesh.visible=true;
    }
    waterScreen.color.value=this.target.texture;waterScreen.depth.value=this.target.depthTexture;
    waterScreen.resolution.value.copy(this.size);waterScreen.nearFar.value.set(camera.near,camera.far);
    waterScreen.projection.value.copy(camera.projectionMatrix);waterScreen.enabled.value=true;
  }
  dispose(){waterScreen.enabled.value=false;waterScreen.color.value=null;waterScreen.depth.value=null;this.target.dispose();}
}
