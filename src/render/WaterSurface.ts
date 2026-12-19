import * as THREE from "three";

// Analytic capillary waves in world space: continuous across streamed chunk boundaries.
const time = { value: 0 };
export const waterMaterial = new THREE.MeshPhysicalMaterial({
  color: 0x7bc2bf, metalness: 0, roughness: .16, transparent: true, opacity: .52,
  depthWrite: false, side: THREE.DoubleSide, clearcoat: 1, clearcoatRoughness: .12,
  ior: 1.333, envMapIntensity: 1.2
});
waterMaterial.onBeforeCompile = shader => {
  shader.uniforms.waterTime = time;
  shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 waterWorld; attribute float shoreDistance; varying float waterShore;')
    .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nwaterWorld=(modelMatrix*vec4(transformed,1.)).xyz;waterShore=shoreDistance;');
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform float waterTime; varying vec3 waterWorld; varying float waterShore; attribute float shoreDistance; varying float waterShore;')
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      vec2 p=waterWorld.xz;
      vec2 slope=vec2(cos(p.x*.7+p.y*.34+waterTime*.9)*.065+cos(p.x*2.1-p.y*1.5-waterTime*1.3)*.024,
        cos(p.x*.7+p.y*.34+waterTime*.9)*.032-cos(p.x*2.1-p.y*1.5-waterTime*1.3)*.019);
      vec3 waveNormal=normalize(vec3(-slope.x,1.,-slope.y));
      normal=normalize(mat3(viewMatrix)*waveNormal);
      if(!gl_FrontFacing) normal=-normal;
      #ifdef USE_CLEARCOAT
      clearcoatNormal=normal;
      #endif
    `)
    .replace('#include <opaque_fragment>', `
      float fresnel=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),4.);
      // OSM shoreline distance is an artistic depth proxy, not measured bathymetry.
      float offshore=smoothstep(0.,24.,waterShore);
      float surge=sin(waterWorld.x*.11+waterWorld.z*.08+waterTime*.8)*.35;
      float foam=(1.-smoothstep(.15,1.3,max(0.,waterShore+surge)))*(.45+.2*sin(waterTime*1.5+waterWorld.x*.7));
      outgoingLight=mix(outgoingLight*mix(vec3(1.12,1.12,1.),vec3(.44,.68,.8),offshore),vec3(.84,.92,.9),foam);
      diffuseColor.a=mix(mix(.18,.55,offshore),.88,fresnel);
      diffuseColor.a=max(diffuseColor.a,foam*.7);
      #include <opaque_fragment>`);
};
waterMaterial.customProgramCacheKey = () => 'gts-coastal-water-v2';
export function updateWater(seconds: number) { time.value = seconds; }
