import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';

import { getRoute } from '@/db/routes';
import { addPoints, createRun, finishRun, getActiveRun, getLastMovingPoint, getRun, setPaused, setRaceStart } from '@/db/runs';
import type { Run, RunType } from '@/db/types';
import { useSettings } from '@/store/settings';

import { say } from './cues';
import { thud } from './haptics';
import { acceptFix, haversine, type TrackPoint } from './geo';
import { MATCH } from './route-match';
import { clock } from './units';

export const LOCATION_TASK = 'mytrail-run-tracking';

/** Events from the tracker: newly accepted moving points, the latest raw fix, and run changes. */
type Listener = (e: { accepted: TrackPoint[]; raw: TrackPoint | null; run: Run }) => void;
const listeners = new Set<Listener>();

export function onTrack(fn: Listener) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

// --- auto-pause -----------------------------------------------------------------------------

export const AUTO_PAUSE = { windowMs: 5000, radiusM: 4, resumeSpeedMps: 1.2, resumeRadiusM: 10 };
const recent: TrackPoint[] = []; // raw fixes from the last few seconds
let pausedAt: TrackPoint | null = null; // where an auto-pause began

/** Stationary when every fix in the last 5 s sits within a few metres (pure, exported for tests). */
export function isStationary(fixes: TrackPoint[], now: number) {
  const win = fixes.filter((f) => now - f.t <= AUTO_PAUSE.windowMs);
  if (win.length < 3 || now - win[0].t < AUTO_PAUSE.windowMs * 0.8) return false;
  return win.every((f) => haversine(f, win[0]) <= AUTO_PAUSE.radiusM);
}

// --- ghost race start line ------------------------------------------------------------------

let announcedFor: number | null = null;

async function checkStartLine(run: Run, p: TrackPoint, distanceNow: number) {
  if (!run.ghost_run_id || run.race_offset_ms != null || !run.route_id) return run;
  const route = await getRoute(run.route_id);
  if (!route) return run;
  // The race's own start line (either end, or a point part-way along), else the route start.
  const line =
    run.race_start_lat != null && run.race_start_lng != null
      ? { lat: run.race_start_lat, lng: run.race_start_lng }
      : { lat: route.start_lat, lng: route.start_lng };
  const toStart = haversine(p, line);
  if (toStart <= MATCH.startLineM) {
    await setRaceStart(run.id, p.elapsedMs, distanceNow);
    say('Go! Your ghost is off.');
    thud();
    return (await getRun(run.id)) ?? run;
  }
  if (toStart <= MATCH.announceM && announcedFor !== run.id) {
    announcedFor = run.id;
    say(`${route.name} ghost ready. It starts at the line, ${Math.round(toStart)} metres ahead.`);
  }
  return run;
}

// --- main handler ---------------------------------------------------------------------------

// Location batches can arrive from two sources at once; handle them strictly in order.
let queue: Promise<void> = Promise.resolve();
let lastSeenT = 0;

function enqueue(locations: Location.LocationObject[]) {
  queue = queue.then(() => handleLocations(locations)).catch((e) => console.warn('[tracking]', e));
  return queue;
}

async function handleLocations(locations: Location.LocationObject[]) {
  let run = await getActiveRun();
  if (!run) return;
  const sorted = [...locations].sort((a, b) => a.timestamp - b.timestamp);
  let prev = await getLastMovingPoint(run.id);
  const accepted: TrackPoint[] = [];
  const pausedPoints: TrackPoint[] = [];
  let added = 0;
  let raw: TrackPoint | null = null;

  for (const l of sorted) {
    if (l.timestamp < run.started_at || l.timestamp <= lastSeenT) continue; // old, or seen from the other source
    lastSeenT = l.timestamp;
    const pausedMsNow = run.paused_ms + (run.paused_at ? l.timestamp - run.paused_at : 0);
    const p: TrackPoint = {
      t: l.timestamp,
      elapsedMs: Math.max(0, l.timestamp - run.started_at - pausedMsNow),
      seg: run.seg,
      lat: l.coords.latitude,
      lng: l.coords.longitude,
      alt: l.coords.altitude,
      accuracy: l.coords.accuracy,
      speed: l.coords.speed,
    };
    raw = p;
    if (p.accuracy != null && p.accuracy <= 50) {
      recent.push(p);
      while (recent.length && p.t - recent[0].t > AUTO_PAUSE.windowMs * 2) recent.shift();
    }

    if (run.paused_at) {
      // Auto-resume once moving again; manual pauses wait for the runner.
      const moving =
        (p.speed ?? 0) > AUTO_PAUSE.resumeSpeedMps || (pausedAt != null && haversine(p, pausedAt) > AUTO_PAUSE.resumeRadiusM);
      if (run.paused_by === 'auto' && moving && (p.accuracy ?? 99) <= 30) {
        await flush(run, accepted, pausedPoints, added);
        accepted.length = pausedPoints.length = 0;
        added = 0;
        await setPaused(run.id, false);
        run = (await getRun(run.id))!;
        pausedAt = null;
        say('Resumed.');
        p.seg = run.seg;
        p.elapsedMs = Math.max(0, p.t - run.started_at - run.paused_ms);
      } else {
        // Still recorded, flagged paused, never counted toward distance.
        if ((p.accuracy ?? 99) <= 30) pausedPoints.push(p);
        continue;
      }
    }

    // A new segment starts after each pause: no speed check or distance across the gap.
    const sameSeg = prev != null && (prev.seg ?? 0) === p.seg;
    if (acceptFix(sameSeg ? prev : null, p)) {
      if (sameSeg && prev) added += haversine(prev, p);
      accepted.push(p);
      prev = p;
    }

    run = await checkStartLine(run, p, run.distance_m + added);

    if (useSettings.getState().auto_pause && isStationary(recent, p.t)) {
      await flush(run, accepted, pausedPoints, added);
      accepted.length = pausedPoints.length = 0;
      added = 0;
      await setPaused(run.id, true, 'auto');
      pausedAt = p;
      run = (await getRun(run.id))!;
      say('Auto paused.');
    }
  }

  await flush(run, accepted, pausedPoints, added);
  const fresh = (await getRun(run.id)) ?? run;
  listeners.forEach((fn) => fn({ accepted, raw, run: fresh }));
  maybeUpdateNotification(fresh);
}

async function flush(run: Run, accepted: TrackPoint[], paused: TrackPoint[], added: number) {
  const pts = [...accepted, ...paused.map((p) => ({ ...p, paused: true }))].sort((a, b) => a.t - b.t);
  await addPoints(run, pts, added);
}

// Must run at module load (imported from the root layout) so Android can wake the task.
if (!TaskManager.isTaskDefined(LOCATION_TASK)) {
  TaskManager.defineTask<{ locations: Location.LocationObject[] }>(LOCATION_TASK, async ({ data, error }) => {
    if (error || !data?.locations?.length) return;
    await enqueue(data.locations);
  });
}

// --- permissions and lifecycle --------------------------------------------------------------

export type PermissionResult = 'ok' | 'denied' | 'foreground-only';

export async function ensurePermissions(): Promise<PermissionResult> {
  const fg = await Location.requestForegroundPermissionsAsync();
  if (fg.status !== 'granted') return 'denied';
  const bg = await Location.requestBackgroundPermissionsAsync().catch(() => ({ status: 'denied' }));
  return bg.status === 'granted' ? 'ok' : 'foreground-only';
}

function serviceOptions(body: string): Location.LocationTaskOptions {
  return {
    accuracy: Location.Accuracy.BestForNavigation,
    timeInterval: 1000,
    distanceInterval: 0,
    activityType: Location.ActivityType.Fitness,
    pausesUpdatesAutomatically: false,
    showsBackgroundLocationIndicator: true,
    foregroundService: {
      notificationTitle: 'Trayl · run in progress',
      notificationBody: body,
      notificationColor: '#1E4D3A',
      killServiceOnDestroy: false,
    },
  };
}

// Foreground watcher. Runs alongside the background task on every build: Expo Go on iOS accepts
// startLocationUpdatesAsync but never delivers to the task, so without this a run records nothing.
let foregroundSub: Location.LocationSubscription | null = null;

async function startUpdates() {
  try {
    if (!(await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK))) {
      await Location.startLocationUpdatesAsync(LOCATION_TASK, serviceOptions('Starting…'));
    }
  } catch (e) {
    console.warn('[tracking] background updates unavailable; tracking only while the app is open', e);
  }
  if (!foregroundSub) {
    foregroundSub = await Location.watchPositionAsync(
      { accuracy: Location.Accuracy.BestForNavigation, timeInterval: 1000, distanceInterval: 0 },
      (loc) => {
        enqueue([loc]);
      },
    );
  }
}

/** Android's ongoing notification is the lock-screen HUD: time and distance, refreshed each minute. */
let lastNotifAt = 0;
function maybeUpdateNotification(run: Run) {
  const now = Date.now();
  if (now - lastNotifAt < 60_000) return;
  lastNotifAt = now;
  const moving = (now - run.started_at - run.paused_ms - (run.paused_at ? now - run.paused_at : 0)) / 1000;
  const body = `${run.paused_at ? 'Paused · ' : ''}${clock(moving)} · ${(run.distance_m / 1000).toFixed(2)} km`;
  Location.startLocationUpdatesAsync(LOCATION_TASK, serviceOptions(body)).catch(() => {});
}

export async function startRun(opts: {
  type?: RunType;
  routeId?: number | null;
  ghostRunId?: number | null;
  raceAtStart?: boolean;
  partnerId?: string | null;
  partnerName?: string | null;
  raceDir?: 'same' | 'reverse';
  raceFromM?: number;
  raceStart?: { lat: number; lng: number } | null;
}) {
  const existing = await getActiveRun();
  const id = existing?.id ?? (await createRun(opts));
  recent.length = 0;
  pausedAt = null;
  lastSeenT = 0;
  lastNotifAt = 0;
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
  await setPaused(runId, paused, 'user');
  if (!paused) {
    pausedAt = null;
    recent.length = 0; // don't auto-pause again on stale fixes
  }
}

export async function stopRun(runId: number) {
  foregroundSub?.remove();
  foregroundSub = null;
  if (await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK).catch(() => false)) {
    await Location.stopLocationUpdatesAsync(LOCATION_TASK).catch(() => {});
  }
  await queue;
  await finishRun(runId);
}
