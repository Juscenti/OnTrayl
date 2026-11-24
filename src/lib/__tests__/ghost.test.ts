import { describe, expect, it } from '@jest/globals';

import type { TrackPoint } from '../geo';
import { gap, makeGhost, orientTrack } from '../ghost';

// 1 km due north, 10 m per point. First half slow (5 s / 10 m), second half fast (3 s / 10 m).
function track(): TrackPoint[] {
  const pts: TrackPoint[] = [];
  let t = 0;
  for (let i = 0; i <= 100; i++) {
    pts.push({ lat: 51.5 + (i * 10) / 111_320, lng: 0, t, elapsedMs: t, accuracy: 5, speed: null, alt: null });
    t += i < 50 ? 5000 : 3000;
  }
  return pts;
}

describe('orientTrack', () => {
  it('reverses the route and mirrors the pace profile', () => {
    const rev = orientTrack(track(), 'reverse');
    expect(rev[0].lat).toBeCloseTo(track()[100].lat);
    expect(rev[0].elapsedMs).toBe(0);
    // Reversed, the fast half comes first: 50 × 3 s to the midpoint.
    expect(rev[50].elapsedMs).toBe(150_000);
    expect(rev[100].elapsedMs).toBe(400_000);
  });
  it('starts mid-route with the clock rebased to zero', () => {
    const mid = orientTrack(track(), 'same', 500);
    expect(mid[0].elapsedMs).toBe(0);
    expect(Math.abs(mid[mid.length - 1].elapsedMs - 150_000)).toBeLessThan(500); // only the fast half remains
    const g = makeGhost(1, mid)!;
    expect(Math.abs(g.totalM - 500)).toBeLessThan(2);
  });
  it('works with the gap maths: same pace as the ghost means no gap', () => {
    const g = makeGhost(1, orientTrack(track(), 'reverse'))!;
    const r = gap(g, 150_000, 500);
    expect(Math.abs(r.metres)).toBeLessThan(1);
  });
});
