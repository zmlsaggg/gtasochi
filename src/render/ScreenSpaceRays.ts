import * as THREE from 'three';
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js';
/** Experimental depth-buffer ray marching, NOT hardware RT or scene/path tracing.
 * One capped depth prepass; at most 20 probes per pixel, ground-facing surfaces only.
 * Off-screen/occluded geometry cannot be reflected. No history buffers or unbounded loops.
 */
export class ScreenSpaceRays extends ShaderPass {
 private target:THREE.WebGLRenderTarget|null=null;
 private depthMaterial=new THREE.MeshDepthMaterial();
 private size=new THREE.Vector2();
 constructor(){super({uniforms:{tDiffuse:{value:null},tDepth:{value:null},projection:{value:new THREE.Matrix4()},inverseProjection:{value:new THREE.Matrix4()},viewToWorld:{value:new THREE.Matrix4()},depthTexel:{value:new THREE.Vector2(1,1)},strength:{value:.12},steps:{value:10}},
 vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
 fragmentShader:`uniform sampler2D tDiffuse,tDepth;uniform mat4 projection,inverseProjection,viewToWorld;uniform vec2 depthTexel;uniform float strength;uniform int steps;varying vec2 vUv;
 vec3 positionAt(vec2 uv){float d=texture2D(tDepth,uv).x;vec4 p=inverseProjection*vec4(uv*2.-1.,d*2.-1.,1.);return p.xyz/p.w;}
 void main(){vec4 base=texture2D(tDiffuse,vUv);float depth=texture2D(tDepth,vUv).x;
 if(depth>.99998){gl_FragColor=base;return;}
 vec3 p=positionAt(vUv);vec3 r=positionAt(vUv+vec2(depthTexel.x,0.))-p,l=p-positionAt(vUv-vec2(depthTexel.x,0.));vec3 u=positionAt(vUv+vec2(0.,depthTexel.y))-p,b=p-positionAt(vUv-vec2(0.,depthTexel.y));vec3 rawNormal=cross(abs(r.z)<abs(l.z)?r:l,abs(u.z)<abs(b.z)?u:b);float normalLength=dot(rawNormal,rawNormal);if(!(normalLength>1.e-12)||normalLength>1.e20){gl_FragColor=base;return;}vec3 n=rawNormal*inversesqrt(normalLength);if(dot(n,-p)<0.)n=-n;
 vec3 worldNormal=mat3(viewToWorld)*n;
 if(worldNormal.y<.65||length(p)>100.){gl_FragColor=base;return;}
 vec3 dir=reflect(normalize(p),n),origin=p+n*.25;vec3 result=base.rgb;float hit=0.;
 for(int i=0;i<20;i++){if(i>=steps)break;float travel=.6+float(i)*1.25;vec3 q=origin+dir*travel;vec4 clip=projection*vec4(q,1.);if(clip.w<=0.)break;vec2 uv=clip.xy/clip.w*.5+.5;if(any(lessThan(uv,vec2(.01)))||any(greaterThan(uv,vec2(.99))))break;
 float d=texture2D(tDepth,uv).x;vec3 surface=positionAt(uv);float delta=surface.z-q.z;
 if(d<.99998&&delta>0.&&delta<.6&&distance(surface,p)>.7){float edge=smoothstep(0.,.12,min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y)));float fresnel=.2+.8*pow(1.-max(0.,dot(n,normalize(-p))),3.);hit=strength*edge*fresnel*(1.-float(i)/float(steps+1));result=texture2D(tDiffuse,uv).rgb;break;}}
 gl_FragColor=vec4(mix(base.rgb,result,hit),base.a);}`});this.enabled=false;}
 capture(renderer:THREE.WebGLRenderer,scene:THREE.Scene,camera:THREE.PerspectiveCamera){
  if(!this.enabled){if(this.target){this.target.dispose();this.target=null;}return;}
  if(!this.target){this.target=new THREE.WebGLRenderTarget(1,1);this.target.depthTexture=new THREE.DepthTexture(1,1,THREE.UnsignedIntType);}
  renderer.getDrawingBufferSize(this.size);const ratio=Math.min(.5,480/this.size.x,270/this.size.y),w=Math.max(1,Math.floor(this.size.x*ratio)),h=Math.max(1,Math.floor(this.size.y*ratio));
  if(this.target.width!==w||this.target.height!==h)this.target.setSize(w,h);
  const previous=renderer.getRenderTarget(),override=scene.overrideMaterial,shadow=renderer.shadowMap.autoUpdate;
  try{scene.overrideMaterial=this.depthMaterial;renderer.shadowMap.autoUpdate=false;renderer.setRenderTarget(this.target);renderer.clear();renderer.render(scene,camera);}
  finally{scene.overrideMaterial=override;renderer.shadowMap.autoUpdate=shadow;renderer.setRenderTarget(previous);}
  this.uniforms.depthTexel.value.set(1/w,1/h);
  this.uniforms.tDepth.value=this.target.depthTexture;this.uniforms.projection.value.copy(camera.projectionMatrix);this.uniforms.inverseProjection.value.copy(camera.projectionMatrixInverse);this.uniforms.viewToWorld.value.copy(camera.matrixWorld);
 }
 override dispose(){this.target?.dispose();this.depthMaterial.dispose();super.dispose();}
}
