import * as THREE from 'three';
/** Two-scale photographic asphalt, anchored to world metres across streamed segments.
 * Keep original PBR normals; add low-frequency weathering without extra meshes/draw calls.
 */
export function enhanceStreetMaterial(material:THREE.MeshStandardMaterial){
 material.onBeforeCompile=shader=>{
  shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 streetPosition;').replace('#include <begin_vertex>','#include <begin_vertex>\nstreetPosition=(modelMatrix*vec4(position,1.)).xyz;');
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 streetPosition;').replace('#include <map_fragment>',`#include <map_fragment>
   #ifdef USE_MAP
    vec2 streetUV=streetPosition.xz*.145;
    vec3 secondary=texture2D(map,vec2(streetUV.y,-streetUV.x)+vec2(.37,.61)).rgb;
    diffuseColor.rgb=mix(diffuseColor.rgb,secondary*diffuse, .28);
    float wear=sin(streetPosition.x*.071+sin(streetPosition.z*.043))*sin(streetPosition.z*.095-streetPosition.x*.021);
    diffuseColor.rgb*=.94+wear*.065;
   #endif
  `);
 };
 material.customProgramCacheKey=()=> 'street-photographic-macro-v1';
}
