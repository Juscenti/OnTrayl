import { File } from 'expo-file-system';

import { db, getPoints, listSoundmarks, listZones, type Run } from './db';
import { inAnyZone, trimForSharing } from './privacy';
import { supabase } from './supabase';

const ewktLine = (pts: { lat: number; lng: number }[]) =>
  `SRID=4326;LINESTRING(${pts.map((p) => `${p.lng} ${p.lat}`).join(',')})`;
const ewktPoint = (p: { lat: number; lng: number }) => `SRID=4326;POINT(${p.lng} ${p.lat})`;

/**
 * Upload runs and soundmarks that are not on the server yet.
 * Points inside privacy zones never leave the phone; clips recorded inside one are skipped.
 */
export async function syncAll(): Promise<{ runs: number; clips: number; skippedClips: number }> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data: auth } = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) throw new Error('Sign in first.');
  const zones = await listZones();

  let runs = 0;
  const pending = await db.getAllAsync<Run>(
    "SELECT * FROM runs WHERE status = 'done' AND remote_id IS NULL ORDER BY started_at",
  );
  for (const run of pending) {
    const pts = trimForSharing(await getPoints(run.id), zones);
    const { data, error } = await supabase
      .from('runs')
      .insert({
        user_id: user.id,
        local_id: run.id,
        started_at: new Date(run.started_at).toISOString(),
        ended_at: run.ended_at ? new Date(run.ended_at).toISOString() : null,
        distance_m: run.distance_m,
        moving_ms: run.moving_ms,
        path: pts.length >= 2 ? ewktLine(pts) : null,
      })
      .select('id')
      .single();
    if (error) throw error;
    for (let i = 0; i < pts.length; i += 500) {
      const chunk = pts.slice(i, i + 500).map((p, j) => ({
        run_id: data.id,
        seq: i + j,
        t: new Date(p.t).toISOString(),
        elapsed_ms: p.elapsedMs,
        location: ewktPoint(p),
        alt: p.alt,
        accuracy: p.accuracy,
        speed: p.speed,
      }));
      const { error: e2 } = await supabase.from('run_points').insert(chunk);
      if (e2) throw e2;
    }
    await db.runAsync('UPDATE runs SET remote_id = ? WHERE id = ?', data.id, run.id);
    runs++;
  }

  let clips = 0;
  let skippedClips = 0;
  for (const s of (await listSoundmarks()).filter((x) => !x.remote_id)) {
    if (inAnyZone(s, zones)) {
      skippedClips++;
      continue;
    }
    const file = new File(s.uri);
    if (!file.exists) continue;
    const ext = s.uri.split('.').pop() || 'm4a';
    const path = `${user.id}/${s.created_at}.${ext}`;
    const { error: upErr } = await supabase.storage
      .from('soundmarks')
      .upload(path, await file.bytes(), { contentType: `audio/${ext === 'm4a' ? 'mp4' : ext}`, upsert: true });
    if (upErr) throw upErr;
    const { data, error } = await supabase
      .from('soundmarks')
      .insert({
        user_id: user.id,
        location: ewktPoint(s),
        audio_path: path,
        duration_s: s.duration_s,
        created_at: new Date(s.created_at).toISOString(),
      })
      .select('id')
      .single();
    if (error) throw error;
    await db.runAsync('UPDATE soundmarks SET remote_id = ? WHERE id = ?', data.id, s.id);
    clips++;
  }
  return { runs, clips, skippedClips };
}
