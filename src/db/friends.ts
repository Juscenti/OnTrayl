import { db } from './index';
import type { Friend } from './types';

export const listFriends = () =>
  db.getAllAsync<Friend>("SELECT * FROM friends WHERE status = 'accepted' ORDER BY created_at DESC");

export async function addFriend(f: { userId: string; name: string | null; source: Friend['source']; status?: Friend['status'] }) {
  const existing = await db.getFirstAsync<Friend>('SELECT * FROM friends WHERE user_id = ?', f.userId);
  if (existing) {
    if (f.status === 'accepted' && existing.status !== 'accepted') {
      await db.runAsync("UPDATE friends SET status = 'accepted' WHERE id = ?", existing.id);
    }
    return existing.id;
  }
  const r = await db.runAsync(
    'INSERT INTO friends (user_id, name, status, source, created_at) VALUES (?, ?, ?, ?, ?)',
    f.userId,
    f.name,
    f.status ?? 'pending',
    f.source,
    Date.now(),
  );
  return r.lastInsertRowId;
}
