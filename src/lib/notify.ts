import { addNotification } from '@/db/notifications';
import { listRuns } from '@/db/runs';
import { useSettings } from '@/store/settings';

import { daysLeftInWeek, goalProgress, thisWeek, weekStartOf, weeklyStreak } from './stats';
import { hm } from './units';

/**
 * In-app notification rules. Each uses a dedupe key so it fires once.
 * TODO(push): mirror these as push notifications (expo-notifications) once there's a backend.
 */

/** After a run finishes, or when Home opens: weekly goal hit / streak about to break. */
export async function checkWeeklyGoal(now = Date.now()) {
  const { goal_type, goal_value, week_start, notify_goal, notify_streak } = useSettings.getState();
  const runs = await listRuns();
  const week = thisWeek(runs, week_start, now);
  const p = goalProgress(week, { goal_type, goal_value });
  const weekKey = new Date(weekStartOf(now, week_start)).toISOString().slice(0, 10);

  if (p.met) {
    if (!notify_goal) return;
    await addNotification({
      type: 'goal_hit',
      title: 'Weekly goal hit',
      body: goal_type === 'time' ? `${hm(week.movingS)} run this week. Nice.` : `${week.runs} runs this week. Nice.`,
      link: '/',
      dedupeKey: `goal-${weekKey}`,
    });
    return;
  }
  const streak = weeklyStreak(runs, { goal_type, goal_value }, week_start, now);
  if (notify_streak && daysLeftInWeek(week_start, now) === 1 && streak.current > 0) {
    await addNotification({
      type: 'streak_risk',
      title: `Your ${streak.current}-week streak ends tonight`,
      body:
        goal_type === 'time'
          ? `${hm(p.left)} to go to keep it.`
          : `${(p.left / 1000).toFixed(1)} km to go to keep it.`,
      link: '/',
      dedupeKey: `streak-${weekKey}`,
    });
  }
}

export async function notifyRouteBest(o: { routeName: string; runId: number; beatenBy: number; previousOwner?: string }) {
  await addNotification({
    type: 'route_best_beaten',
    title: o.previousOwner ? `${o.previousOwner} beat your ${o.routeName} best` : `New best on ${o.routeName}`,
    body: `By ${Math.round(o.beatenBy)} s.`,
    link: `/run/${o.runId}`,
    dedupeKey: `best-${o.runId}`,
  });
}

export async function notifyFriend(o: { name: string; userId: string; source: 'room' | 'stranger_run' }) {
  if (!useSettings.getState().notify_partners) return;
  await addNotification({
    type: 'friend_connected',
    title: `You and ${o.name} are now running partners`,
    body: o.source === 'stranger_run' ? 'You both said yes to running again.' : 'From your room run.',
    link: '/together',
    dedupeKey: `friend-${o.userId}`,
  });
}

/** TODO(backend): called when the server reports someone dropped a pin near you. */
export async function notifyPinNearby(o: { pinId: string; metres: number; preview?: string }) {
  await addNotification({
    type: 'pin_nearby',
    title: 'Something was dropped near you',
    body: `${o.preview ? `“${o.preview}” · ` : ''}${Math.round(o.metres)} m away`,
    link: '/sounds',
    dedupeKey: `pin-${o.pinId}`,
  });
}
