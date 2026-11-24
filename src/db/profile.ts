import { db } from './index';
import type { Profile } from './types';

/** This account's profile on this phone, created on first read. */
export async function getProfile(userId: string, joinedAt?: number): Promise<Profile> {
  const row = await db.getFirstAsync<Profile>('SELECT * FROM profile WHERE user_id = ?', userId);
  if (row) return row;
  const first = await db.getFirstAsync<{ t: number | null }>("SELECT MIN(started_at) AS t FROM runs");
  const joined = Math.min(joinedAt ?? Date.now(), first?.t ?? Date.now());
  await db.runAsync('INSERT INTO profile (user_id, joined_at) VALUES (?, ?)', userId, joined);
  return { user_id: userId, display_name: null, nickname: null, bio: null, avatar_uri: null, joined_at: joined };
}

export async function saveProfile(userId: string, patch: Partial<Omit<Profile, 'user_id'>>) {
  const entries = Object.entries(patch).filter(([, v]) => v !== undefined);
  if (!entries.length) return;
  await db.runAsync(
    `UPDATE profile SET ${entries.map(([k]) => `${k} = ?`).join(', ')} WHERE user_id = ?`,
    ...entries.map(([, v]) => v as string | number | null),
    userId,
  );
}

/** Counts for the profile: pins by type, pins found (others' pins you unlocked). */
export async function pinCounts(userId: string | null) {
  const rows = await db.getAllAsync<{ type: string; mine: number; n: number }>(
    `SELECT type, (author_id IS NULL OR author_id = ?) AS mine, COUNT(*) AS n FROM pins
     WHERE (author_id IS NULL OR author_id = ?) OR unlocked_at IS NOT NULL
     GROUP BY type, mine`,
    userId ?? '',
    userId ?? '',
  );
  const out = { sound: 0, photo: 0, note: 0, found: 0 };
  for (const r of rows) {
    if (r.mine) out[r.type as 'sound' | 'photo' | 'note'] += r.n;
    else out.found += r.n;
  }
  return out;
}
