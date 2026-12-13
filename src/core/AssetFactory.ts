import * as THREE from "three";

export class AssetFactory {
  static facade(seed = 1, color = "#c8b7a0") {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 256;
    const context = canvas.getContext("2d")!;
    context.fillStyle = color;
    context.fillRect(0, 0, canvas.width, canvas.height);

    let state = seed >>> 0;
    const random = () => {
      state = (state * 1664525 + 1013904223) >>> 0;
      return state / 4294967296;
    };

    for (let row = 0; row < 3; row++) {
      const floorY = row * 85;
      context.fillStyle = "rgba(45,48,44,.12)";
      context.fillRect(0, floorY, 256, 3);
      for (let column = 0; column < 4; column++) {
        const x = 12 + column * 62;
        const y = floorY + 13 + random() * 5;
        const windowWidth = 39 + random() * 5;
        const windowHeight = 48 + random() * 7;

        context.fillStyle = "rgba(44,42,37,.55)";
        context.fillRect(x - 3, y - 3, windowWidth + 6, windowHeight + 8);
        context.fillStyle = random() > 0.23 ? "#283d43" : "#b8a77f";
        context.fillRect(x, y, windowWidth, windowHeight);
        context.fillStyle = "rgba(205,220,215,.26)";
        context.fillRect(x + 4, y + 3, 5, windowHeight - 7);
        context.fillStyle = "rgba(25,34,36,.7)";
        context.fillRect(x + windowWidth / 2 - 1, y, 2, windowHeight);

        if (random() > 0.62) {
          context.fillStyle = "#b8b5a7";
          context.fillRect(x - 4, y + windowHeight + 4, windowWidth + 8, 3);
          context.fillStyle = "#5c625b";
          context.fillRect(x - 3, y + windowHeight + 7, windowWidth + 6, 2);
        }
      }
    }

    context.fillStyle = "rgba(255,255,255,.12)";
    for (let x = 0; x < 256; x += 64) context.fillRect(x, 0, 2, 256);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    // One facade tile represents roughly five metres of wall and four-and-a-half metres of height.
    texture.repeat.set(0.2, 0.22);
    texture.anisotropy = 4;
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
