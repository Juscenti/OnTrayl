import { createRoute, getRoute, listRoutes, refreshRouteStats, routePath } from '@/db/routes';
import { getPoints, getRun, listLooseRuns, setRunResult, setRunRoute, setRunWeather } from '@/db/runs';
import type { Run } from '@/db/types';

import { ghostTimeAt, makeRaceGhost, raceGhostFor } from './ghost';
import { checkWeeklyGoal, notifyRouteBest } from './notify';
import { sameRoute, shapeOf, simplify } from './route-match';
import { gapSeconds } from './units';
import { currentWeather } from './weather';

export type FinishOutcome = {
  /** Route the run was attached to, if any. */
  routeId: number | null;
  /** 'raced' = chosen before the run; 'matched' = detected; 'created' = auto-saved on 2nd similar run. */
  how: 'raced' | 'matched' | 'created' | null;
  newBest: boolean;
  /** Seconds vs ghost: + means you were faster. */
  vsGhost: number | null;
};

/**
 * After a run: attach it to a route (or auto-create one after a 2nd similar run), update the
 * route best, store the result vs the ghost, and write notifications.
 */
export async function processFinishedRun(runId: number): Promise<FinishOutcome> {
  const run = await getRun(runId);
  const out: FinishOutcome = { routeId: null, how: null, newBest: false, vsGhost: null };
  if (!run) return out;
  const points = await getPoints(runId);
  const shape = shapeOf(points);

  // 1. Result vs ghost.
  if (run.ghost_run_id) {
    out.vsGhost = await resultVsGhost(run, points);
    if (out.vsGhost != null) await setRunResult(run.id, gapSeconds(out.vsGhost));
  }

  // 2. Which route?
  let routeId = run.route_id;
  if (routeId) out.how = 'raced';
  if (!routeId && shape && shape.lengthM > 200) {
    for (const r of await listRoutes()) {
      const path = routePath(r);
      const rs = shapeOf(path);
      const back = shapeOf([...path].reverse());
      // A route counts in either direction.
      if ((rs && sameRoute(shape, rs)) || (back && sameRoute(shape, back))) {
        routeId = r.id;
        out.how = 'matched';
        break;
      }
    }
    if (!routeId) {
      // Second similar run? Save the route automatically and attach both.
      for (const other of await listLooseRuns(run.id)) {
        const os = shapeOf(await getPoints(other.id));
        if (os && sameRoute(shape, os)) {
          routeId = await createRoute({ name: autoName(run), path: simplify(points), lengthM: shape.lengthM });
          await setRunRoute(other.id, routeId);
          out.how = 'created';
          break;
        }
      }
    }
    if (routeId) await setRunRoute(run.id, routeId);
  }

  // 3. Route best.
  if (routeId) {
    out.routeId = routeId;
    const route = await getRoute(routeId);
    const prevBest = route?.best_run_id ? await getRun(route.best_run_id) : null;
    const best = await refreshRouteStats(routeId);
    if (best === run.id && prevBest && prevBest.id !== run.id && route && route.run_count >= 1) {
      out.newBest = true;
      await notifyRouteBest({
        routeName: route.name,
        runId: run.id,
        beatenBy: prevBest.moving_time_s - (await getRun(run.id))!.moving_time_s,
      });
    }
  }

  const w = await currentWeather();
  if (w) await setRunWeather(run.id, w.tempC, w.code);

  await checkWeeklyGoal().catch(() => {});
  return out;
}

/**
 * Seconds ahead of the ghost at the finish (+ = faster), compared over the shorter of the two
 * race distances: if you ran further, when did you pass the ghost's finish; if not, where was the
 * ghost when you stopped.
 */
async function resultVsGhost(run: Run, points: Awaited<ReturnType<typeof getPoints>>) {
  if (!run.ghost_run_id || run.race_offset_ms == null) return null;
  const ghostRun = await getRun(run.ghost_run_id);
  const ghost = raceGhostFor(
    run.ghost_run_id,
    await getPoints(run.ghost_run_id),
    ghostRun?.race_offset_ms ?? null,
    run.race_dir,
    run.race_from_m,
  );
  const mine = makeRaceGhost(run.id, points, run.race_offset_ms);
  if (!ghost || !mine) return null;
  if (mine.totalM >= ghost.totalM) {
    const myAtGhostFinish = ghostTimeAt(mine, ghost.totalM);
    return myAtGhostFinish == null ? null : (ghost.totalMs - myAtGhostFinish) / 1000;
  }
  const ghostAtMyFinish = ghostTimeAt(ghost, mine.totalM);
  return ghostAtMyFinish == null ? null : (ghostAtMyFinish - mine.totalMs) / 1000;
}

function autoName(run: Run) {
  const d = new Date(run.started_at);
  const part = d.getHours() < 12 ? 'Morning' : d.getHours() < 17 ? 'Afternoon' : 'Evening';
  return `${part} route · ${d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}`;
}
