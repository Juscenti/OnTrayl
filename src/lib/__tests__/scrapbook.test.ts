import { describe, expect, it } from '@jest/globals';

import { ghostPrints, makeGhost } from '../ghost';
import { homeNotes, summaryNotes } from '../margin-notes';
import { describeWeather, formatTemp } from '../weather';

const base = { newBest: false, vsGhost: null, splitCount: 0, longestRun: false, weatherC: null, weatherCode: null, units: 'km' as const };

describe('summaryNotes', () => {
  it('says nothing for an ordinary run', () => {
    expect(summaryNotes(base)).toEqual({});
  });
  it('celebrates a new best and the fastest split', () => {
    expect(summaryNotes({ ...base, newBest: true, splitCount: 5 })).toEqual({ result: 'new best!', bestSplit: 'fastest km' });
  });
  it('notices a near miss against the ghost', () => {
    expect(summaryNotes({ ...base, vsGhost: -3 }).result).toBe('so close…');
  });
  it('comments on cold or rainy runs, in the right units', () => {
    expect(summaryNotes({ ...base, weatherC: 2, weatherCode: 0 }).weather).toBe('brr, 2°C');
    expect(summaryNotes({ ...base, weatherC: 2, weatherCode: 0, units: 'mi' }).weather).toBe('brr, 36°F');
    expect(summaryNotes({ ...base, weatherC: 12, weatherCode: 61 }).weather).toBe('ran in the rain');
  });
  it('never scribbles more than twice', () => {
    const n = summaryNotes({ ...base, newBest: true, splitCount: 4, weatherC: 1, weatherCode: 0 });
    expect(Object.keys(n)).toHaveLength(2);
  });
});

describe('homeNotes', () => {
  it('cheers near the goal and on a record streak', () => {
    expect(homeNotes({ goalPct: 0.9, goalMet: false, streak: 3, best: 3 })).toEqual({ goal: 'almost!', streak: 'record!' });
    expect(homeNotes({ goalPct: 0.4, goalMet: false, streak: 1, best: 4 })).toEqual({});
  });
});

describe('weather', () => {
  it('describes WMO codes', () => {
    expect(describeWeather(0)).toBe('clear');
    expect(describeWeather(53)).toBe('drizzle');
    expect(describeWeather(95)).toBe('storms');
    expect(formatTemp(14.4, 'km')).toBe('14°C');
  });
});

describe('ghostPrints', () => {
  const pts = Array.from({ length: 101 }, (_, i) => ({
    lat: 51.5 + i * 0.00001,
    lng: -0.12,
    t: i * 1000,
    elapsedMs: i * 1000,
    accuracy: 5,
    speed: 3,
    alt: null,
  }));
  const g = makeGhost(1, pts)!;
  it('leaves a fading trail behind the ghost, alternating feet, heading north', () => {
    const prints = ghostPrints(g, 60, 35, 7);
    expect(prints.length).toBe(5);
    expect(prints[0].fade).toBeGreaterThan(prints[prints.length - 1].fade);
    expect(prints[0].left).not.toBe(prints[1].left);
    expect(Math.round(prints[0].bearing)).toBe(0);
  });
});
