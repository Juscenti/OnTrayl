import { create } from 'zustand';

import { say } from '@/lib/cues';
import { getPoints, getRun, type Run } from '@/lib/db';
import { haversine, type TrackPoint } from '@/lib/geo';
import { describeGap, gap, makeGhost, type Ghost } from '@/lib/ghost';
import { onTrackPoints, pauseRun, resumeIfActive, startRun, stopRun } from '@/lib/tracking';

const CUE_EVERY_M = 500;

type RunState = {
  run: Run | null;
  points: TrackPoint[];
  distance: number;
  lastFix: TrackPoint | null;
  ghost: Ghost | null;
  lastCueAt: number; // metres at last spoken cue
  wasAhead: boolean | null;
  hydrate: () => Promise<void>;
  start: (opts?: { routeId?: number | null; ghostRunId?: number | null }) => Promise<void>;
  togglePause: () => Promise<void>;
  stop: () => Promise<number | null>;
  elapsedMs: (now?: number) => number;
};

async function loadGhost(run: Run | null) {
  if (!run?.ghost_run_id) return null;
  return makeGhost(run.ghost_run_id, await getPoints(run.ghost_run_id));
}

export const useRunStore = create<RunState>((set, get) => ({
  run: null,
  points: [],
  distance: 0,
  lastFix: null,
  ghost: null,
  lastCueAt: 0,
  wasAhead: null,

  hydrate: async () => {
    const run = await resumeIfActive();
    if (!run) return;
    const points = await getPoints(run.id);
    set({ run, points, distance: run.distance_m, ghost: await loadGhost(run), lastCueAt: run.distance_m });
  },

  start: async (opts) => {
    const id = await startRun(opts);
    const run = await getRun(id);
    set({ run, points: [], distance: 0, lastFix: null, ghost: await loadGhost(run), lastCueAt: 0, wasAhead: null });
    say(run?.ghost_run_id ? 'Run started. Your ghost is running too.' : 'Run started.');
  },

  togglePause: async () => {
    const { run } = get();
    if (!run) return;
    const pausing = !run.paused_at;
    await pauseRun(run.id, pausing);
    set({ run: await getRun(run.id) });
    say(pausing ? 'Paused.' : 'Resumed.');
  },

  stop: async () => {
    const { run } = get();
    if (!run) return null;
    await stopRun(run.id);
    set({ run: null, points: [], distance: 0, ghost: null, lastFix: null });
    say('Run saved.');
    return run.id;
  },

  elapsedMs: (now = Date.now()) => {
    const { run } = get();
    if (!run) return 0;
    const pausedNow = run.paused_at ? now - run.paused_at : 0;
    return Math.max(0, now - run.started_at - run.paused_ms - pausedNow);
  },
}));

// Feed points from the background task into the store, and speak cues.
onTrackPoints((accepted, raw) => {
  const s = useRunStore.getState();
  if (!s.run) return;
  let distance = s.distance;
  let prev = s.points[s.points.length - 1] ?? null;
  for (const p of accepted) {
    if (prev) distance += haversine(prev, p);
    prev = p;
  }
  const points = accepted.length ? [...s.points, ...accepted] : s.points;
  useRunStore.setState({ points, distance, lastFix: raw ?? s.lastFix });

  if (!s.ghost || s.run.paused_at) {
    if (distance - s.lastCueAt >= CUE_EVERY_M) {
      useRunStore.setState({ lastCueAt: distance - (distance % CUE_EVERY_M) });
      say(`${(distance / 1000).toFixed(1)} kilometres.`);
    }
    return;
  }

  const g = gap(s.ghost, s.elapsedMs(), distance);
  const ahead = g.metres >= 0;
  const leadChanged = s.wasAhead != null && ahead !== s.wasAhead && Math.abs(g.metres) > 5;
  if (leadChanged) {
    say(ahead ? 'You passed your ghost!' : 'Your ghost just passed you.');
  } else if (distance - s.lastCueAt >= CUE_EVERY_M) {
    say(`${(distance / 1000).toFixed(1)} kilometres. ${describeGap(g.metres, g.seconds)}.`);
    useRunStore.setState({ lastCueAt: distance - (distance % CUE_EVERY_M) });
  }
  if (Math.abs(g.metres) > 5 || s.wasAhead == null) useRunStore.setState({ wasAhead: ahead });
});
