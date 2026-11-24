import { cumulative, haversine, type LatLng } from './geo';
import type { RaceDir } from './ghost';

/**
 * Automatic ghost-race start (pure, tested). The runner never picks a start line or direction:
 * once they've moved ~15 m along the ghost's route, from either end or anywhere in the middle,
 * the race starts at the point where they joined, in the direction they're going.
 */
export const JOIN = {
  onRouteM: 25, // within this of the route counts as "on it"
  minMoveM: 15, // along-route movement needed to tell the direction
  snapEndM: 30, // joining this close to an end counts as the full route
  nearM: 200, // "you're near the route" heads-up
};

export type Track = { points: LatLng[]; cum: number[]; total: number };

export function makeTrack(points: LatLng[]): Track {
  const cum = cumulative(points);
  return { points, cum, total: cum[cum.length - 1] ?? 0 };
}

/** Nearest point on the track: distance off it, and how far along it that point is. */
export function nearestAlong(t: Track, p: LatLng) {
  let best = { off: Infinity, along: 0, at: t.points[0] };
  for (let i = 0; i < t.points.length; i++) {
    const a = t.points[i];
    const b = t.points[i + 1];
    if (!b) {
      const d = haversine(p, a);
      if (d < best.off) best = { off: d, along: t.cum[i], at: a };
      break;
    }
    // Project onto the segment a→b in a local flat frame.
    const kx = 111_320 * Math.cos((a.lat * Math.PI) / 180);
    const ky = 111_320;
    const bx = (b.lng - a.lng) * kx;
    const by = (b.lat - a.lat) * ky;
    const px = (p.lng - a.lng) * kx;
    const py = (p.lat - a.lat) * ky;
    const len2 = bx * bx + by * by;
    const f = len2 ? Math.max(0, Math.min(1, (px * bx + py * by) / len2)) : 0;
    const at = { lat: a.lat + (b.lat - a.lat) * f, lng: a.lng + (b.lng - a.lng) * f };
    const d = haversine(p, at);
    if (d < best.off) best = { off: d, along: t.cum[i] + (t.cum[i + 1] - t.cum[i]) * f, at };
  }
  return best;
}

export type JoinSample = {
  along: number;
  off: number;
  /** The runner's moving time and distance at this fix (for the race clock). */
  elapsedMs: number;
  distM: number;
  at: LatLng;
};

export type Join = { dir: RaceDir; fromM: number; start: JoinSample };

/**
 * Decide the race start from recent samples. Looks at the latest unbroken run of on-route
 * samples; if they've moved at least minMoveM along the route, that's the direction, and the
 * first sample of the run is where the race starts.
 */
export function decideJoin(samples: JoinSample[], total: number): Join | null {
  // Trailing streak of on-route samples (a loop's start/finish wrap breaks the streak).
  const streak: JoinSample[] = [];
  for (let i = samples.length - 1; i >= 0; i--) {
    const s = samples[i];
    if (s.off > JOIN.onRouteM) break;
    if (streak.length && Math.abs(streak[0].along - s.along) > 100) break;
    streak.unshift(s);
  }
  if (streak.length < 2) return null;
  const first = streak[0];
  const last = streak[streak.length - 1];
  const moved = last.along - first.along;
  if (Math.abs(moved) < JOIN.minMoveM) return null;
  const dir: RaceDir = moved > 0 ? 'same' : 'reverse';
  let fromM = dir === 'same' ? first.along : total - first.along;
  if (fromM < JOIN.snapEndM) fromM = 0;
  return { dir, fromM, start: first };
}
