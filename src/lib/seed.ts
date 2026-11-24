import * as Location from 'expo-location';

import { db } from '@/db';
import { addNotification } from '@/db/notifications';
import { createRoute, refreshRouteStats } from '@/db/routes';

import { cumulative, type LatLng } from './geo';

/**
 * Dev only: fill the database with ~8 weeks of plausible runs so Home, streaks, routes and
 * ghost racing can be tested without going outside. Runs are placed around your last known
 * location (or central London) so the seeded loop can actually be raced.
 */
export async function seedSampleData() {
  const last = await Location.getLastKnownPositionAsync().catch(() => null);
  const center: LatLng = last ? { lat: last.coords.latitude, lng: last.coords.longitude } : { lat: 51.5072, lng: -0.1276 };

  const loop = circle(center, 800, 120); // ~5 km loop
  const loopLen = cumulative(loop).at(-1)!;
  const routeId = await createRoute({ name: 'Riverside Loop', path: loop, lengthM: loopLen });
  await db.runAsync('UPDATE routes SET starred = 1 WHERE id = ?', routeId);

  const now = Date.now();
  const DAY = 86_400_000;
  let n = 0;
  // Roughly 3 runs a week for 8 weeks, skipping a week in the middle so streaks have a gap.
  for (let day = 56; day >= 1; day--) {
    if (day >= 28 && day < 35) continue; // the missed week
    if (day % 7 !== 1 && day % 7 !== 3 && day % 7 !== 5) continue;
    const startedAt = now - day * DAY + 7 * 3600_000 - (now % DAY);
    const onRoute = n % 2 === 0;
    const paceSPerM = 0.3 + 0.04 * Math.sin(n) + (onRoute ? -0.002 * n : 0); // ~5:00–5:45 /km
    const path = onRoute ? loop : outAndBack(center, 1500 + 800 * (n % 3), n);
    await insertRun({ path, startedAt, paceSPerM, routeId: onRoute ? routeId : null, withPoints: onRoute || n % 3 === 0 });
    n++;
  }
  await refreshRouteStats(routeId);

  await addNotification({
    type: 'route_best_beaten',
    title: 'ana_s beat your Riverside Loop best',
    body: 'By 41 s. Rematch?',
    link: `/run-solo?route=${routeId}`,
    dedupeKey: `seed-beaten-${routeId}`,
  });
  await addNotification({
    type: 'pin_nearby',
    title: 'A sound was dropped near you',
    body: '“The bridge echoes if you shout.” 300 m away',
    link: '/sounds',
    dedupeKey: `seed-pin-${routeId}`,
  });
  await addNotification({
    type: 'friend_connected',
    title: 'You and Maya are now running partners',
    body: 'From your 5K on Tuesday',
    link: '/together',
    dedupeKey: `seed-friend-${routeId}`,
  });
  return n;
}

async function insertRun(o: {
  path: LatLng[];
  startedAt: number;
  paceSPerM: number;
  routeId: number | null;
  withPoints: boolean;
}) {
  const cum = cumulative(o.path);
  const total = cum.at(-1)!;
  const movingS = total * o.paceSPerM;
  const r = await db.runAsync(
    `INSERT INTO runs (type, status, route_id, started_at, ended_at, distance_m, moving_time_s, elapsed_time_s)
     VALUES ('solo', 'done', ?, ?, ?, ?, ?, ?)`,
    o.routeId,
    o.startedAt,
    o.startedAt + movingS * 1000,
    total,
    movingS,
    movingS,
  );
  if (!o.withPoints) return;
  const runId = r.lastInsertRowId;
  await db.withTransactionAsync(async () => {
    for (let i = 0; i < o.path.length; i++) {
      const ms = Math.round(cum[i] * o.paceSPerM * 1000 * (1 + 0.04 * Math.sin(i / 7)));
      await db.runAsync(
        `INSERT INTO run_points (run_id, t_offset_ms, moving_ms, seg, lat, lng, accuracy, speed, alt, paused)
         VALUES (?, ?, ?, 0, ?, ?, 5, ?, NULL, 0)`,
        runId,
        ms,
        ms,
        o.path[i].lat,
        o.path[i].lng,
        1 / o.paceSPerM,
      );
    }
  });
}

const M_PER_DEG = 111_320;

function circle(c: LatLng, radiusM: number, n: number): LatLng[] {
  const out: LatLng[] = [];
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * 2 * Math.PI;
    out.push({
      lat: c.lat + (radiusM * Math.sin(a)) / M_PER_DEG,
      lng: c.lng + (radiusM * Math.cos(a) - radiusM) / (M_PER_DEG * Math.cos((c.lat * Math.PI) / 180)),
    });
  }
  return out;
}

function outAndBack(c: LatLng, lengthM: number, seed: number): LatLng[] {
  const bearing = (seed * 47) % 360;
  const steps = 40;
  const out: LatLng[] = [];
  const dLat = Math.cos((bearing * Math.PI) / 180) / M_PER_DEG;
  const dLng = Math.sin((bearing * Math.PI) / 180) / (M_PER_DEG * Math.cos((c.lat * Math.PI) / 180));
  for (let i = 0; i <= steps; i++) out.push({ lat: c.lat + dLat * (lengthM * i) / steps, lng: c.lng + dLng * (lengthM * i) / steps });
  for (let i = steps - 1; i >= 0; i--) out.push({ ...out[i], lat: out[i].lat + 0.00003 });
  return out;
}
