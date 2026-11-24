import Storage from 'expo-sqlite/kv-store';

import type { Run } from './db';

const GOAL_KEY = 'weekly_goal_km';
export const GOAL_OPTIONS = [10, 15, 25, 40, 60];

export function getWeeklyGoalKm(): number {
  const v = Number(Storage.getItemSync(GOAL_KEY));
  return v > 0 ? v : 25;
}

export function setWeeklyGoalKm(km: number) {
  Storage.setItemSync(GOAL_KEY, String(km));
}

/** Monday 00:00 of the current week, local time. */
function weekStart(now = new Date()) {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const offset = (d.getDay() + 6) % 7; // Monday = 0
  d.setDate(d.getDate() - offset);
  return d.getTime();
}

export function thisWeek(runs: Pick<Run, 'started_at' | 'distance_m' | 'moving_ms' | 'status'>[]) {
  const from = weekStart();
  const week = runs.filter((r) => r.status === 'done' && r.started_at >= from);
  return {
    km: week.reduce((a, r) => a + r.distance_m, 0) / 1000,
    runs: week.length,
    ms: week.reduce((a, r) => a + r.moving_ms, 0),
  };
}

const dayKey = (t: number) => {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
};
const DAY = 86_400_000;

/**
 * Days in a row with at least one run. The streak survives until the end of today,
 * so a run yesterday still counts as a live streak this morning.
 */
export function streak(runs: Pick<Run, 'started_at' | 'status'>[]) {
  const days = [...new Set(runs.filter((r) => r.status === 'done').map((r) => dayKey(r.started_at)))].sort(
    (a, b) => b - a,
  );
  // Best streak over all history.
  let best = 0;
  let run = 0;
  for (let i = 0; i < days.length; i++) {
    run = i > 0 && Math.round((days[i - 1] - days[i]) / DAY) === 1 ? run + 1 : 1;
    best = Math.max(best, run);
  }
  // Current streak: must include today or yesterday.
  const today = dayKey(Date.now());
  let current = 0;
  if (days.length && today - days[0] <= DAY) {
    current = 1;
    for (let i = 1; i < days.length && Math.round((days[i - 1] - days[i]) / DAY) === 1; i++) current++;
  }
  return { current, best, ranToday: days[0] === today };
}

/** Five-bar tally marks for the streak, like V1: "卌 卌 |". */
export function tally(n: number) {
  const fives = Math.floor(Math.min(n, 30) / 5);
  return [...Array(fives).fill('卌'), '|'.repeat(Math.min(n, 30) % 5)].filter(Boolean).join(' ');
}

export function relativeTime(t: number) {
  const s = Math.max(0, (Date.now() - t) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < DAY / 1000) return `${Math.round(s / 3600)}h ago`;
  const d = Math.round(s / 86400);
  return d === 1 ? 'yesterday' : `${d}d ago`;
}
