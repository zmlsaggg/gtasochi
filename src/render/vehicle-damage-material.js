/** Shared bounded deformation shader; never mutates the licensed source geometry. */
export function installDamageShader(material,instanced=false,glass=false,body=false){
 const value={value:{x:0,y:0}};
 material.onBeforeCompile=shader=>{
  if(!instanced)shader.uniforms.vehicleDamage=value;
  const declaration=instanced?'attribute vec2 vehicleDamage;':'uniform vec2 vehicleDamage;';
  shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>\n${declaration}\nvarying vec2 damageState;`).replace('#include <begin_vertex>',`#include <begin_vertex>\ndamageState=vehicleDamage;\n${body?'float crush=smoothstep(.85,2.2,abs(transformed.z))*vehicleDamage.x;transformed.z*=1.-crush*.24;transformed.y-=crush*.15;transformed.x+=sin(transformed.z*9.+transformed.y*12.)*crush*.055;':''}`);
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec2 damageState;').replace('#include <color_fragment>',`#include <color_fragment>\n${glass?'if(damageState.y>.5)discard;':''}${body?'diffuseColor.rgb*=1.-damageState.x*.55;':''}`);
 };
 material.customProgramCacheKey=()=>`vehicle-damage-${instanced}-${glass}-${body}-v1`;
 return value;
}
