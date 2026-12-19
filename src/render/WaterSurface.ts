import * as THREE from "three";

// Analytic capillary waves in world space: continuous across streamed chunk boundaries.
const time = { value: 0 };
export const waterScreen={
  enabled:{value:false},color:{value:null as THREE.Texture|null},depth:{value:null as THREE.DepthTexture|null},
  resolution:{value:new THREE.Vector2(1,1)},nearFar:{value:new THREE.Vector2(.1,2000)},projection:{value:new THREE.Matrix4()}
};
export const waterMaterial = new THREE.MeshPhysicalMaterial({
  color: 0x7bc2bf, metalness: 0, roughness: .16, transparent: true, opacity: .52,
  depthWrite: false, side: THREE.DoubleSide, clearcoat: 1, clearcoatRoughness: .12,
  ior: 1.333, envMapIntensity: 1.2
});
waterMaterial.onBeforeCompile = shader => {
  shader.uniforms.waterTime = time;
  Object.assign(shader.uniforms,{waterScreenEnabled:waterScreen.enabled,waterSceneColor:waterScreen.color,waterSceneDepth:waterScreen.depth,waterResolution:waterScreen.resolution,waterNearFar:waterScreen.nearFar,waterProjection:waterScreen.projection});
  shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 waterWorld; attribute float shoreDistance; varying float waterShore;')
    .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nwaterWorld=(modelMatrix*vec4(transformed,1.)).xyz;waterShore=shoreDistance;');
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform float waterTime; varying vec3 waterWorld; varying float waterShore; uniform bool waterScreenEnabled; uniform sampler2D waterSceneColor; uniform sampler2D waterSceneDepth; uniform vec2 waterResolution; uniform vec2 waterNearFar; uniform mat4 waterProjection;')
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      vec2 p=waterWorld.xz;
      vec2 slope=vec2(cos(p.x*.7+p.y*.34+waterTime*.9)*.065+cos(p.x*2.1-p.y*1.5-waterTime*1.3)*.024,
        cos(p.x*.7+p.y*.34+waterTime*.9)*.032-cos(p.x*2.1-p.y*1.5-waterTime*1.3)*.019);
      vec3 waveNormal=normalize(vec3(-slope.x,1.,-slope.y));
      normal=normalize(mat3(viewMatrix)*waveNormal);
      if(!gl_FrontFacing) normal=-normal;
    `)
    .replace('#include <clearcoat_normal_fragment_maps>', '#include <clearcoat_normal_fragment_maps>\n#ifdef USE_CLEARCOAT\nclearcoatNormal=normal;\n#endif')
    .replace('#include <opaque_fragment>', `
      float fresnel=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),4.);
      // OSM shoreline distance is an artistic depth proxy, not measured bathymetry.
      float offshore=smoothstep(0.,24.,waterShore);
      float surge=sin(waterWorld.x*.11+waterWorld.z*.08+waterTime*.8)*.35;
      float foam=(1.-smoothstep(.15,1.3,max(0.,waterShore+surge)))*(.45+.2*sin(waterTime*1.5+waterWorld.x*.7));
      outgoingLight=mix(outgoingLight*mix(vec3(1.12,1.12,1.),vec3(.44,.68,.8),offshore),vec3(.84,.92,.9),foam);
      diffuseColor.a=mix(mix(.18,.55,offshore),.88,fresnel);
      diffuseColor.a=max(diffuseColor.a,foam*.7);
      if(waterScreenEnabled){
        vec2 screenUV=gl_FragCoord.xy/waterResolution;
        float opaqueZ=-perspectiveDepthToViewZ(texture2D(waterSceneDepth,screenUV).r,waterNearFar.x,waterNearFar.y);
        float thickness=clamp(opaqueZ-vViewPosition.z,0.,45.);
        vec2 refractUV=clamp(screenUV+normal.xy*.012*min(thickness,2.),vec2(.001),vec2(.999));
        float refractZ=-perspectiveDepthToViewZ(texture2D(waterSceneDepth,refractUV).r,waterNearFar.x,waterNearFar.y);
        if(refractZ<vViewPosition.z)refractUV=screenUV;
        vec3 absorption=exp(-vec3(.18,.065,.04)*thickness);
        vec3 transmitted=texture2D(waterSceneColor,refractUV).rgb*absorption+vec3(.025,.12,.14)*(1.-absorption);
        vec3 reflected=outgoingLight;
        vec3 ray=-vViewPosition+normal*.08;
        vec3 direction=reflect(normalize(-vViewPosition),normal);
        float stride=.5,reflectionHit=0.;
        for(int stepIndex=0;stepIndex<12;stepIndex++){
          ray+=direction*stride;stride*=1.25;
          vec4 projected=waterProjection*vec4(ray,1.);
          vec2 uv=projected.xy/max(projected.w,.0001)*.5+.5;
          if(projected.w<=0.||any(lessThan(uv,vec2(.002)))||any(greaterThan(uv,vec2(.998))))break;
          float sceneZ=-perspectiveDepthToViewZ(texture2D(waterSceneDepth,uv).r,waterNearFar.x,waterNearFar.y);
          float delta=-ray.z-sceneZ;
          if(delta>0.&&delta<max(.3,stride*.7)){
            float edge=min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y));
            reflectionHit=smoothstep(0.,.1,edge)*.8;
            reflected=mix(reflected,texture2D(waterSceneColor,uv).rgb,reflectionHit);break;
          }
        }
        float depthFoam=(1.-smoothstep(.02,.5,thickness))*(.4+.15*sin(waterTime*1.4+waterWorld.x*.6));
        outgoingLight=mix(transmitted,reflected,mix(.06,.9,fresnel));
        outgoingLight=mix(outgoingLight,vec3(.82,.91,.89),depthFoam);
        // Colour already contains the opaque scene: avoid compositing that scene a second time.
        diffuseColor.a=1.;
      }
      #include <opaque_fragment>`);
};
waterMaterial.customProgramCacheKey = () => 'gts-coastal-water-v4-depth-ssr';
export function updateWater(seconds: number) { time.value = seconds; }
