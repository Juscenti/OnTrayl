import type { TrackPoint } from '@/lib/geo';

import { db } from './index';
import type { Run, RunType, RunWithRoute } from './types';

export async function createRun(opts: {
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
  const r = await db.runAsync(
    `INSERT INTO runs (type, route_id, ghost_run_id, started_at, race_offset_ms, race_offset_m, partner_id, partner_name,
       race_dir, race_from_m, race_start_lat, race_start_lng)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    opts.type ?? (opts.ghostRunId ? 'solo_race' : 'solo'),
    opts.routeId ?? null,
    opts.ghostRunId ?? null,
    Date.now(),
    opts.raceAtStart ? 0 : null,
    opts.raceAtStart ? 0 : null,
    opts.partnerId ?? null,
    opts.partnerName ?? null,
    opts.raceDir ?? 'same',
    opts.raceFromM ?? 0,
    opts.raceStart?.lat ?? null,
    opts.raceStart?.lng ?? null,
  );
  return r.lastInsertRowId;
}

export const getRun = (id: number) => db.getFirstAsync<Run>('SELECT * FROM runs WHERE id = ?', id);
export const getActiveRun = () =>
  db.getFirstAsync<Run>("SELECT * FROM runs WHERE status = 'active' ORDER BY id DESC LIMIT 1");

export function listRuns(limit = 500) {
  return db.getAllAsync<RunWithRoute>(
    `SELECT runs.*, routes.name AS route_name FROM runs
     LEFT JOIN routes ON routes.id = runs.route_id
     WHERE runs.status = 'done' ORDER BY runs.started_at DESC LIMIT ?`,
    limit,
  );
}

export const listRunsOnRoute = (routeId: number) =>
  db.getAllAsync<Run>(
    "SELECT * FROM runs WHERE route_id = ? AND status = 'done' ORDER BY started_at DESC",
    routeId,
  );

/** Unattached finished runs, for spotting a second similar run. */
export const listLooseRuns = (exceptId: number) =>
  db.getAllAsync<Run>(
    "SELECT * FROM runs WHERE route_id IS NULL AND status = 'done' AND id != ? AND distance_m > 200 ORDER BY started_at DESC LIMIT 50",
    exceptId,
  );

type PointRow = {
  t_offset_ms: number;
  moving_ms: number;
  seg: number;
  lat: number;
  lng: number;
  accuracy: number | null;
  speed: number | null;
  alt: number | null;
  paused: number;
};

const toTrack = (startedAt: number) => (r: PointRow): TrackPoint => ({
  t: startedAt + r.t_offset_ms,
  elapsedMs: r.moving_ms,
  seg: r.seg,
  lat: r.lat,
  lng: r.lng,
  accuracy: r.accuracy,
  speed: r.speed,
  alt: r.alt,
});

/** Moving (unpaused) points of a run, in order. */
export async function getPoints(runId: number): Promise<TrackPoint[]> {
  const run = await getRun(runId);
  if (!run) return [];
  const rows = await db.getAllAsync<PointRow>(
    'SELECT * FROM run_points WHERE run_id = ? AND paused = 0 ORDER BY t_offset_ms',
    runId,
  );
  return rows.map(toTrack(run.started_at));
}

export async function getLastPoint(runId: number): Promise<(TrackPoint & { paused: boolean }) | null> {
  const run = await getRun(runId);
  if (!run) return null;
  const r = await db.getFirstAsync<PointRow>(
    'SELECT * FROM run_points WHERE run_id = ? ORDER BY t_offset_ms DESC LIMIT 1',
    runId,
  );
  return r ? { ...toTrack(run.started_at)(r), paused: !!r.paused } : null;
}

/** Last moving point (for distance accumulation). */
export async function getLastMovingPoint(runId: number): Promise<TrackPoint | null> {
  const run = await getRun(runId);
  if (!run) return null;
  const r = await db.getFirstAsync<PointRow>(
    'SELECT * FROM run_points WHERE run_id = ? AND paused = 0 ORDER BY t_offset_ms DESC LIMIT 1',
    runId,
  );
  return r ? toTrack(run.started_at)(r) : null;
}

export async function addPoints(
  run: Run,
  points: (TrackPoint & { paused?: boolean })[],
  addedDistance: number,
) {
  if (!points.length && !addedDistance) return;
  await db.withTransactionAsync(async () => {
    for (const p of points) {
      await db.runAsync(
        `INSERT INTO run_points (run_id, t_offset_ms, moving_ms, seg, lat, lng, accuracy, speed, alt, paused)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        run.id,
        p.t - run.started_at,
        p.elapsedMs,
        p.seg ?? 0,
        p.lat,
        p.lng,
        p.accuracy,
        p.speed,
        p.alt,
        p.paused ? 1 : 0,
      );
    }
    if (addedDistance) {
      await db.runAsync('UPDATE runs SET distance_m = distance_m + ? WHERE id = ?', addedDistance, run.id);
    }
  });
}

export async function setPaused(runId: number, paused: boolean, by: 'user' | 'auto' = 'user') {
  const now = Date.now();
  if (paused) {
    await db.runAsync(
      'UPDATE runs SET paused_at = ?, paused_by = ? WHERE id = ? AND paused_at IS NULL',
      now,
      by,
      runId,
    );
  } else {
    await db.runAsync(
      'UPDATE runs SET paused_ms = paused_ms + (? - paused_at), paused_at = NULL, paused_by = NULL, seg = seg + 1 WHERE id = ? AND paused_at IS NOT NULL',
      now,
      runId,
    );
  }
}

export async function setRaceStart(runId: number, movingMs: number, metres: number) {
  await db.runAsync(
    'UPDATE runs SET race_offset_ms = ?, race_offset_m = ? WHERE id = ? AND race_offset_ms IS NULL',
    movingMs,
    metres,
    runId,
  );
}

export async function finishRun(runId: number) {
  const now = Date.now();
  await setPaused(runId, false);
  await db.runAsync(
    `UPDATE runs SET status = 'done', ended_at = ?,
       elapsed_time_s = (? - started_at) / 1000.0,
       moving_time_s = (? - started_at - paused_ms) / 1000.0
     WHERE id = ?`,
    now,
    now,
    now,
    runId,
  );
}

export const setRunRoute = (runId: number, routeId: number | null) =>
  db.runAsync('UPDATE runs SET route_id = ? WHERE id = ?', routeId, runId);

export const setRunResult = (runId: number, result: string | null) =>
  db.runAsync('UPDATE runs SET result = ? WHERE id = ?', result, runId);

export const setRemoteId = (runId: number, remoteId: string) =>
  db.runAsync('UPDATE runs SET remote_id = ? WHERE id = ?', remoteId, runId);

export const deleteRun = (id: number) => db.runAsync('DELETE FROM runs WHERE id = ?', id);

export const setRunWeather = (runId: number, tempC: number, code: number) =>
  db.runAsync('UPDATE runs SET weather_c = ?, weather_code = ? WHERE id = ?', tempC, code, runId);

/** The automatic ghost-race start: when, where and which way (only once per run). */
export async function setRaceJoin(
  runId: number,
  j: { movingMs: number; metres: number; dir: 'same' | 'reverse'; fromM: number; at: { lat: number; lng: number } },
) {
  await db.runAsync(
    `UPDATE runs SET race_offset_ms = ?, race_offset_m = ?, race_dir = ?, race_from_m = ?, race_start_lat = ?, race_start_lng = ?
     WHERE id = ? AND race_offset_ms IS NULL`,
    j.movingMs,
    j.metres,
    j.dir,
    j.fromM,
    j.at.lat,
    j.at.lng,
    runId,
  );
}
