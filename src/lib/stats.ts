/**
 * Pure stat calculations for Home and Activities. No I/O, so they can be unit tested
 * (see src/lib/__tests__/stats.test.ts).
 */

export type WeekStart = 'mon' | 'sun';
export type GoalType = 'time' | 'distance';

export type RunLike = {
  started_at: number; // epoch ms
  distance_m: number;
  moving_time_s: number;
};

const DAY = 86_400_000;
const WEEK = 7 * DAY;

/** Local midnight at the start of the week containing `t`. */
export function weekStartOf(t: number, weekStart: WeekStart): number {
  const d = new Date(t);
  const midnight = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const offset = weekStart === 'mon' ? (midnight.getDay() + 6) % 7 : midnight.getDay();
  midnight.setDate(midnight.getDate() - offset);
  return midnight.getTime();
}

/** Start of the following week. Uses calendar dates so DST changes don't shift it. */
function nextWeek(start: number): number {
  const d = new Date(start);
  d.setDate(d.getDate() + 7);
  return d.getTime();
}
function prevWeek(start: number): number {
  const d = new Date(start);
  d.setDate(d.getDate() - 7);
  return d.getTime();
}

export type WeekStats = {
  runs: number;
  distanceM: number;
  movingS: number;
  /** Seconds per metre over the week, or null with no distance. */
  avgPaceSPerM: number | null;
  /** Mean moving seconds per run, or null with no runs. */
  avgRunS: number | null;
};

export function statsBetween(runs: RunLike[], from: number, to: number): WeekStats {
  const inRange = runs.filter((r) => r.started_at >= from && r.started_at < to);
  const distanceM = inRange.reduce((a, r) => a + r.distance_m, 0);
  const movingS = inRange.reduce((a, r) => a + r.moving_time_s, 0);
  return {
    runs: inRange.length,
    distanceM,
    movingS,
    avgPaceSPerM: distanceM > 0 ? movingS / distanceM : null,
    avgRunS: inRange.length ? movingS / inRange.length : null,
  };
}

export function thisWeek(runs: RunLike[], weekStart: WeekStart, now = Date.now()): WeekStats {
  const from = weekStartOf(now, weekStart);
  return statsBetween(runs, from, nextWeek(from));
}

export type Goal = { goal_type: GoalType; goal_value: number };

export function goalProgress(week: WeekStats, goal: Goal) {
  const done = goal.goal_type === 'time' ? week.movingS : week.distanceM;
  const target = Math.max(1, goal.goal_value);
  return { done, target, pct: Math.min(1, done / target), met: done >= target, left: Math.max(0, target - done) };
}

/**
 * Weekly streak: consecutive weeks where the goal was met.
 * The current week adds to the streak once met; an unfinished, unmet current week doesn't break it.
 * Note: weeks are judged against today's goal (past goals aren't stored).
 */
export function weeklyStreak(runs: RunLike[], goal: Goal, weekStart: WeekStart, now = Date.now()) {
  const thisStart = weekStartOf(now, weekStart);
  const met = (start: number) => goalProgress(statsBetween(runs, start, nextWeek(start)), goal).met;
  const currentMet = met(thisStart);

  let current = currentMet ? 1 : 0;
  for (let w = prevWeek(thisStart); ; w = prevWeek(w)) {
    if (!met(w)) break;
    current++;
  }

  // Best: longest run of met weeks across all history (current week only if already met).
  const earliest = runs.reduce((a, r) => Math.min(a, r.started_at), now);
  let best = 0;
  let run = 0;
  for (let w = weekStartOf(earliest, weekStart); w <= thisStart; w = nextWeek(w)) {
    if (w === thisStart && !currentMet) break;
    run = met(w) ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return { current, best: Math.max(best, current), currentWeekMet: currentMet };
}

/** Whole days left in the current week, counting today (1 = today is the last day). */
export function daysLeftInWeek(weekStart: WeekStart, now = Date.now()): number {
  const end = nextWeek(weekStartOf(now, weekStart));
  const d = new Date(now);
  const today = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  return Math.round((end - today) / DAY);
}

/** Mean pace (s/m) of up to the last `n` runs, for the stranger pace band. */
export function recentPace(runs: RunLike[], n = 10): number | null {
  const recent = [...runs].sort((a, b) => b.started_at - a.started_at).slice(0, n);
  const d = recent.reduce((a, r) => a + r.distance_m, 0);
  const s = recent.reduce((a, r) => a + r.moving_time_s, 0);
  return d > 0 ? s / d : null;
}

export { DAY, WEEK };
