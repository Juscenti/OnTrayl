import { cumulative, haversine, type LatLng, type TrackPoint } from './geo';

/** A saved run prepared for racing: positions indexed by active time and distance. */
export type Ghost = {
  runId: number;
  points: TrackPoint[];
  cum: number[]; // metres at each point
  totalMs: number;
  totalM: number;
};

/**
 * Build a ghost from a past run. If that run was itself a race that started at the line,
 * drop everything before its start line so both clocks start together.
 */
export function makeRaceGhost(runId: number, points: TrackPoint[], raceOffsetMs: number | null): Ghost | null {
  if (!raceOffsetMs) return makeGhost(runId, points);
  const trimmed = points
    .filter((p) => p.elapsedMs >= raceOffsetMs)
    .map((p) => ({ ...p, elapsedMs: p.elapsedMs - raceOffsetMs }));
  return makeGhost(runId, trimmed);
}

export function makeGhost(runId: number, points: TrackPoint[]): Ghost | null {
  if (points.length < 2) return null;
  const cum = cumulative(points);
  return {
    runId,
    points,
    cum,
    totalMs: points[points.length - 1].elapsedMs,
    totalM: cum[cum.length - 1],
  };
}

/** Index i such that arr[i] <= x < arr[i+1] (clamped). */
function bracket(arr: number[], x: number) {
  let lo = 0;
  let hi = arr.length - 1;
  if (x <= arr[0]) return 0;
  if (x >= arr[hi]) return hi - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (arr[mid] <= x) lo = mid;
    else hi = mid;
  }
  return lo;
}

/** Where the ghost was after `elapsedMs` of running. */
export function ghostAt(g: Ghost, elapsedMs: number): { pos: LatLng; distance: number; finished: boolean } {
  const times = g.points.map((p) => p.elapsedMs);
  if (elapsedMs >= g.totalMs) {
    const last = g.points[g.points.length - 1];
    return { pos: last, distance: g.totalM, finished: true };
  }
  const i = bracket(times, elapsedMs);
  const a = g.points[i];
  const b = g.points[i + 1];
  const f = (elapsedMs - a.elapsedMs) / (b.elapsedMs - a.elapsedMs || 1);
  return {
    pos: { lat: a.lat + (b.lat - a.lat) * f, lng: a.lng + (b.lng - a.lng) * f },
    distance: g.cum[i] + (g.cum[i + 1] - g.cum[i]) * f,
    finished: false,
  };
}

/** Active ms the ghost needed to cover `metres` (null if it never got that far). */
export function ghostTimeAt(g: Ghost, metres: number): number | null {
  if (metres > g.totalM) return null;
  const i = bracket(g.cum, metres);
  const f = (metres - g.cum[i]) / (g.cum[i + 1] - g.cum[i] || 1);
  return g.points[i].elapsedMs + (g.points[i + 1].elapsedMs - g.points[i].elapsedMs) * f;
}

/**
 * Gap to the ghost. Positive = you're ahead.
 * metres: how far ahead/behind on distance; seconds: time difference at your current distance.
 */
export function gap(g: Ghost, myElapsedMs: number, myMetres: number) {
  const ghost = ghostAt(g, myElapsedMs);
  const metres = myMetres - ghost.distance;
  const ghostMs = ghostTimeAt(g, myMetres);
  const seconds = ghostMs == null ? null : (ghostMs - myElapsedMs) / 1000;
  return { metres, seconds, ghost };
}

export function describeGap(metres: number, seconds: number | null) {
  const ahead = metres >= 0;
  const m = Math.abs(Math.round(metres));
  const s = seconds == null ? null : Math.abs(Math.round(seconds));
  return `${m} m${s != null ? ` / ${s} s` : ''} ${ahead ? 'ahead' : 'behind'}`;
}

/** Position and heading (degrees from north) after `metres` along the ghost's track. */
export function positionAtDistance(g: Ghost, metres: number): { pos: LatLng; bearing: number } | null {
  if (metres < 0 || metres > g.totalM) return null;
  const i = bracket(g.cum, metres);
  const a = g.points[i];
  const b = g.points[i + 1];
  const f = (metres - g.cum[i]) / (g.cum[i + 1] - g.cum[i] || 1);
  const pos = { lat: a.lat + (b.lat - a.lat) * f, lng: a.lng + (b.lng - a.lng) * f };
  const y = Math.sin(((b.lng - a.lng) * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180);
  const x =
    Math.cos((a.lat * Math.PI) / 180) * Math.sin((b.lat * Math.PI) / 180) -
    Math.sin((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.cos(((b.lng - a.lng) * Math.PI) / 180);
  return { pos, bearing: ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360 };
}

export type GhostPrint = { pos: LatLng; bearing: number; left: boolean; fade: number };

/**
 * The ghost leaves pale footprints behind it: one every `every` metres over the last `trail`
 * metres, alternating feet, fading with age (fade 1 = newest).
 * Prints are snapped to fixed distances so they don't slide as the ghost moves.
 */
export function ghostPrints(g: Ghost, ghostMetres: number, trail = 70, every = 7): GhostPrint[] {
  const out: GhostPrint[] = [];
  const newest = Math.floor(ghostMetres / every) * every;
  for (let d = newest, n = 0; d >= Math.max(0, ghostMetres - trail); d -= every, n++) {
    const at = positionAtDistance(g, d);
    if (!at) continue;
    const step = Math.round(d / every);
    out.push({ ...at, left: step % 2 === 0, fade: 1 - (ghostMetres - d) / trail });
  }
  return out;
}

export type RaceDir = 'same' | 'reverse';

/**
 * Orient a ghost's track for a race: optionally reversed (the ghost runs its own route backwards,
 * mirroring its pace profile), then trimmed to start `fromM` metres along that direction, with
 * time rebased so the ghost's clock reads 0 there. Pure.
 */
export function orientTrack(points: TrackPoint[], dir: RaceDir, fromM = 0): TrackPoint[] {
  if (points.length < 2) return points;
  let pts = points;
  if (dir === 'reverse') {
    const total = points[points.length - 1].elapsedMs;
    pts = [...points].reverse().map((p) => ({ ...p, elapsedMs: total - p.elapsedMs }));
  }
  if (fromM <= 0) return pts;
  const cum = cumulative(pts);
  if (fromM >= cum[cum.length - 1]) return [];
  const i = bracket(cum, fromM);
  const f = (fromM - cum[i]) / (cum[i + 1] - cum[i] || 1);
  const a = pts[i];
  const b = pts[i + 1];
  const t0 = a.elapsedMs + (b.elapsedMs - a.elapsedMs) * f;
  const first: TrackPoint = {
    ...a,
    lat: a.lat + (b.lat - a.lat) * f,
    lng: a.lng + (b.lng - a.lng) * f,
    elapsedMs: 0,
  };
  return [first, ...pts.slice(i + 1).map((p) => ({ ...p, elapsedMs: p.elapsedMs - t0 }))];
}

/** Where a race can start on a ghost's track, and how far you are from each option. */
export type StartOption = {
  key: 'start' | 'end' | 'here';
  dir: RaceDir;
  fromM: number;
  at: LatLng;
  /** Metres from you to this start line, or null without a location. */
  away: number | null;
};

/** Distance from `me` to a point on the track, by nearest vertex (fine at GPS density). */
function nearestOnTrack(points: LatLng[], cum: number[], me: LatLng) {
  let best = { d: Infinity, along: 0, at: points[0] };
  for (let i = 0; i < points.length; i++) {
    const d = haversine(me, points[i]);
    if (d < best.d) best = { d, along: cum[i], at: points[i] };
  }
  return best;
}

/**
 * Start options for racing a ghost: its start (same direction), its finish (reversed), and —
 * if you're on the route away from both ends — right here, in the direction `hereDir`.
 * Sorted nearest first, so options[0] is the sensible default.
 */
export function startOptions(points: TrackPoint[], me: LatLng | null, hereDir: RaceDir = 'same', onRouteM = 60): StartOption[] {
  if (points.length < 2) return [];
  const cum = cumulative(points);
  const total = cum[cum.length - 1];
  const first = points[0];
  const last = points[points.length - 1];
  const opts: StartOption[] = [
    { key: 'start', dir: 'same', fromM: 0, at: first, away: me ? haversine(me, first) : null },
    { key: 'end', dir: 'reverse', fromM: 0, at: last, away: me ? haversine(me, last) : null },
  ];
  if (me) {
    const near = nearestOnTrack(points, cum, me);
    const farFromEnds = near.along > 150 && total - near.along > 150;
    if (near.d <= onRouteM && farFromEnds) {
      opts.push({
        key: 'here',
        dir: hereDir,
        fromM: hereDir === 'same' ? near.along : total - near.along,
        at: near.at,
        away: near.d,
      });
    }
  }
  return me ? opts.sort((a, b) => (a.away ?? 0) - (b.away ?? 0)) : opts;
}

/** The ghost for a race: its own pre-line part trimmed, then oriented for this race. */
export function raceGhostFor(
  ghostRunId: number,
  ghostPoints: TrackPoint[],
  ghostRaceOffsetMs: number | null,
  dir: RaceDir = 'same',
  fromM = 0,
): Ghost | null {
  const base = makeRaceGhost(ghostRunId, ghostPoints, ghostRaceOffsetMs)?.points ?? [];
  return makeGhost(ghostRunId, orientTrack(base, dir, fromM));
}
