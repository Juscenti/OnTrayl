import { describe, expect, it } from '@jest/globals';

import { sameRoute, shapeOf } from '../route-match';

// A ~1 km straight line north, and variations of it.
const line = (dLat = 0, dLng = 0, len = 1) =>
  Array.from({ length: 50 }, (_, i) => ({ lat: 51.5 + dLat + (i / 49) * 0.009 * len, lng: -0.12 + dLng }));

describe('sameRoute', () => {
  it('matches the same path with a little GPS noise', () => {
    expect(sameRoute(shapeOf(line())!, shapeOf(line(0.0001, 0.0001))!)).toBe(true);
  });
  it('rejects a start more than 50 m away', () => {
    expect(sameRoute(shapeOf(line())!, shapeOf(line(0.001))!)).toBe(false);
  });
  it('rejects a route more than 10% longer', () => {
    expect(sameRoute(shapeOf(line())!, shapeOf(line(0, 0, 1.3))!)).toBe(false);
  });
  it('rejects a different path with the same endpoints', () => {
    const detour = line().map((p, i) => (i > 10 && i < 40 ? { ...p, lng: p.lng + 0.002 } : p));
    expect(sameRoute(shapeOf(line())!, shapeOf(detour)!)).toBe(false);
  });
});
