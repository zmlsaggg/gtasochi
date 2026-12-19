const BUCKETS = ["glass", "litGlass", "frame", "balcony", "rail", "roof", "panel"];
function newBuckets() { return Object.fromEntries(BUCKETS.map((name) => [name, { positions: [], normals: [] }])); }

function addFace(bucket, center, u, normal, width, height, depth, corners, faceNormal) {
  const halfW = width * 0.5, halfH = height * 0.5, halfD = depth * 0.5;
  const order = [0, 1, 2, 0, 2, 3];
  const vertices = corners.map(([x, y, z]) => [
    center[0] + u[0] * x * halfW + normal[0] * z * halfD,
    center[1] + y * halfH,
    center[2] + u[1] * x * halfW + normal[1] * z * halfD
  ]);
  for (const index of order) { bucket.positions.push(...vertices[index]); bucket.normals.push(...faceNormal); }
}

function addBox(buckets, name, center, width, height, depth, u, normal) {
  if (!(width > 0 && height > 0 && depth > 0)) return;
  const bucket = buckets[name];
  if (!bucket) return;
  const faces = [
    { corners: [[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]], n: [normal[0],0,normal[1]] },
    { corners: [[1,-1,-1],[-1,-1,-1],[-1,1,-1],[1,1,-1]], n: [-normal[0],0,-normal[1]] },
    { corners: [[-1,1,1],[1,1,1],[1,1,-1],[-1,1,-1]], n: [0,1,0] },
    { corners: [[-1,-1,-1],[1,-1,-1],[1,-1,1],[-1,-1,1]], n: [0,-1,0] },
    { corners: [[1,-1,1],[1,-1,-1],[1,1,-1],[1,1,1]], n: [u[0],0,u[1]] },
    { corners: [[-1,-1,-1],[-1,-1,1],[-1,1,1],[-1,1,-1]], n: [-u[0],0,-u[1]] }
  ];
  for (const face of faces) addFace(bucket, center, u, normal, width, height, depth, face.corners, face.n);
}

function polygonArea(points) {
  let area = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length];
    area += a.x * b.z - b.x * a.z;
  }
  return area * 0.5;
}
function pointInPolygon(x, z, points) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const a = points[i], b = points[j];
    const crosses = (a.z > z) !== (b.z > z) &&
      x < ((b.x - a.x) * (z - a.z)) / ((b.z - a.z) || 1e-8) + a.x;
    if (crosses) inside = !inside;
  }
  return inside;
}
function hash(seed, a, b, c) {
  let value = (seed ^ Math.imul(a + 1, 0x9e3779b1) ^ Math.imul(b + 17, 0x85ebca6b) ^ Math.imul(c + 31, 0xc2b2ae35)) >>> 0;
  value ^= value >>> 16; value = Math.imul(value, 0x7feb352d) >>> 0; value ^= value >>> 15;
  return value >>> 0;
}

/** Builds deterministic facade fittings in world coordinates for the OSM extrusion. */
export function buildBuildingDetailData(points, baseY, buildingHeight, options = {}) {
  const buckets = newBuckets();
  if (!Array.isArray(points) || points.length < 3 || !Number.isFinite(baseY) ||
      !Number.isFinite(buildingHeight) || buildingHeight < 2.8) return buckets;
  const area = polygonArea(points);
  if (Math.abs(area) < 0.2) return buckets;
  const clockwise = area < 0;
  const era = options.era ?? "soviet";
  const seed = Number(options.seed ?? 1) >>> 0;
  const requestedLevels = Number(options.levels ?? 0);
  const levels = Math.max(1, Math.min(24, Number.isFinite(requestedLevels) && requestedLevels > 0
    ? Math.round(requestedLevels)
    : Math.round(buildingHeight / (era === "historic" ? 3.2 : 3.0))));
  const floorHeight = buildingHeight / levels;
  const pitch = era === "historic" ? 3.1 : era === "modern" ? 2.75 : 2.65;
  const windowWidthBase = era === "modern" ? 1.65 : era === "historic" ? 1.25 : 1.42;
  const windowHeight = Math.min(1.62, floorHeight * 0.58);
  const balconiesEnabled = options.balconies ?? era !== "historic";

  for (let edge = 0; edge < points.length; edge++) {
    const a = points[edge], b = points[(edge + 1) % points.length];
    const dx = b.x - a.x, dz = b.z - a.z, length = Math.hypot(dx, dz);
    if (length < 4.2) continue;
    const u = [dx / length, dz / length];
    // OSM rings may be clockwise or counter-clockwise; derive the outward wall normal.
    const n = clockwise ? [-u[1], u[0]] : [u[1], -u[0]];
    const margin = Math.min(1.0, length * 0.18), available = length - margin * 2;
    const count = Math.min(28, Math.floor(available / pitch));
    if (count < 1) continue;
    const spacing = available / (count + 1);
    const windowWidth = Math.min(windowWidthBase, spacing * 0.68);

    // Soviet panel blocks have repeated precast-panel joints between window bays.
    // These are a separate, shared geometry bucket so they remain cheap after chunk batching.
    if (era === "soviet" && buildingHeight >= 9 && count > 1) {
      for (let panel = 0; panel < count - 1; panel++) {
        const distance = margin + spacing * (panel + 1.5);
        const x = a.x + u[0] * distance, z = a.z + u[1] * distance;
        addBox(buckets, "panel",
          [x + n[0] * 0.052, baseY + buildingHeight * 0.5, z + n[1] * 0.052],
          0.038, buildingHeight - 0.12, 0.075, u, n);
      }
    }

    for (let floor = 0; floor < levels; floor++) {
      const sill = floor === 0 ? 0.58 : 0.72;
      const bottom = baseY + floor * floorHeight + sill;
      const winHeight = Math.min(windowHeight, floorHeight - sill - 0.34);
      if (winHeight < 0.82) continue;
      const centerY = bottom + winHeight * 0.5;
      for (let index = 0; index < count; index++) {
        const distance = margin + spacing * (index + 1);
        const x = a.x + u[0] * distance, z = a.z + u[1] * distance;
        const variation = hash(seed, edge, floor, index);
        const lit = variation % 100 < 13;
        const paneWidth = windowWidth * (variation % 7 === 0 ? 0.92 : 1);

        addBox(buckets, lit ? "litGlass" : "glass",
          [x + n[0] * 0.055, centerY, z + n[1] * 0.055],
          paneWidth, winHeight, 0.055, u, n);

        const frameDepth = 0.13, frameWidth = 0.075, sideOffset = paneWidth * 0.5 + frameWidth * 0.5;
        addBox(buckets, "frame",
          [x - u[0] * sideOffset + n[0] * 0.085, centerY, z - u[1] * sideOffset + n[1] * 0.085],
          frameWidth, winHeight + 0.16, frameDepth, u, n);
        addBox(buckets, "frame",
          [x + u[0] * sideOffset + n[0] * 0.085, centerY, z + u[1] * sideOffset + n[1] * 0.085],
          frameWidth, winHeight + 0.16, frameDepth, u, n);
        addBox(buckets, "frame",
          [x + n[0] * 0.085, bottom + winHeight + 0.04, z + n[1] * 0.085],
          paneWidth + frameWidth * 2, frameWidth, frameDepth, u, n);
        addBox(buckets, "frame",
          [x + n[0] * 0.085, bottom - 0.035, z + n[1] * 0.085],
          paneWidth + frameWidth * 2, frameWidth, frameDepth, u, n);
        if (paneWidth > 1.12) addBox(buckets, "frame",
          [x + n[0] * 0.12, centerY, z + n[1] * 0.12],
          0.045, winHeight, 0.07, u, n);
        // Deep projecting sill and lintel catch directional shadows.
        addBox(buckets, "frame",
          [x + n[0] * 0.16, bottom - 0.12, z + n[1] * 0.16],
          paneWidth + 0.26, 0.12, 0.28, u, n);

        const balconyPattern = era === "soviet"
          ? floor > 0 && floor % 2 === 1 && index % 3 === 1
          : era === "modern"
            ? floor > 0 && floor % 3 === 1 && index % 4 === 0
            : floor > 0 && floor % 2 === 1 && index % 3 === 0;
        if (balconiesEnabled && balconyPattern && variation % 5 !== 0) {
          const balconyWidth = paneWidth + 0.62;
          addBox(buckets, "balcony",
            [x + n[0] * 0.43, bottom - 0.19, z + n[1] * 0.43],
            balconyWidth, 0.14, 0.88, u, n);
          addBox(buckets, "rail",
            [x + n[0] * 0.84, bottom + 0.69, z + n[1] * 0.84],
            balconyWidth, 0.075, 0.075, u, n);
          addBox(buckets, "rail",
            [x + n[0] * 0.84, bottom + 0.16, z + n[1] * 0.84],
            balconyWidth, 0.055, 0.06, u, n);
          const posts = Math.max(3, Math.ceil(balconyWidth / 0.55));
          for (let post = 0; post <= posts; post++) {
            const offset = -balconyWidth * 0.5 + balconyWidth * post / posts;
            addBox(buckets, "rail",
              [x + u[0] * offset + n[0] * 0.84, bottom + 0.42, z + u[1] * offset + n[1] * 0.84],
              0.045, 0.56, 0.06, u, n);
          }
        }
      }

      if (era === "soviet" && floor > 0) addBox(buckets, "frame",
        [(a.x + b.x) * 0.5 + n[0] * 0.025, baseY + floor * floorHeight, (a.z + b.z) * 0.5 + n[1] * 0.025],
        length, 0.055, 0.1, u, n);
    }

    if (buildingHeight >= 7) addBox(buckets, "frame",
      [(a.x + b.x) * 0.5 + n[0] * 0.06, baseY + buildingHeight + 0.13, (a.z + b.z) * 0.5 + n[1] * 0.06],
      length + 0.08, 0.28, 0.22, u, n);
  }

  let centerX = 0, centerZ = 0;
  for (const point of points) { centerX += point.x / points.length; centerZ += point.z / points.length; }
  const spanX = Math.max(...points.map(p => p.x)) - Math.min(...points.map(p => p.x));
  const spanZ = Math.max(...points.map(p => p.z)) - Math.min(...points.map(p => p.z));
  if (buildingHeight > 10 && spanX > 7 && spanZ > 6 && pointInPolygon(centerX, centerZ, points)) {
    const equipmentCount = buildingHeight > 22 ? 2 : 1;
    for (let i = 0; i < equipmentCount; i++) {
      const offsetX = (i - (equipmentCount - 1) / 2) * 1.65;
      addBox(buckets, "roof", [centerX + offsetX, baseY + buildingHeight + 0.42, centerZ],
        1.2, 0.82, 0.92, [1, 0], [0, 1]);
      addBox(buckets, "roof", [centerX + offsetX, baseY + buildingHeight + 0.88, centerZ],
        0.76, 0.1, 0.62, [1, 0], [0, 1]);
    }
  }

  return Object.fromEntries(BUCKETS.map((name) => [
    name, { positions: new Float32Array(buckets[name].positions), normals: new Float32Array(buckets[name].normals) }
  ]));
}
