import type { LatLng } from '@/lib/geo';

import { db } from './index';
import type { Route, RouteSummary } from './types';

/** Routes with best/last times; starred first, then most-run. */
export function listRoutes() {
  return db.getAllAsync<RouteSummary>(
    `SELECT routes.*,
       (SELECT moving_time_s FROM runs WHERE runs.id = routes.best_run_id) AS best_s,
       (SELECT id FROM runs WHERE runs.route_id = routes.id AND status = 'done' ORDER BY started_at DESC LIMIT 1) AS last_run_id,
       (SELECT moving_time_s FROM runs WHERE runs.route_id = routes.id AND status = 'done' ORDER BY started_at DESC LIMIT 1) AS last_s
     FROM routes ORDER BY starred DESC, run_count DESC, created_at DESC`,
  );
}

export const getRoute = (id: number) => db.getFirstAsync<Route>('SELECT * FROM routes WHERE id = ?', id);

export async function createRoute(opts: { name: string; path: LatLng[]; lengthM: number }) {
  const first = opts.path[0];
  const last = opts.path[opts.path.length - 1];
  const r = await db.runAsync(
    `INSERT INTO routes (name, start_lat, start_lng, end_lat, end_lng, length_m, polyline, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    opts.name,
    first.lat,
    first.lng,
    last.lat,
    last.lng,
    opts.lengthM,
    JSON.stringify(opts.path.map((p) => [round(p.lat), round(p.lng)])),
    Date.now(),
  );
  return r.lastInsertRowId;
}

const round = (n: number) => Math.round(n * 1e6) / 1e6;

export function routePath(route: Pick<Route, 'polyline'>): LatLng[] {
  try {
    return (JSON.parse(route.polyline) as [number, number][]).map(([lat, lng]) => ({ lat, lng }));
  } catch {
    return [];
  }
}

/** Recount runs and pick the fastest as best. Returns the new best run id. */
export async function refreshRouteStats(routeId: number) {
  const best = await db.getFirstAsync<{ id: number }>(
    `SELECT id FROM runs WHERE route_id = ? AND status = 'done'
       AND distance_m >= 0.9 * (SELECT length_m FROM routes WHERE id = ?)
     ORDER BY moving_time_s ASC LIMIT 1`,
    routeId,
    routeId,
  );
  await db.runAsync(
    `UPDATE routes SET best_run_id = ?,
       run_count = (SELECT COUNT(*) FROM runs WHERE route_id = ? AND status = 'done')
     WHERE id = ?`,
    best?.id ?? null,
    routeId,
    routeId,
  );
  return best?.id ?? null;
}

export const setStarred = (id: number, starred: boolean) =>
  db.runAsync('UPDATE routes SET starred = ? WHERE id = ?', starred ? 1 : 0, id);

export const renameRoute = (id: number, name: string) =>
  db.runAsync('UPDATE routes SET name = ? WHERE id = ?', name, id);

export async function deleteRoute(id: number) {
  await db.runAsync('UPDATE runs SET route_id = NULL WHERE route_id = ?', id);
  await db.runAsync('DELETE FROM routes WHERE id = ?', id);
}
