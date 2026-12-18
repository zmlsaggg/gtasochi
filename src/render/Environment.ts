import * as THREE from "three";

function seededRandom(seed: number) {
  // Stable procedural clouds keep the reflection probe consistent between sessions.
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/** Equirectangular coastal light probe for facade glass, paint and wet surfaces. */
export function createCoastalEnvironment(renderer: THREE.WebGLRenderer) {
  const width = 1024, height = 512, horizon = 256;
  const canvas = document.createElement("canvas");
  canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext("2d")!;

  const sky = ctx.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, "#315578");
  sky.addColorStop(.35, "#7098b7");
  sky.addColorStop(.72, "#c8c9c0");
  sky.addColorStop(.91, "#f1c59c");
  sky.addColorStop(1, "#e5aa88");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, horizon);

  const sunX = 250, sunY = 142;
  const glow = ctx.createRadialGradient(sunX, sunY, 2, sunX, sunY, 122);
  glow.addColorStop(0, "rgba(255,249,226,.98)");
  glow.addColorStop(.1, "rgba(255,230,193,.62)");
  glow.addColorStop(.36, "rgba(255,197,156,.16)");
  glow.addColorStop(1, "rgba(255,197,156,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(sunX - 130, sunY - 130, 260, 260);

  const random = seededRandom(0x534f4348);
  for (let i = 0; i < 96; i++) {
    const x = random() * width, y = 24 + random() * 172;
    const rx = 22 + random() * 86, ry = 3 + random() * 12;
    const cloud = ctx.createRadialGradient(x, y, 0, x, y, rx);
    const alpha = .025 + random() * .075;
    cloud.addColorStop(0, "rgba(255,246,230," + alpha + ")");
    cloud.addColorStop(.58, "rgba(226,234,232," + (alpha * .55) + ")");
    cloud.addColorStop(1, "rgba(226,234,232,0)");
    ctx.fillStyle = cloud;
    ctx.fillRect(x - rx, y - ry * 2, rx * 2, ry * 4);
  }

  // Distant Caucasus silhouettes soften the horizon reflected in glass and vehicle paint.
  ctx.fillStyle = "#526b78";
  ctx.beginPath();
  ctx.moveTo(0, horizon);
  for (let x = 0; x <= width; x += 16) {
    const ridge = 235 + Math.sin(x * .011) * 8 + Math.sin(x * .039 + 1.7) * 5 + random() * 7;
    ctx.lineTo(x, ridge);
  }
  ctx.lineTo(width, horizon + 28);
  ctx.lineTo(0, horizon + 28);
  ctx.closePath();
  ctx.fill();

  const sea = ctx.createLinearGradient(0, horizon, 0, height);
  sea.addColorStop(0, "#7f9695");
  sea.addColorStop(.12, "#587c83");
  sea.addColorStop(.55, "#315866");
  sea.addColorStop(1, "#1c3548");
  ctx.fillStyle = sea;
  ctx.fillRect(0, horizon, width, height - horizon);

  const reflection = ctx.createLinearGradient(0, horizon, 0, horizon + 142);
  reflection.addColorStop(0, "rgba(255,225,190,.48)");
  reflection.addColorStop(.32, "rgba(255,210,177,.17)");
  reflection.addColorStop(1, "rgba(255,210,177,0)");
  ctx.fillStyle = reflection;
  ctx.fillRect(sunX - 74, horizon, 148, 142);

  for (let i = 0; i < 250; i++) {
    const x = random() * width;
    const y = horizon + 8 + random() * 210;
    const length = 4 + random() * (i < 38 ? 76 : 30);
    ctx.strokeStyle = i < 38 ? "rgba(255,232,204,.16)" : "rgba(197,218,216,.075)";
    ctx.lineWidth = .4 + random() * 1.2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + length, y + random() * .8);
    ctx.stroke();
  }

  const source = new THREE.CanvasTexture(canvas);
  source.colorSpace = THREE.SRGBColorSpace;
  source.mapping = THREE.EquirectangularReflectionMapping;
  source.generateMipmaps = true;
  source.minFilter = THREE.LinearMipmapLinearFilter;
  const generator = new THREE.PMREMGenerator(renderer);
  generator.compileEquirectangularShader();
  const target = generator.fromEquirectangular(source);
  generator.dispose();
  source.dispose();
  return target;
}
