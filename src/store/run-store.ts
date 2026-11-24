import { create } from 'zustand';

import { getRoute } from '@/db/routes';
import { getPoints, getRun } from '@/db/runs';
import type { Route, Run, RunType } from '@/db/types';
import { say } from '@/lib/cues';
import { lead, lostLead, tap } from '@/lib/haptics';
import type { TrackPoint } from '@/lib/geo';
import { makeTrack, nearestAlong } from '@/lib/race-join';
import { gap, raceGhostFor, type Ghost, type RaceDir } from '@/lib/ghost';
import { onTrack, pauseRun, resumeIfActive, startRun, stopRun } from '@/lib/tracking';
import { useSettings } from '@/store/settings';

const CUE_EVERY_M = 1000;

export type StartOpts = {
  type?: RunType;
  routeId?: number | null;
  ghostRunId?: number | null;
  partnerId?: string | null;
  partnerName?: string | null;
  raceDir?: RaceDir;
  raceFromM?: number;
  raceStart?: { lat: number; lng: number } | null;
};

type RunState = {
  run: Run | null;
  points: TrackPoint[]; // moving points, with seg for drawing
  distance: number;
  lastFix: TrackPoint | null;
  ghost: Ghost | null;
  route: Route | null;
  lastCueAt: number;
  wasAhead: boolean | null;
  hydrate: () => Promise<void>;
  start: (opts?: StartOpts) => Promise<void>;
  pause: () => Promise<void>;
  resume: () => Promise<void>;
  stop: () => Promise<number | null>;
  /** Moving time so far (pauses excluded). */
  movingMs: (now?: number) => number;
  /** Race clock and distance, from the start line (ghost races) or the run start. */
  race: (now?: number) => { ms: number; m: number; started: boolean };
};

async function loadExtras(run: Run | null) {
  if (!run) return { ghost: null, route: null };
  const route = run.route_id ? await getRoute(run.route_id) : null;
  if (!run.ghost_run_id) return { ghost: null, route };
  const ghostRun = await getRun(run.ghost_run_id);
  const ghost = raceGhostFor(
    run.ghost_run_id,
    await getPoints(run.ghost_run_id),
    ghostRun?.race_offset_ms ?? null,
    run.race_dir,
    run.race_from_m,
  );
  return { ghost, route };
}

export const useRunStore = create<RunState>((set, get) => ({
  run: null,
  points: [],
  distance: 0,
  lastFix: null,
  ghost: null,
  route: null,
  lastCueAt: 0,
  wasAhead: null,

  hydrate: async () => {
    const run = await resumeIfActive();
    if (!run) return;
    const points = await getPoints(run.id);
    set({ run, points, distance: run.distance_m, lastCueAt: Math.floor(run.distance_m / CUE_EVERY_M) * CUE_EVERY_M, ...(await loadExtras(run)) });
  },

  start: async (opts = {}) => {
    const id = await startRun(opts);
    const run = await getRun(id);
    const extras = await loadExtras(run);
    set({ run, points: [], distance: 0, lastFix: null, lastCueAt: 0, wasAhead: null, ...extras });
    if (extras.ghost && extras.route) say(`Run started. Join ${extras.route.name} anywhere, either way, and your ghost starts with you.`);
    else say('Run started.');
  },

  pause: async () => {
    const { run } = get();
    if (!run || run.paused_at) return;
    await pauseRun(run.id, true);
    set({ run: await getRun(run.id) });
    say('Paused.');
  },

  resume: async () => {
    const { run } = get();
    if (!run || !run.paused_at) return;
    await pauseRun(run.id, false);
    set({ run: await getRun(run.id) });
    say('Resumed.');
  },

  stop: async () => {
    const { run } = get();
    if (!run) return null;
    await stopRun(run.id);
    set({ run: null, points: [], distance: 0, ghost: null, route: null, lastFix: null });
    return run.id;
  },

  movingMs: (now = Date.now()) => {
    const { run } = get();
    if (!run) return 0;
    const pausedNow = run.paused_at ? now - run.paused_at : 0;
    return Math.max(0, now - run.started_at - run.paused_ms - pausedNow);
  },

  race: (now = Date.now()) => {
    const { run, distance } = get();
    const ms = get().movingMs(now);
    if (!run?.ghost_run_id) return { ms, m: distance, started: true };
    if (run.race_offset_ms == null) return { ms: 0, m: 0, started: false };
    return { ms: Math.max(0, ms - run.race_offset_ms), m: Math.max(0, distance - (run.race_offset_m ?? 0)), started: true };
  },
}));

/** Feed tracker events into the store, and speak cues (every 1 km, and on lead changes). */
onTrack(({ accepted, raw, run }) => {
  const s = useRunStore.getState();
  if (!s.run || s.run.id !== run.id) return;
  const points = accepted.length ? [...s.points, ...accepted] : s.points;
  const justJoined = s.run.race_offset_ms == null && run.race_offset_ms != null;
  useRunStore.setState({ run, points, distance: run.distance_m, lastFix: raw ?? s.lastFix });
  // The race just started: rebuild the ghost from where (and which way) the runner joined.
  if (justJoined) {
    loadExtras(run).then((extras) => useRunStore.setState({ ghost: extras.ghost, wasAhead: null }));
    return;
  }

  const distance = run.distance_m;
  const unitKm = useSettings.getState().units === 'km';
  const cueEvery = unitKm ? CUE_EVERY_M : 1609.344;
  const cue = () => {
    const n = Math.floor(distance / cueEvery);
    useRunStore.setState({ lastCueAt: n * cueEvery });
    return `${n} ${unitKm ? (n === 1 ? 'kilometre' : 'kilometres') : n === 1 ? 'mile' : 'miles'}.`;
  };

  const { ghost } = useRunStore.getState();
  const r = useRunStore.getState().race();
  if (!ghost || !r.started || run.paused_at) {
    if (distance - s.lastCueAt >= cueEvery) {
      say(cue());
      tap();
    }
    return;
  }

  const g = gap(ghost, r.ms, r.m);
  const ahead = g.metres >= 0;
  const leadChanged = s.wasAhead != null && ahead !== s.wasAhead && Math.abs(g.metres) > 5;
  if (leadChanged) {
    say(ahead ? 'You took the lead.' : 'Your ghost took the lead.');
    if (ahead) lead();
    else lostLead();
  } else if (distance - s.lastCueAt >= cueEvery) {
    tap();
    const secs = g.seconds == null ? null : Math.round(Math.abs(g.seconds));
    say(`${cue()} ${secs != null ? `${secs} seconds` : `${Math.round(Math.abs(g.metres))} metres`} ${ahead ? 'ahead' : 'behind'}.`);
  }
  if (Math.abs(g.metres) > 5 || s.wasAhead == null) useRunStore.setState({ wasAhead: ahead });
});

/** How far the runner is from the ghost's route (anywhere on it), before the race starts. */
export function metresToRoute(ghost: Ghost | null, at: { lat: number; lng: number } | null) {
  if (!ghost || !at || ghost.points.length < 2) return null;
  return nearestAlong(makeTrack(ghost.points), at).off;
}
