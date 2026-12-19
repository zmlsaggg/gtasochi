import * as THREE from 'three';
/** Existing licensed Strada atlas, cropped to padded tiles; no extra network asset or geometry. */
let cached:Promise<{windows:HTMLCanvasElement[];paving:THREE.CanvasTexture;roofs:THREE.CanvasTexture[]}>|null=null;
export function getStradaSurfaceTiles(){
 return cached??=new THREE.TextureLoader().loadAsync(`${import.meta.env.BASE_URL}models/architecture/atlas.webp`).then(atlas=>{
  const image=atlas.image as HTMLImageElement,tile=image.width/8;
  const crop=(column:number,row:number)=>{const canvas=document.createElement('canvas');canvas.width=canvas.height=192;canvas.getContext('2d')!.drawImage(image,column*tile+2,row*tile+2,tile-4,tile-4,0,0,192,192);return canvas;};
  const windows=[crop(1,1),crop(2,1)],paving=new THREE.CanvasTexture(crop(1,7));
  paving.name='Strada stone paving';paving.colorSpace=THREE.SRGBColorSpace;paving.wrapS=paving.wrapT=THREE.RepeatWrapping;paving.repeat.set(.65,.65);paving.anisotropy=4;
  const roofs=[new THREE.CanvasTexture(crop(4,0)),new THREE.CanvasTexture(crop(5,0))];
  for(const roof of roofs){roof.name='Strada roof tile';roof.colorSpace=THREE.SRGBColorSpace;roof.wrapS=roof.wrapT=THREE.RepeatWrapping;roof.repeat.set(.35,.35);roof.anisotropy=4;}
  atlas.dispose();return {windows,paving,roofs};
 });
}
