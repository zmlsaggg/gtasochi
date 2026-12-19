import * as THREE from 'three';
import {WeatherService,type WeatherSnapshot} from '../api/WeatherService';
/** One smooth local weather state; real WMO snapshot when available, bounded offline cycle otherwise. */
export class Weather {
 readonly state={rain:0,cloud:0,wetness:0,temperature:18};
 private snapshot:WeatherSnapshot|null=null;
 private elapsed=0;
 private disposed=false;
 private rain:THREE.LineSegments;
 private uniforms={time:{value:0},amount:{value:0}};
 constructor(scene:THREE.Scene,provider:()=>Promise<WeatherSnapshot|null>=()=>WeatherService.current()){
  const points:number[]=[];
  for(let i=0;i<900;i++){const x=(Math.random()-.5)*70,y=Math.random()*35,z=(Math.random()-.5)*70;points.push(x,y,z,x+.12,y-.7,z);}
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  this.rain=new THREE.LineSegments(geometry,new THREE.ShaderMaterial({uniforms:this.uniforms,transparent:true,depthWrite:false,
   vertexShader:'uniform float time;void main(){vec3 p=position;p.y=mod(p.y-time*18.,35.);gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}',
   fragmentShader:'uniform float amount;void main(){gl_FragColor=vec4(.67,.79,.87,amount*.48);}'
  }));this.rain.frustumCulled=false;this.rain.visible=false;scene.add(this.rain);
  void provider().then(snapshot=>{if(!this.disposed)this.snapshot=snapshot;});
 }
 update(dt:number,focus:THREE.Vector3,mobile=false){
  this.elapsed+=Math.max(0,dt);
  const s=this.snapshot;
  const phase=this.elapsed%720;
  const targetRain=s?(s.code>=51?.65:0):(phase>240&&phase<480?.6:0);
  const targetCloud=s?(s.code>=2?.8:.1):(phase>160&&phase<540?.85:.1);
  const blend=1-Math.exp(-Math.max(0,dt)/18);
  this.state.rain=THREE.MathUtils.lerp(this.state.rain,targetRain,blend);
  this.state.cloud=THREE.MathUtils.lerp(this.state.cloud,targetCloud,blend);
  this.state.temperature=s?.temperature??18;
  this.state.wetness=THREE.MathUtils.lerp(this.state.wetness,this.state.rain,1-Math.exp(-Math.max(0,dt)/(this.state.rain>this.state.wetness?25:100)));
  this.uniforms.time.value=this.elapsed;this.uniforms.amount.value=this.state.rain;
  this.rain.position.copy(focus);this.rain.visible=this.state.rain>.01;this.rain.geometry.setDrawRange(0,mobile?600:1800);
  return this.state;
 }
 dispose(){this.disposed=true;this.rain.removeFromParent();this.rain.geometry.dispose();(this.rain.material as THREE.Material).dispose();}
}
