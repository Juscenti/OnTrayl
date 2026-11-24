export type LatLng = { lat: number; lng: number };

export type TrackPoint = LatLng & {
  t: number; // epoch ms
  elapsedMs: number; // active (unpaused) time since run start
  /** Segment number; increments after each pause so the gap isn't counted or drawn. */
  seg?: number;
  accuracy: number | null;
  speed: number | null;
  alt: number | null;
};

const R = 6371000;
const toRad = (d: number) => (d * Math.PI) / 180;

/** Great-circle distance in metres. */
export function haversine(a: LatLng, b: LatLng): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const s =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}

/** Rules for accepting a raw GPS fix into a run. */
export const FILTER = {
  maxAccuracyM: 30, // ignore fuzzy fixes
  minStepM: 2, // ignore jitter while standing still
  maxSpeedMps: 12, // faster than any human runner = GPS jump (or a car)
};

/** Returns true when `next` should be kept, given the last kept point. */
export function acceptFix(prev: TrackPoint | null, next: TrackPoint): boolean {
  if (next.accuracy != null && next.accuracy > FILTER.maxAccuracyM) return false;
  if (!prev) return true;
  const d = haversine(prev, next);
  if (d < FILTER.minStepM) return false;
  const dt = (next.t - prev.t) / 1000;
  if (dt > 0 && d / dt > FILTER.maxSpeedMps) return false;
  return true;
}

/** Cumulative distance (m) at each point. */
export function cumulative(points: (LatLng & { seg?: number })[]): number[] {
  const out = new Array<number>(points.length);
  let total = 0;
  for (let i = 0; i < points.length; i++) {
    // Distance only accumulates within a segment: the jump across a pause doesn't count.
    if (i > 0 && (points[i].seg ?? 0) === (points[i - 1].seg ?? 0)) total += haversine(points[i - 1], points[i]);
    out[i] = total;
  }
  return out;
}

/** Split a track into continuous segments (one per stretch between pauses), for drawing. */
export function segments<T extends LatLng & { seg?: number }>(points: T[]): T[][] {
  const out: T[][] = [];
  for (const p of points) {
    const last = out[out.length - 1];
    if (last && (last[last.length - 1].seg ?? 0) === (p.seg ?? 0)) last.push(p);
    else out.push([p]);
  }
  return out;
}

export function totalDistance(points: LatLng[]): number {
  const c = cumulative(points);
  return c.length ? c[c.length - 1] : 0;
}

/** Elapsed ms at which each whole kilometre was reached. */
export function splits(points: TrackPoint[], every = 1000): { km: number; ms: number }[] {
  const cum = cumulative(points);
  const out: { km: number; ms: number }[] = [];
  let next = every;
  let lastMs = 0;
  for (let i = 1; i < points.length; i++) {
    while (cum[i] >= next) {
      const f = (next - cum[i - 1]) / (cum[i] - cum[i - 1] || 1);
      const at = points[i - 1].elapsedMs + f * (points[i].elapsedMs - points[i - 1].elapsedMs);
      out.push({ km: next / every, ms: at - lastMs });
      lastMs = at;
      next += every;
    }
  }
  return out;
}

export function bounds(points: LatLng[]): { ne: [number, number]; sw: [number, number] } | null {
  if (!points.length) return null;
  let minLat = 90, maxLat = -90, minLng = 180, maxLng = -180;
  for (const p of points) {
    minLat = Math.min(minLat, p.lat);
    maxLat = Math.max(maxLat, p.lat);
    minLng = Math.min(minLng, p.lng);
    maxLng = Math.max(maxLng, p.lng);
  }
  return { ne: [maxLng, maxLat], sw: [minLng, minLat] };
}

export function lineFeature(points: LatLng[]): GeoJSON.Feature<GeoJSON.LineString> {
  return {
    type: 'Feature',
    properties: {},
    geometry: { type: 'LineString', coordinates: points.map((p) => [p.lng, p.lat]) },
  };
}

// ---------- formatting ----------

export function formatDistance(m: number): string {
  return m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(2)} km`;
}

export function formatDuration(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = h ? String(m).padStart(2, '0') : String(m);
  return `${h ? h + ':' : ''}${mm}:${String(sec).padStart(2, '0')}`;
}

/** Pace as m:ss per km. */
export function formatPace(ms: number, metres: number): string {
  if (metres < 10) return '–:––';
  const secPerKm = ms / 1000 / (metres / 1000);
  if (!isFinite(secPerKm) || secPerKm > 3600) return '–:––';
  const m = Math.floor(secPerKm / 60);
  const s = Math.round(secPerKm % 60);
  return `${m}:${String(s === 60 ? 59 : s).padStart(2, '0')}`;
}

export function formatDate(ms: number): string {
  return new Date(ms).toLocaleString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
}
