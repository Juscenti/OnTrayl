/** Profile numbers (pure, testable). */
import { cumulative, type TrackPoint } from './geo';

export type RunSummaryLike = {
  distance_m: number;
  moving_time_s: number;
  result: string | null;
  ghost_run_id: number | null;
  type: string;
  started_at: number;
};

export function totals(runs: RunSummaryLike[]) {
  const distanceM = runs.reduce((a, r) => a + r.distance_m, 0);
  const movingS = runs.reduce((a, r) => a + r.moving_time_s, 0);
  return {
    runs: runs.length,
    distanceM,
    movingS,
    avgPaceSPerM: distanceM > 0 ? movingS / distanceM : null,
    longestM: runs.reduce((a, r) => Math.max(a, r.distance_m), 0),
    races: runs.filter((r) => r.ghost_run_id).length,
    ghostsBeaten: runs.filter((r) => r.result?.startsWith('+')).length,
    together: runs.filter((r) => r.type.startsWith('together')).length,
    firstRun: runs.length ? Math.min(...runs.map((r) => r.started_at)) : null,
  };
}

export const PB_DISTANCES = [
  { label: '1K', m: 1000 },
  { label: '5K', m: 5000 },
  { label: '10K', m: 10000 },
  { label: 'Half', m: 21097.5 },
] as const;

/**
 * Fastest time (ms) to cover `metres` anywhere inside one run, interpolating the finish.
 * Null if the run is shorter. Two-pointer, O(n). Pauses don't count (moving time, segment-aware).
 */
export function bestEffort(points: TrackPoint[], metres: number): number | null {
  if (points.length < 2) return null;
  const cum = cumulative(points);
  if (cum[cum.length - 1] < metres) return null;
  let best = Infinity;
  let j = 0;
  for (let i = 0; i < points.length; i++) {
    const target = cum[i] + metres;
    while (j < points.length && cum[j] < target) j++;
    if (j >= points.length) break;
    const f = (target - cum[j - 1]) / (cum[j] - cum[j - 1] || 1);
    const tEnd = points[j - 1].elapsedMs + f * (points[j].elapsedMs - points[j - 1].elapsedMs);
    best = Math.min(best, tEnd - points[i].elapsedMs);
  }
  return isFinite(best) ? best : null;
}
