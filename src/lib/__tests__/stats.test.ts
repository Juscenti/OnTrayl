import { describe, expect, it } from '@jest/globals';

import { daysLeftInWeek, goalProgress, recentPace, thisWeek, weekStartOf, weeklyStreak, type RunLike } from '../stats';

// Wednesday 2026-11-18 12:00 local time.
const NOW = new Date(2026, 10, 18, 12, 0).getTime();
const at = (y: number, m: number, d: number, h = 7) => new Date(y, m, d, h).getTime();
const run = (t: number, km: number, min: number): RunLike => ({
  started_at: t,
  distance_m: km * 1000,
  moving_time_s: min * 60,
});

describe('weekStartOf', () => {
  it('starts weeks on Monday', () => {
    expect(weekStartOf(NOW, 'mon')).toBe(new Date(2026, 10, 16).getTime());
  });
  it('starts weeks on Sunday', () => {
    expect(weekStartOf(NOW, 'sun')).toBe(new Date(2026, 10, 15).getTime());
  });
  it('keeps Sunday in the previous Monday-week', () => {
    expect(weekStartOf(at(2026, 10, 15), 'mon')).toBe(new Date(2026, 10, 9).getTime());
  });
});

describe('thisWeek', () => {
  const runs = [
    run(at(2026, 10, 16), 5, 30), // Mon
    run(at(2026, 10, 18), 10, 50), // Wed
    run(at(2026, 10, 15), 8, 40), // Sun: last week for mon, this week for sun
  ];
  it('sums distance, time, pace and average run time', () => {
    const w = thisWeek(runs, 'mon', NOW);
    expect(w.runs).toBe(2);
    expect(w.distanceM).toBe(15000);
    expect(w.movingS).toBe(80 * 60);
    expect(w.avgPaceSPerM).toBeCloseTo((80 * 60) / 15000);
    expect(w.avgRunS).toBe(40 * 60);
  });
  it('respects week_start', () => {
    expect(thisWeek(runs, 'sun', NOW).runs).toBe(3);
  });
  it('returns nulls with no runs (shown as —)', () => {
    const w = thisWeek([], 'mon', NOW);
    expect(w.avgPaceSPerM).toBeNull();
    expect(w.avgRunS).toBeNull();
  });
});

describe('goalProgress', () => {
  it('measures time goals in moving seconds', () => {
    const p = goalProgress(thisWeek([run(NOW - 1000, 5, 90)], 'mon', NOW), { goal_type: 'time', goal_value: 4 * 3600 });
    expect(p.done).toBe(5400);
    expect(p.pct).toBeCloseTo(0.375);
    expect(p.met).toBe(false);
  });
  it('measures distance goals in metres and caps at 100%', () => {
    const p = goalProgress(thisWeek([run(NOW - 1000, 30, 150)], 'mon', NOW), {
      goal_type: 'distance',
      goal_value: 25000,
    });
    expect(p.met).toBe(true);
    expect(p.pct).toBe(1);
  });
});

describe('weeklyStreak', () => {
  const goal = { goal_type: 'distance' as const, goal_value: 10000 };
  it('counts consecutive met weeks; an unmet current week does not break it', () => {
    const runs = [
      run(at(2026, 10, 10), 12, 60), // last week: met
      run(at(2026, 10, 3), 11, 60), // 2 weeks ago: met
      run(at(2026, 9, 27), 3, 20), // 3 weeks ago: not met
      run(at(2026, 10, 17), 2, 12), // this week: not met yet
    ];
    const s = weeklyStreak(runs, goal, 'mon', NOW);
    expect(s.current).toBe(2);
    expect(s.currentWeekMet).toBe(false);
    expect(s.best).toBe(2);
  });
  it('adds the current week once met', () => {
    const runs = [run(at(2026, 10, 10), 12, 60), run(at(2026, 10, 17), 10, 55)];
    expect(weeklyStreak(runs, goal, 'mon', NOW).current).toBe(2);
  });
  it('tracks the best streak separately from the current one', () => {
    const runs = [
      run(at(2026, 9, 6), 10, 60),
      run(at(2026, 9, 13), 10, 60),
      run(at(2026, 9, 20), 10, 60), // 3 in a row in October
      run(at(2026, 10, 10), 10, 60), // then a gap, then 1
    ];
    const s = weeklyStreak(runs, goal, 'mon', NOW);
    expect(s.current).toBe(1);
    expect(s.best).toBe(3);
  });
  it('is zero with no runs', () => {
    expect(weeklyStreak([], goal, 'mon', NOW)).toEqual({ current: 0, best: 0, currentWeekMet: false });
  });
});

describe('daysLeftInWeek', () => {
  it('counts today', () => {
    expect(daysLeftInWeek('mon', NOW)).toBe(5); // Wed..Sun
    expect(daysLeftInWeek('mon', at(2026, 10, 22))).toBe(1); // Sunday is the last day
  });
});

describe('recentPace', () => {
  it('averages the last n runs', () => {
    const runs = [run(NOW, 5, 25), run(NOW - 1, 5, 35)];
    expect(recentPace(runs)).toBeCloseTo(3600 / 10000);
    expect(recentPace([])).toBeNull();
  });
});
