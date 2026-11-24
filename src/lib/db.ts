import { openDatabaseSync } from 'expo-sqlite';

import type { TrackPoint } from './geo';

export const db = openDatabaseSync('mytrail.db');

const MIGRATIONS: string[] = [
  `
  CREATE TABLE IF NOT EXISTS runs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    started_at INTEGER NOT NULL,
    ended_at INTEGER,
    status TEXT NOT NULL DEFAULT 'active',      -- active | done
    paused_at INTEGER,                          -- set while paused
    paused_ms INTEGER NOT NULL DEFAULT 0,       -- total paused time
    distance_m REAL NOT NULL DEFAULT 0,
    moving_ms INTEGER NOT NULL DEFAULT 0,
    route_id INTEGER,
    ghost_run_id INTEGER,
    remote_id TEXT
  );
  CREATE TABLE IF NOT EXISTS run_points (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    run_id INTEGER NOT NULL,
    t INTEGER NOT NULL,
    elapsed_ms INTEGER NOT NULL,
    lat REAL NOT NULL,
    lng REAL NOT NULL,
    alt REAL,
    accuracy REAL,
    speed REAL
  );
  CREATE INDEX IF NOT EXISTS run_points_run ON run_points(run_id, t);
  CREATE TABLE IF NOT EXISTS routes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    source_run_id INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS soundmarks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    lat REAL NOT NULL,
    lng REAL NOT NULL,
    uri TEXT NOT NULL,
    duration_s REAL NOT NULL,
    created_at INTEGER NOT NULL,
    run_id INTEGER,
    unlocked_at INTEGER,
    heard_at INTEGER,
    remote_id TEXT
  );
  CREATE TABLE IF NOT EXISTS privacy_zones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    lat REAL NOT NULL,
    lng REAL NOT NULL,
    radius_m REAL NOT NULL
  );
  `,
];

let migrated = false;
export function migrate() {
  if (migrated) return;
  const row = db.getFirstSync<{ user_version: number }>('PRAGMA user_version');
  let v = row?.user_version ?? 0;
  for (; v < MIGRATIONS.length; v++) {
    db.execSync(MIGRATIONS[v]);
    db.execSync(`PRAGMA user_version = ${v + 1}`);
  }
  migrated = true;
}
migrate();

// ---------- types ----------

export type Run = {
  id: number;
  started_at: number;
  ended_at: number | null;
  status: 'active' | 'done';
  paused_at: number | null;
  paused_ms: number;
  distance_m: number;
  moving_ms: number;
  route_id: number | null;
  ghost_run_id: number | null;
  remote_id: string | null;
};

export type Route = {
  id: number;
  name: string;
  created_at: number;
  source_run_id: number;
  runs: number;
  best_ms: number | null;
  best_run_id: number | null;
  distance_m: number;
};

export type Soundmark = {
  id: number;
  lat: number;
  lng: number;
  uri: string;
  duration_s: number;
  created_at: number;
  run_id: number | null;
  unlocked_at: number | null;
  heard_at: number | null;
  remote_id: string | null;
};

export type PrivacyZone = { id: number; name: string; lat: number; lng: number; radius_m: number };

type PointRow = {
  t: number;
  elapsed_ms: number;
  lat: number;
  lng: number;
  alt: number | null;
  accuracy: number | null;
  speed: number | null;
};

const toPoint = (r: PointRow): TrackPoint => ({
  t: r.t,
  elapsedMs: r.elapsed_ms,
  lat: r.lat,
  lng: r.lng,
  alt: r.alt,
  accuracy: r.accuracy,
  speed: r.speed,
});

// ---------- runs ----------

export async function createRun(opts: { routeId?: number | null; ghostRunId?: number | null }) {
  const res = await db.runAsync(
    'INSERT INTO runs (started_at, route_id, ghost_run_id) VALUES (?, ?, ?)',
    Date.now(),
    opts.routeId ?? null,
    opts.ghostRunId ?? null,
  );
  return res.lastInsertRowId;
}

export function getActiveRun() {
  return db.getFirstAsync<Run>("SELECT * FROM runs WHERE status = 'active' ORDER BY id DESC LIMIT 1");
}

export function getRun(id: number) {
  return db.getFirstAsync<Run>('SELECT * FROM runs WHERE id = ?', id);
}

export function listRuns() {
  return db.getAllAsync<Run & { route_name: string | null }>(
    `SELECT runs.*, routes.name AS route_name FROM runs
     LEFT JOIN routes ON routes.id = runs.route_id
     WHERE status = 'done' ORDER BY started_at DESC`,
  );
}

export async function getPoints(runId: number) {
  const rows = await db.getAllAsync<PointRow>(
    'SELECT t, elapsed_ms, lat, lng, alt, accuracy, speed FROM run_points WHERE run_id = ? ORDER BY t',
    runId,
  );
  return rows.map(toPoint);
}

export async function getLastPoint(runId: number) {
  const r = await db.getFirstAsync<PointRow>(
    'SELECT t, elapsed_ms, lat, lng, alt, accuracy, speed FROM run_points WHERE run_id = ? ORDER BY t DESC LIMIT 1',
    runId,
  );
  return r ? toPoint(r) : null;
}

export async function addPoints(runId: number, points: TrackPoint[], addedDistance: number) {
  if (!points.length) return;
  await db.withTransactionAsync(async () => {
    for (const p of points) {
      await db.runAsync(
        'INSERT INTO run_points (run_id, t, elapsed_ms, lat, lng, alt, accuracy, speed) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        runId, p.t, p.elapsedMs, p.lat, p.lng, p.alt, p.accuracy, p.speed,
      );
    }
    await db.runAsync('UPDATE runs SET distance_m = distance_m + ? WHERE id = ?', addedDistance, runId);
  });
}

export async function setPaused(runId: number, paused: boolean) {
  if (paused) {
    await db.runAsync('UPDATE runs SET paused_at = ? WHERE id = ? AND paused_at IS NULL', Date.now(), runId);
  } else {
    await db.runAsync(
      'UPDATE runs SET paused_ms = paused_ms + (? - paused_at), paused_at = NULL WHERE id = ? AND paused_at IS NOT NULL',
      Date.now(), runId,
    );
  }
}

export async function finishRun(runId: number) {
  await setPaused(runId, false);
  const now = Date.now();
  await db.runAsync(
    "UPDATE runs SET status = 'done', ended_at = ?, moving_ms = ? - started_at - paused_ms WHERE id = ?",
    now, now, runId,
  );
}

export async function deleteRun(runId: number) {
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM run_points WHERE run_id = ?', runId);
    await db.runAsync('DELETE FROM runs WHERE id = ?', runId);
    await db.runAsync('UPDATE runs SET ghost_run_id = NULL WHERE ghost_run_id = ?', runId);
  });
}

// ---------- routes ----------

export function listRoutes() {
  return db.getAllAsync<Route>(
    `SELECT routes.*, src.distance_m AS distance_m,
       (SELECT COUNT(*) FROM runs r WHERE r.status = 'done' AND (r.route_id = routes.id OR r.id = routes.source_run_id)) AS runs,
       (SELECT MIN(moving_ms) FROM runs r WHERE r.status = 'done' AND (r.route_id = routes.id OR r.id = routes.source_run_id)) AS best_ms,
       (SELECT r.id FROM runs r WHERE r.status = 'done' AND (r.route_id = routes.id OR r.id = routes.source_run_id) ORDER BY moving_ms LIMIT 1) AS best_run_id
     FROM routes JOIN runs src ON src.id = routes.source_run_id
     ORDER BY routes.created_at DESC`,
  );
}

export async function saveRoute(runId: number, name: string) {
  const res = await db.runAsync(
    'INSERT INTO routes (name, created_at, source_run_id) VALUES (?, ?, ?)',
    name, Date.now(), runId,
  );
  await db.runAsync('UPDATE runs SET route_id = ? WHERE id = ?', res.lastInsertRowId, runId);
  return res.lastInsertRowId;
}

export function deleteRoute(routeId: number) {
  return db.withTransactionAsync(async () => {
    await db.runAsync('UPDATE runs SET route_id = NULL WHERE route_id = ?', routeId);
    await db.runAsync('DELETE FROM routes WHERE id = ?', routeId);
  });
}

// ---------- soundmarks ----------

export function listSoundmarks() {
  return db.getAllAsync<Soundmark>('SELECT * FROM soundmarks ORDER BY created_at DESC');
}

export async function addSoundmark(s: Omit<Soundmark, 'id' | 'unlocked_at' | 'heard_at' | 'remote_id'>) {
  const res = await db.runAsync(
    'INSERT INTO soundmarks (lat, lng, uri, duration_s, created_at, run_id) VALUES (?, ?, ?, ?, ?, ?)',
    s.lat, s.lng, s.uri, s.duration_s, s.created_at, s.run_id,
  );
  return res.lastInsertRowId;
}

export function markUnlocked(id: number) {
  return db.runAsync('UPDATE soundmarks SET unlocked_at = ? WHERE id = ? AND unlocked_at IS NULL', Date.now(), id);
}

export function markHeard(id: number) {
  return db.runAsync('UPDATE soundmarks SET heard_at = ? WHERE id = ?', Date.now(), id);
}

export function deleteSoundmark(id: number) {
  return db.runAsync('DELETE FROM soundmarks WHERE id = ?', id);
}

// ---------- privacy zones ----------

export function listZones() {
  return db.getAllAsync<PrivacyZone>('SELECT * FROM privacy_zones ORDER BY id');
}

export function addZone(z: Omit<PrivacyZone, 'id'>) {
  return db.runAsync(
    'INSERT INTO privacy_zones (name, lat, lng, radius_m) VALUES (?, ?, ?, ?)',
    z.name, z.lat, z.lng, z.radius_m,
  );
}

export function deleteZone(id: number) {
  return db.runAsync('DELETE FROM privacy_zones WHERE id = ?', id);
}
