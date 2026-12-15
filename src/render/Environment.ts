import * as THREE from "three";

/** Small generated coastal lighting probe, not a per-frame scene capture. */
export function createCoastalEnvironment(renderer: THREE.WebGLRenderer) {
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=256;
  const ctx=canvas.getContext('2d')!;
  const gradient=ctx.createLinearGradient(0,0,0,256);
  gradient.addColorStop(0,'#5984af');gradient.addColorStop(.43,'#c9dfeb');
  gradient.addColorStop(.5,'#f1e5cb');gradient.addColorStop(.54,'#758684');gradient.addColorStop(1,'#303f35');
  ctx.fillStyle=gradient;ctx.fillRect(0,0,512,256);
  const glow=ctx.createRadialGradient(150,75,2,150,75,52);
  glow.addColorStop(0,'rgba(255,246,218,1)');glow.addColorStop(.14,'rgba(255,242,216,.7)');glow.addColorStop(1,'rgba(255,242,216,0)');
  ctx.fillStyle=glow;ctx.fillRect(90,15,120,120);
  const source=new THREE.CanvasTexture(canvas);source.colorSpace=THREE.SRGBColorSpace;source.mapping=THREE.EquirectangularReflectionMapping;
  const generator=new THREE.PMREMGenerator(renderer);
  const target=generator.fromEquirectangular(source);
  generator.dispose();source.dispose();
  return target;
}
