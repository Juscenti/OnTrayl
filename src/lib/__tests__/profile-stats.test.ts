import { describe, expect, it } from '@jest/globals';

import type { TrackPoint } from '../geo';
import { bestEffort, totals } from '../profile-stats';

// A straight line north, 10 m per point; pace changes halfway.
function track(): TrackPoint[] {
  const pts: TrackPoint[] = [];
  let t = 0;
  for (let i = 0; i <= 300; i++) {
    pts.push({ lat: 51.5 + (i * 10) / 111_320, lng: 0, t, elapsedMs: t, accuracy: 5, speed: null, alt: null });
    t += i < 150 ? 4000 : 3000; // 10 m in 4 s, then in 3 s
  }
  return pts;
}

describe('bestEffort', () => {
  it('finds the fastest stretch, not the first', () => {
    // Fastest 1 km is in the 3 s / 10 m part: 100 × 3 s = 300 s.
    expect(Math.round(bestEffort(track(), 1000)! / 1000)).toBe(300);
  });
  it('is null when the run is shorter than the distance', () => {
    expect(bestEffort(track(), 5000)).toBeNull();
  });
});

describe('totals', () => {
  it('adds up runs, races and ghosts beaten', () => {
    const t = totals([
      { distance_m: 5000, moving_time_s: 1500, result: '+6s', ghost_run_id: 1, type: 'solo_race', started_at: 2 },
      { distance_m: 3000, moving_time_s: 1000, result: '−4s', ghost_run_id: 1, type: 'solo_race', started_at: 1 },
      { distance_m: 2000, moving_time_s: 700, result: null, ghost_run_id: null, type: 'together_friend', started_at: 3 },
    ]);
    expect(t).toMatchObject({ runs: 3, distanceM: 10000, races: 2, ghostsBeaten: 1, together: 1, longestM: 5000, firstRun: 1 });
    expect(t.avgPaceSPerM).toBeCloseTo(0.32);
  });
});
