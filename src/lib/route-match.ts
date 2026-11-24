import { cumulative, haversine, type LatLng } from './geo';

/** Rules for "is this the same route?" (pure, testable). */
export const MATCH = {
  endpointM: 50, // start and end within this distance
  lengthTolerance: 0.1, // ±10%
  meanPathM: 40, // mean distance between sampled points
  samples: 24,
  startLineM: 25, // crossing the start line for a ghost race
  announceM: 200, // "ghost ready" heads-up distance
};

/** Evenly resample a path into n points by distance. */
export function resample(path: LatLng[], n = MATCH.samples): LatLng[] {
  if (path.length < 2) return path.slice();
  const cum = cumulative(path);
  const total = cum[cum.length - 1];
  const out: LatLng[] = [];
  let j = 0;
  for (let i = 0; i < n; i++) {
    const target = (total * i) / (n - 1);
    while (j < cum.length - 2 && cum[j + 1] < target) j++;
    const f = (target - cum[j]) / (cum[j + 1] - cum[j] || 1);
    out.push({
      lat: path[j].lat + (path[j + 1].lat - path[j].lat) * f,
      lng: path[j].lng + (path[j + 1].lng - path[j].lng) * f,
    });
  }
  return out;
}

/** Mean distance between corresponding resampled points. */
export function pathDistance(a: LatLng[], b: LatLng[]) {
  const ra = resample(a);
  const rb = resample(b);
  let sum = 0;
  for (let i = 0; i < ra.length; i++) sum += haversine(ra[i], rb[i]);
  return sum / ra.length;
}

export type RouteShape = { start: LatLng; end: LatLng; lengthM: number; path: LatLng[] };

export function shapeOf(path: LatLng[]): RouteShape | null {
  if (path.length < 2) return null;
  const cum = cumulative(path);
  return { start: path[0], end: path[path.length - 1], lengthM: cum[cum.length - 1], path };
}

/** True when a run follows the same route: endpoints, length and path all close. */
export function sameRoute(a: RouteShape, b: RouteShape) {
  if (haversine(a.start, b.start) > MATCH.endpointM) return false;
  if (haversine(a.end, b.end) > MATCH.endpointM) return false;
  const longer = Math.max(a.lengthM, b.lengthM);
  if (Math.abs(a.lengthM - b.lengthM) > longer * MATCH.lengthTolerance) return false;
  return pathDistance(a.path, b.path) <= MATCH.meanPathM;
}

/** Keep about every Nth point so a stored polyline stays small. */
export function simplify(path: LatLng[], max = 300): LatLng[] {
  if (path.length <= max) return path;
  const step = path.length / max;
  const out: LatLng[] = [];
  for (let i = 0; i < max; i++) out.push(path[Math.floor(i * step)]);
  out[out.length - 1] = path[path.length - 1];
  return out;
}
