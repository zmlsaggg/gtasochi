import * as THREE from 'three';
/** Reuse short-lived bullet trails rather than allocate/dispose GPU buffers every shot frame.
 * Only idle storage is capped: active trails, colour, opacity and lifetime are unchanged.
 */
export class TracerPool {
  constructor(scene,maxIdle=128){this.scene=scene;this.maxIdle=maxIdle;this.active=[];this.idle=[];}
  spawn(from,to,colour=0xffdca1,opacity=.65,life=.055){
    let line=this.idle.pop();
    if(!line){
      const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array(6),3).setUsage(THREE.DynamicDrawUsage));
      line=new THREE.Line(geometry,new THREE.LineBasicMaterial({transparent:true}));
    }
    const position=line.geometry.attributes.position;
    position.setXYZ(0,from.x,from.y,from.z);position.setXYZ(1,to.x,to.y,to.z);position.needsUpdate=true;
    line.geometry.computeBoundingSphere();line.material.color.setHex(colour);line.material.opacity=opacity;
    this.scene.add(line);this.active.push({line,life});return line;
  }
  update(dt){
    if(!Number.isFinite(dt)||dt<=0)return;
    let keep=0;
    for(const item of this.active){
      item.life-=dt;
      if(item.life>0){this.active[keep++]=item;continue;}
      item.line.removeFromParent();
      if(this.idle.length<this.maxIdle)this.idle.push(item.line);else this.release(item.line);
    }
    this.active.length=keep;
  }
  release(line){line.removeFromParent();line.geometry.dispose();line.material.dispose();}
  dispose(){for(const item of this.active)this.release(item.line);for(const line of this.idle)this.release(line);this.active.length=0;this.idle.length=0;}
}
