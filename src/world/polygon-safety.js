const EPSILON_SQ = 0.0001;
const PRE_SIMPLIFY_LIMIT = 2048;
export const MAX_POLYGON_VERTICES = 128;

function distanceToSegmentSquared(point, a, b) {
  const dx = b.x - a.x, dz = b.z - a.z;
  const lengthSquared = dx * dx + dz * dz;
  if (lengthSquared <= EPSILON_SQ) {
    const px = point.x - a.x, pz = point.z - a.z;
    return px * px + pz * pz;
  }
  const t = Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.z - a.z) * dz) / lengthSquared));
  const px = point.x - (a.x + t * dx), pz = point.z - (a.z + t * dz);
  return px * px + pz * pz;
}

function simplifyOpenPath(points, tolerance) {
  if (points.length <= 2) return points;
  const keep = new Uint8Array(points.length);
  keep[0] = 1;
  keep[points.length - 1] = 1;
  const stack = [[0, points.length - 1]];
  const toleranceSquared = tolerance * tolerance;
  while (stack.length) {
    const [start, end] = stack.pop();
    let farthest = -1, maxDistance = toleranceSquared;
    for (let i = start + 1; i < end; i++) {
      const distance = distanceToSegmentSquared(points[i], points[start], points[end]);
      if (distance > maxDistance) {
        maxDistance = distance;
        farthest = i;
      }
    }
    if (farthest >= 0) {
      keep[farthest] = 1;
      stack.push([start, farthest], [farthest, end]);
    }
  }
  return points.filter((_, index) => keep[index]);
}

function simplifyClosedRing(points, tolerance) {
  if (points.length <= 3) return points;
  const origin = points[0];
  let split = 1, greatest = -1;
  for (let i = 1; i < points.length; i++) {
    const dx = points[i].x - origin.x, dz = points[i].z - origin.z;
    const distance = dx * dx + dz * dz;
    if (distance > greatest) { greatest = distance; split = i; }
  }
  const first = simplifyOpenPath(points.slice(0, split + 1), tolerance);
  const second = simplifyOpenPath([points[split], ...points.slice(split + 1), origin], tolerance);
  return [...first.slice(0, -1), ...second.slice(0, -1)];
}

function polygonArea(points) {
  let area = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length];
    area += a.x * b.z - b.x * a.z;
  }
  return Math.abs(area) * 0.5;
}

/**
 * Remove malformed/duplicate polygon vertices and cap triangulation complexity.
 * Input points are metric {x,z} coordinates from an OSM feature.
 */
export function sanitizePolygonRing(source, maxVertices = MAX_POLYGON_VERTICES) {
  if (!Array.isArray(source)) return [];
  const limit = Math.max(3, Math.min(512, Math.floor(maxVertices) || MAX_POLYGON_VERTICES));
  let points = [];
  for (const point of source) {
    if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.z)) continue;
    const previous = points[points.length - 1];
    if (!previous || (point.x - previous.x) ** 2 + (point.z - previous.z) ** 2 > EPSILON_SQ) {
      points.push({ x: point.x, z: point.z });
    }
  }
  if (points.length > 3) {
    const first = points[0], last = points[points.length - 1];
    if ((first.x - last.x) ** 2 + (first.z - last.z) ** 2 <= EPSILON_SQ) points.pop();
  }
  if (points.length < 3) return [];

  // Do not let a single coastline-like or corrupted footprint monopolise the main thread.
  if (points.length > PRE_SIMPLIFY_LIMIT) {
    const stride = Math.ceil(points.length / PRE_SIMPLIFY_LIMIT);
    points = points.filter((_, index) => index % stride === 0);
  }

  if (points.length > limit) {
    let tolerance = 0.2;
    let simplified = points;
    for (let attempt = 0; attempt < 12; attempt++) {
      simplified = simplifyClosedRing(points, tolerance);
      if (simplified.length <= limit) break;
      tolerance *= 1.7;
    }
    if (simplified.length > limit) {
      const stride = Math.ceil(simplified.length / limit);
      simplified = simplified.filter((_, index) => index % stride === 0);
    }
    points = simplified;
  }

  return points.length >= 3 && polygonArea(points) >= 0.2 ? points : [];
}
