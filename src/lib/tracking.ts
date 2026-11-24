import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';

import { addPoints, createRun, finishRun, getActiveRun, getLastPoint, setPaused } from './db';
import { acceptFix, haversine, type TrackPoint } from './geo';

export const LOCATION_TASK = 'mytrail-run-tracking';

type Listener = (accepted: TrackPoint[], raw: TrackPoint | null) => void;
const listeners = new Set<Listener>();

/** Subscribe to points as the background task records them. */
export function onTrackPoints(fn: Listener) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

// Location batches can arrive while the previous one is still being written; run them in order.
let queue: Promise<void> = Promise.resolve();

async function handleLocations(locations: Location.LocationObject[]) {
  const run = await getActiveRun();
  if (!run) return;
  const sorted = [...locations].sort((a, b) => a.timestamp - b.timestamp);
  const latest = sorted[sorted.length - 1];
  const toPoint = (l: Location.LocationObject): TrackPoint => ({
    t: l.timestamp,
    elapsedMs: Math.max(0, l.timestamp - run.started_at - run.paused_ms),
    lat: l.coords.latitude,
    lng: l.coords.longitude,
    alt: l.coords.altitude,
    accuracy: l.coords.accuracy,
    speed: l.coords.speed,
  });

  if (run.paused_at) {
    listeners.forEach((fn) => fn([], latest ? toPoint(latest) : null));
    return;
  }

  let prev = await getLastPoint(run.id);
  const accepted: TrackPoint[] = [];
  let added = 0;
  for (const l of sorted) {
    if (l.timestamp < run.started_at) continue;
    if (prev && l.timestamp <= prev.t) continue; // already seen from the other location source
    const p = toPoint(l);
    if (!acceptFix(prev, p)) continue;
    if (prev) added += haversine(prev, p);
    accepted.push(p);
    prev = p;
  }
  await addPoints(run.id, accepted, added);
  listeners.forEach((fn) => fn(accepted, latest ? toPoint(latest) : null));
}

// Must run at module load (imported from the root layout) so Android can wake the task.
if (!TaskManager.isTaskDefined(LOCATION_TASK)) {
  TaskManager.defineTask<{ locations: Location.LocationObject[] }>(LOCATION_TASK, async ({ data, error }) => {
    if (error || !data?.locations?.length) return;
    queue = queue.then(() => handleLocations(data.locations)).catch((e) => console.warn('[tracking]', e));
    await queue;
  });
}

export type PermissionResult = 'ok' | 'denied' | 'foreground-only';

export async function ensurePermissions(): Promise<PermissionResult> {
  const fg = await Location.requestForegroundPermissionsAsync();
  if (fg.status !== 'granted') return 'denied';
  const bg = await Location.requestBackgroundPermissionsAsync();
  return bg.status === 'granted' ? 'ok' : 'foreground-only';
}

// Foreground watcher. Runs alongside the background task on every build: Expo Go on iOS accepts
// startLocationUpdatesAsync but never delivers to the task, so without this a run records nothing.
// Duplicate fixes from the two sources are dropped by timestamp in handleLocations.
let foregroundSub: Location.LocationSubscription | null = null;

async function startUpdates() {
  try {
    if (!(await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK))) await startBackgroundUpdates();
  } catch (e) {
    console.warn('[tracking] background updates unavailable; tracking only while the app is open', e);
  }
  if (!foregroundSub) {
    foregroundSub = await Location.watchPositionAsync(
      { accuracy: Location.Accuracy.BestForNavigation, timeInterval: 1000, distanceInterval: 0 },
      (loc) => {
        queue = queue.then(() => handleLocations([loc])).catch((err) => console.warn('[tracking]', err));
      },
    );
  }
}

async function startBackgroundUpdates() {
  await Location.startLocationUpdatesAsync(LOCATION_TASK, {
    accuracy: Location.Accuracy.BestForNavigation,
    timeInterval: 1000,
    distanceInterval: 0,
    activityType: Location.ActivityType.Fitness,
    pausesUpdatesAutomatically: false,
    showsBackgroundLocationIndicator: true,
    foregroundService: {
      notificationTitle: 'My Trail is recording your run',
      notificationBody: 'Tap to return to your run.',
      notificationColor: '#1E4D3A',
      killServiceOnDestroy: false,
    },
  });
}

export async function startRun(opts: { routeId?: number | null; ghostRunId?: number | null } = {}) {
  const existing = await getActiveRun();
  const id = existing?.id ?? (await createRun(opts));
  await startUpdates();
  return id;
}

/** Re-attach to a run that was in progress when the app restarted. */
export async function resumeIfActive() {
  const run = await getActiveRun();
  if (run) await startUpdates();
  return run;
}

export async function pauseRun(runId: number, paused: boolean) {
  await setPaused(runId, paused);
}

export async function stopRun(runId: number) {
  foregroundSub?.remove();
  foregroundSub = null;
  if (await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK).catch(() => false)) {
    await Location.stopLocationUpdatesAsync(LOCATION_TASK);
  }
  await queue;
  await finishRun(runId);
}
