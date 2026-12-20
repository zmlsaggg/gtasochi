import * as THREE from "three";

export class AssetFactory {
  static facade(
    seed = 1,
    color = "#c8b7a0",
    era: "soviet" | "modern" | "historic" = "soviet",
    surfaceImage?: CanvasImageSource,
    windowImage?:CanvasImageSource
  ) {
    const canvas = document.createElement("canvas");
    canvas.width = 1024; canvas.height = 1024;
    const context = canvas.getContext("2d")!;
    context.fillStyle = color;
    context.fillRect(0, 0, 1024, 1024);
    if (surfaceImage) {
      const tileWidth = canvas.width / 6;
      const tileHeight = canvas.height / 7;
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = "high";
      for (let row = 0; row < 7; row++) {
        for (let col = 0; col < 6; col++) {
          context.drawImage(surfaceImage, col * tileWidth, row * tileHeight, tileWidth + 1, tileHeight + 1);
        }
      }
      context.globalCompositeOperation = "multiply";
      context.globalAlpha = .34;
      context.fillStyle = color;
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.globalAlpha = 1;
      context.globalCompositeOperation = "source-over";
    }
    context.setTransform(2, 0, 0, 2, 0, 0);
    let state = seed >>> 0;
    const random = () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };

    if (!windowImage && !surfaceImage && era === "soviet") {
      // Repeating concrete panel seams, inset windows, balconies and weathering.
      for (let row=0; row<6; row++) for (let col=0; col<5; col++) {
        const x=12+col*100, y=8+row*84, ww=52+random()*12, wh=48+random()*8;
        context.fillStyle="rgba(48,53,51,.24)";context.fillRect(x-8,y-5,ww+16,wh+18);
        context.fillStyle=random()>.28?"#263b43":"#b3a17b";context.fillRect(x,y,ww,wh);
        context.fillStyle="rgba(205,224,225,.28)";context.fillRect(x+5,y+5,7,wh-10);
        context.fillStyle="#aaa99e";context.fillRect(x-8,y+wh+7,ww+16,5);
        if(random()>.42){context.fillStyle="#777d78";context.fillRect(x-7,y+wh+12,ww+14,4);context.strokeStyle="#434a49";context.strokeRect(x-5,y+wh+13,ww+10,14);}
        context.fillStyle="rgba(255,255,255,.16)";context.fillRect(x-12,y-8,ww+24,2);
      }
      context.strokeStyle="rgba(65,68,64,.18)";context.lineWidth=2;
      for(let x=0;x<512;x+=100){context.beginPath();context.moveTo(x,0);context.lineTo(x,512);context.stroke();}
    } else if (!windowImage && !surfaceImage && era === "modern") {
      for(let row=0;row<8;row++)for(let col=0;col<5;col++){
        const x=10+col*101,y=8+row*64,ww=78+random()*8,wh=42+random()*8;
        context.fillStyle="#182c36";context.fillRect(x-4,y-4,ww+8,wh+8);
        const tint=["#355b68","#456c78","#263f4c","#b2b9b4"][Math.floor(random()*4)];
        context.fillStyle=tint;context.fillRect(x,y,ww,wh);
        context.fillStyle="rgba(225,239,235,.35)";context.fillRect(x+6,y+5,ww*.28,wh-10);
        context.fillStyle="#d0c8b6";context.fillRect(x-5,y+wh+5,ww+10,4);
        context.fillStyle="rgba(12,20,24,.75)";context.fillRect(x+ww*.48,y,2,wh);
      }
      context.fillStyle="rgba(240,239,224,.18)";for(let x=0;x<512;x+=101)context.fillRect(x,0,5,512);
    } else if (!windowImage && !surfaceImage) {
      for(let row=0;row<5;row++)for(let col=0;col<4;col++){
        const x=18+col*125,y=14+row*100,ww=72+random()*12,wh=56+random()*10;
        context.fillStyle="rgba(55,43,35,.28)";context.fillRect(x-5,y-5,ww+10,wh+12);
        context.fillStyle=random()>.5?"#344b55":"#9b7958";context.fillRect(x,y,ww,wh);
        context.fillStyle="rgba(231,219,192,.35)";context.fillRect(x+5,y+5,7,wh-10);
        context.fillStyle="#d7c6a8";context.fillRect(x-9,y+wh+6,ww+18,5);
        context.fillStyle="#a48c6d";context.fillRect(x-12,y-10,ww+24,6);
      }
      context.fillStyle="rgba(245,231,205,.14)";for(let y=0;y<512;y+=100)context.fillRect(0,y,512,3);
    }

    // Authored glass/frames from the licensed Strada atlas, never generated rectangle windows.
    // A 15 x 18 m sheet has five bays and six floors, maintaining real-world window scale.
    if(windowImage){
      for(let row=0;row<6;row++)for(let col=0;col<5;col++){
        const x=col*102.4+28,y=row*85.333+13;
        context.drawImage(windowImage,x,y,47,58);
      }
    }

    // Subtle dirt, rain streaks and sun fading prevent a perfectly clean repeating facade.
    for(let i=0;i<180;i++){
      const alpha=0.025+random()*0.055;
      context.fillStyle=`rgba(35,32,28,${alpha})`;
      const x=random()*512,y=random()*512;
      context.fillRect(x,y,1+random()*3,3+random()*18);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    // One 5-window by 6-floor tile covers ~15m × 18m.
    texture.repeat.set(1 / 15, 1 / 18);
    texture.anisotropy = 8;
    return texture;
  }

  static asphalt() {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 256;
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#343a3b";
    context.fillRect(0, 0, 256, 256);

    let state = 0xa57a11;
    const random = () => {
      state = (state * 1664525 + 1013904223) >>> 0;
      return state / 4294967296;
    };
    for (let i = 0; i < 2600; i++) {
      const tone = Math.floor(35 + random() * 52);
      const alpha = 0.12 + random() * 0.24;
      context.fillStyle = `rgba(${tone},${tone},${tone},${alpha})`;
      const size = 0.6 + random() * 2;
      context.fillRect(random() * 256, random() * 256, size, size);
    }
    for (let i = 0; i < 14; i++) {
      context.fillStyle = "rgba(16,21,22,.12)";
      context.beginPath();
      context.ellipse(random() * 256, random() * 256, 8 + random() * 24, 2 + random() * 5, random() * Math.PI, 0, Math.PI * 2);
      context.fill();
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = 4;
    return texture;
  }
}
