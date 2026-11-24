import { describe, expect, it } from '@jest/globals';

import { decideJoin, makeTrack, nearestAlong, type JoinSample } from '../race-join';

// 1 km straight route due north.
const route = makeTrack(Array.from({ length: 101 }, (_, i) => ({ lat: 51.5 + (i * 10) / 111_320, lng: 0 })));
const at = (m: number, offEastM = 3) => ({ lat: 51.5 + m / 111_320, lng: offEastM / (111_320 * Math.cos((51.5 * Math.PI) / 180)) });
const sample = (m: number, i: number, offEastM = 3): JoinSample => {
  const p = at(m, offEastM);
  const n = nearestAlong(route, p);
  return { along: n.along, off: n.off, elapsedMs: i * 1000, distM: i * 3, at: n.at };
};

describe('nearestAlong', () => {
  it('projects onto the route', () => {
    const n = nearestAlong(route, at(437, 12));
    expect(Math.abs(n.along - 437)).toBeLessThan(2);
    expect(Math.abs(n.off - 12)).toBeLessThan(1);
  });
});

describe('decideJoin', () => {
  it('waits until the runner has moved along the route', () => {
    expect(decideJoin([sample(0, 0), sample(5, 1)], route.total)).toBeNull();
  });
  it('starts the full route forwards from the start', () => {
    const j = decideJoin([0, 4, 8, 12, 16, 20].map((m, i) => sample(m, i)), route.total)!;
    expect(j.dir).toBe('same');
    expect(j.fromM).toBe(0);
  });
  it('starts the full route backwards from the finish', () => {
    const j = decideJoin([1000, 996, 990, 984, 978].map((m, i) => sample(m, i)), route.total)!;
    expect(j.dir).toBe('reverse');
    expect(j.fromM).toBe(0);
  });
  it('joins part-way in either direction', () => {
    const fwd = decideJoin([400, 405, 411, 418].map((m, i) => sample(m, i)), route.total)!;
    expect(fwd.dir).toBe('same');
    expect(Math.abs(fwd.fromM - 400)).toBeLessThan(3);
    const back = decideJoin([400, 394, 388, 381].map((m, i) => sample(m, i)), route.total)!;
    expect(back.dir).toBe('reverse');
    expect(Math.abs(back.fromM - 600)).toBeLessThan(3);
  });
  it('ignores samples off the route', () => {
    expect(decideJoin([0, 10, 20, 30].map((m, i) => sample(m, i, 80)), route.total)).toBeNull();
  });
});
