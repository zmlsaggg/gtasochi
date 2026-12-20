import * as THREE from "three";

/** Original coastal art direction; camera-centred sky and local shadow coverage. */
export class Atmosphere {
  private sun = new THREE.DirectionalLight(0xffdfac, 2.8);
  // Cool moon fill keeps unlit facades and road materials readable after sunset.
  private moon = new THREE.DirectionalLight(0x9fbbe2, 0);
  private ambient = new THREE.HemisphereLight(0xc6e4ff, 0x536149, 1.6);
  private nightAmbient = new THREE.Color(0x75849b);
  private fog = new THREE.Fog(0xb9b9b1, 700, 3500);
  private uniforms = {
    daylight:{value:1},cloudCover:{value:0},
    zenith: { value: new THREE.Color() },
    horizon: { value: new THREE.Color() },
    sunDirection: { value: new THREE.Vector3() },
    sunTint: { value: new THREE.Color() }
  };
  private sky: THREE.Mesh;
  private cloud=0;
  private viewDistance=6000;
  setViewDistance(distance:number){this.viewDistance=distance;}
  setCloud(value:number){this.cloud=THREE.MathUtils.clamp(value,0,1);}
  private direction = new THREE.Vector3();
  private quality: "low" | "medium" | "high" = "high";
  private dayTop = new THREE.Color(0x599bd0);
  private nightTop = new THREE.Color(0x080f24);
  private dayHorizon = new THREE.Color(0xc3dce1);
  private duskHorizon = new THREE.Color(0xd89d7d);
  private nightHorizon = new THREE.Color(0x202c46);
  private warm = new THREE.Color(0xffbc83);
  private white = new THREE.Color(0xfff1d5);

  constructor(scene: THREE.Scene) {
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(4800, 24, 12), new THREE.ShaderMaterial({
      uniforms: this.uniforms, side: THREE.BackSide, depthWrite: false,
      vertexShader: `varying vec3 ray; void main(){ray=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position.z=gl_Position.w*.99999;}`,
      fragmentShader: `varying vec3 ray; uniform vec3 zenith,horizon,sunDirection,sunTint;uniform float daylight,cloudCover;
        float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
        float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);}
        float clouds(vec2 p){return noise(p)*.57+noise(p*2.03)*.28+noise(p*4.11)*.15;}
        void main(){ vec3 d=normalize(ray); float h=max(d.y,0.);
          vec3 color=mix(horizon,zenith,pow(h,.48));
          vec2 uv=vec2(atan(d.z,d.x)/6.2831853+.5,asin(clamp(d.y,-1.,1.))/3.14159265+.5);
          // Sky-only radiance: no photographed buildings, signage or ground hemisphere.
          vec2 cloudUV=d.xz/max(.18,d.y+.18)*3.;
          float cover=smoothstep(.56-cloudCover*.22,.78-cloudCover*.20,clouds(cloudUV));
          color=mix(color,mix(vec3(.18,.22,.30),vec3(.87,.90,.92),daylight),cover*smoothstep(.02,.18,d.y)*(.35+cloudCover*.5));
          float star=step(.9994,fract(sin(dot(floor(uv*vec2(2400.,1200.)),vec2(12.9898,78.233)))*43758.5453));
          color+=vec3(star*.5)*(1.-daylight)*smoothstep(.05,.3,d.y);
          float s=max(dot(d,sunDirection),0.);
          float above=smoothstep(-.04,.04,sunDirection.y);
          color+=sunTint*(pow(s,3200.)*2.2+pow(s,24.)*.16)*above;
          gl_FragColor=vec4(color,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    }));
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -100;
    this.sun.castShadow = true;
    this.moon.castShadow = false;
    this.sun.shadow.mapSize.set(3072, 3072);
    Object.assign(this.sun.shadow.camera, { left: -110, right: 110, top: 110, bottom: -110, near: 1, far: 650 });
    this.sun.shadow.bias = -0.00015;
    this.sun.shadow.normalBias = 0.12;
    scene.fog = this.fog;
    scene.add(this.sky, this.sun, this.sun.target, this.moon, this.moon.target, this.ambient);
    this.update(19.2, new THREE.Vector3(), new THREE.Vector3());
  }

  setQuality(quality: "low" | "medium" | "high") {
    this.quality = quality;
    const resolution = quality === "high" ? 3072 : quality === "medium" ? 2048 : 1024;
    if (this.sun.shadow.mapSize.x !== resolution || this.sun.shadow.mapSize.y !== resolution) {
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
      this.sun.shadow.mapSize.set(resolution, resolution);
      this.sun.shadow.needsUpdate = true;
    }
  }

  update(hours: number, eye: THREE.Vector3, focus: THREE.Vector3) {
    const angle = (hours - 6) / 24 * Math.PI * 2;
    const elevation = Math.sin(angle);
    const daylight = THREE.MathUtils.smoothstep(elevation, -0.22, 0.35);
    const twilight = (1 - THREE.MathUtils.smoothstep(Math.abs(elevation), 0.04, 0.45)) * daylight;
    this.uniforms.daylight.value=daylight;this.uniforms.cloudCover.value=this.cloud;
    this.direction.set(Math.cos(angle), elevation, -0.45).normalize();
    this.uniforms.zenith.value.copy(this.nightTop).lerp(this.dayTop, daylight);
    this.uniforms.horizon.value.copy(this.nightHorizon).lerp(this.dayHorizon, daylight).lerp(this.duskHorizon, twilight * 0.8);
    this.uniforms.sunDirection.value.copy(this.direction);
    this.uniforms.sunTint.value.copy(this.warm).lerp(this.white, Math.max(0, elevation));
    this.sky.position.copy(eye);
    this.fog.color.copy(this.uniforms.horizon.value);
    this.fog.near = this.quality === "low" ? 450 : 750;
    this.fog.far = this.quality === "low" ? 2200 : 3600;
    // The old 0.65 night hemisphere with a fully disabled sun left the entire city nearly black.
    // Keep a soft neutral sky fill and add a broad, shadow-free moon key after sunset.
    const night = 1 - daylight;
    this.ambient.color.copy(this.nightAmbient).lerp(this.dayHorizon, daylight);
    this.ambient.intensity = 0.95 + daylight * 0.75;
    this.sun.color.copy(this.uniforms.sunTint.value);
    this.sun.intensity = 3 * THREE.MathUtils.smoothstep(elevation, -0.06, 0.4);
    this.moon.target.position.copy(this.sun.target.position);
    this.moon.position.copy(this.moon.target.position).addScaledVector(this.direction, -300);
    this.moon.intensity = 1.05 * night;
    // Snap the local shadow window to texels to reduce shimmer while driving.
    const texel = 220 / this.sun.shadow.mapSize.x;
    this.sun.target.position.set(Math.round(focus.x / texel) * texel, focus.y, Math.round(focus.z / texel) * texel);
    this.sun.position.copy(this.sun.target.position).addScaledVector(this.direction, 300);
    this.uniforms.zenith.value.lerp(new THREE.Color(0x77838c),this.cloud*.7);
    this.uniforms.horizon.value.lerp(new THREE.Color(0x909da6),this.cloud*.65);
    this.fog.color.copy(this.uniforms.horizon.value);this.fog.far*=1-this.cloud*.45;
    this.fog.far=Math.min(this.fog.far,this.viewDistance*.95);this.fog.near=Math.min(this.fog.near,this.fog.far*.45);
    this.sun.intensity*=1-this.cloud*.8;this.ambient.intensity*=1-this.cloud*.2;
  }
  dispose(){this.sky.geometry.dispose();(this.sky.material as THREE.Material).dispose();for(const object of [this.sky,this.sun,this.sun.target,this.moon,this.moon.target,this.ambient])object.removeFromParent();this.sun.shadow.map?.dispose();}

}
