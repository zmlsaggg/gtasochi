function clamp01(value) {
  return Math.max(0, Math.min(1, value));
}

export function deriveFacadeMapData(pixels, width, height, seed = 1) {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 2 || height < 2 ||
      !pixels || pixels.length < width * height * 4) {
    throw new TypeError("Facade pixels must be an RGBA image with a valid size.");
  }

  const count = width * height;
  const heights = new Float32Array(count);
  const normal = new Uint8Array(count * 4);
  const roughness = new Uint8Array(count * 4);
  const emissive = new Uint8Array(count * 4);
  let state = (seed >>> 0) || 1;
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  let glassPixels = 0;
  let litWindows = 0;

  for (let i = 0; i < count; i++) {
    const source = i * 4;
    const r = pixels[source], g = pixels[source + 1], b = pixels[source + 2];
    const luminance = (r * .2126 + g * .7152 + b * .0722) / 255;
    const blueGlass = b > r + 10 && g > r + 7 && b < 190 && g < 185 && r < 135;
    const warmGlass = r > b + 22 && g > b + 12 && r < 185 && g < 150;
    const glass = blueGlass || warmGlass;

    heights[i] = glass ? .31 : .48 + luminance * .16;
    const rough = glass ? 42 : luminance > .78 ? 166 : 224;
    roughness[source] = rough;
    roughness[source + 1] = rough;
    roughness[source + 2] = rough;
    roughness[source + 3] = 255;

    emissive[source + 3] = 255;
    if (glass) {
      glassPixels++;
      if (random() > .58) {
        const warmth = random();
        emissive[source] = 255;
        emissive[source + 1] = Math.round(166 + warmth * 54);
        emissive[source + 2] = Math.round(94 + warmth * 62);
        litWindows++;
      }
    }
  }

  for (let y = 0; y < height; y++) {
    const above = Math.max(0, y - 1);
    const below = Math.min(height - 1, y + 1);
    for (let x = 0; x < width; x++) {
      const left = Math.max(0, x - 1);
      const right = Math.min(width - 1, x + 1);
      const dx = (heights[y * width + right] - heights[y * width + left]) * 2.8;
      const dy = (heights[below * width + x] - heights[above * width + x]) * 2.8;
      let nx = -dx, ny = -dy, nz = 1;
      const inverseLength = 1 / Math.hypot(nx, ny, nz);
      nx *= inverseLength; ny *= inverseLength; nz *= inverseLength;
      const target = (y * width + x) * 4;
      normal[target] = Math.round((nx * .5 + .5) * 255);
      normal[target + 1] = Math.round((ny * .5 + .5) * 255);
      normal[target + 2] = Math.round((nz * .5 + .5) * 255);
      normal[target + 3] = 255;
    }
  }

  return { normal, roughness, emissive, glassPixels, litWindows };
}
