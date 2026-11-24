import { db } from './index';
import type { Pin, PinType, Visibility } from './types';

export const listPins = () => db.getAllAsync<Pin>('SELECT * FROM pins ORDER BY created_at DESC');
export const listPinsForRun = (runId: number) =>
  db.getAllAsync<Pin>('SELECT * FROM pins WHERE run_id = ? ORDER BY created_at', runId);

export async function addPin(p: {
  type: PinType;
  lat: number;
  lng: number;
  runId?: number | null;
  fileUri?: string | null;
  durationS?: number | null;
  text?: string | null;
  category?: string | null;
  visibility: Visibility;
  authorId?: string | null;
}) {
  const now = Date.now();
  const r = await db.runAsync(
    `INSERT INTO pins (type, lat, lng, run_id, file_uri, duration_s, text, category, visibility, created_at, author_id, unlocked_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    p.type,
    p.lat,
    p.lng,
    p.runId ?? null,
    p.fileUri ?? null,
    p.durationS ?? null,
    p.text ?? null,
    p.category ?? null,
    p.visibility,
    now,
    p.authorId ?? null,
    now, // your own pins start unlocked
  );
  return r.lastInsertRowId;
}

export const markPinUnlocked = (id: number) =>
  db.runAsync('UPDATE pins SET unlocked_at = ? WHERE id = ? AND unlocked_at IS NULL', Date.now(), id);
export const markPinHeard = (id: number) =>
  db.runAsync('UPDATE pins SET heard_at = ? WHERE id = ? AND heard_at IS NULL', Date.now(), id);
export const setPinRemoteId = (id: number, remoteId: string) =>
  db.runAsync('UPDATE pins SET remote_id = ? WHERE id = ?', remoteId, id);
export const deletePin = (id: number) => db.runAsync('DELETE FROM pins WHERE id = ?', id);
