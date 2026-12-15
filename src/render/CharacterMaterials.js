import * as THREE from 'three'

// Original painted face atlas; neutral base is multiplied by each person's skin colour.
export function faceMaterial() {
  const canvas=document.createElement('canvas');canvas.width=canvas.height=256
  const c=canvas.getContext('2d');c.fillStyle='#fff5ec';c.fillRect(0,0,256,256)
  let seed=71
  for(let i=0;i<5500;i++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0; const x=seed%256
    seed=(Math.imul(seed,1664525)+1013904223)>>>0; const y=seed%256
    c.fillStyle=i%2?'rgba(105,62,48,.035)':'rgba(255,255,255,.05)';c.fillRect(x,y,1,1)
  }
  const ellipse=(x,y,rx,ry,color)=>{c.fillStyle=color;c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fill()}
  // Forehead, cheek shading and restrained features, not a photorealistic scanned face.
  for(const x of [64,192]) {
    const g=c.createRadialGradient(x,158,1,x,158,36);g.addColorStop(0,'rgba(184,91,74,.17)');g.addColorStop(1,'rgba(184,91,74,0)');c.fillStyle=g;c.fillRect(x-36,122,72,72)
  }
  for(const x of [81,175]) {
    ellipse(x,106,23,11,'#cbb4a6');ellipse(x,108,19,7,'#eee8df');ellipse(x,108,6,7,'#66665b');ellipse(x,108,3,5,'#252827');ellipse(x-2,106,1.5,1.5,'#ffffff')
    c.strokeStyle='#62534a';c.lineWidth=5;c.beginPath();c.moveTo(x-20,88);c.quadraticCurveTo(x,81,x+20,89);c.stroke()
  }
  ellipse(128,150,8,4,'#ae8a76');ellipse(128,184,25,5,'#ac7a70');
  c.strokeStyle='#795c53';c.lineWidth=1.5;c.beginPath();c.moveTo(105,184);c.quadraticCurveTo(128,189,151,184);c.stroke()
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=4
  const material=new THREE.MeshStandardMaterial({map:texture,roughness:.78})
  material.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying float faceFront;').replace('#include <begin_vertex>','#include <begin_vertex>\nfaceFront=smoothstep(.055,.095,position.z);')
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying float faceFront;').replace('#include <map_fragment>','#ifdef USE_MAP\nvec4 faceTex=texture2D(map,vMapUv); diffuseColor*=mix(vec4(1.),faceTex,faceFront);\n#endif')
  }
  material.customProgramCacheKey=()=> 'gts-face-v1'
  return material
}

export function fabricMaterial() {
  const material=new THREE.MeshStandardMaterial({roughness:.94})
  material.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 fabricPosition;').replace('#include <begin_vertex>','#include <begin_vertex>\nfabricPosition=position;')
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 fabricPosition;').replace('#include <color_fragment>','#include <color_fragment>\nfloat weave=sin(fabricPosition.y*350.)*sin((fabricPosition.x+fabricPosition.z)*280.); diffuseColor.rgb*=.97+.025*weave;')
  }
  material.customProgramCacheKey=()=> 'gts-fabric-v1'
  return material
}
