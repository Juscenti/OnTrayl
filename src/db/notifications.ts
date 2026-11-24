import { db } from './index';
import type { AppNotification } from './types';

/**
 * Insert a notification. `dedupeKey` makes it idempotent (e.g. one "goal hit" per week).
 * Returns false when a notification with that key already exists.
 */
export async function addNotification(n: {
  type: string;
  title: string;
  body?: string | null;
  link?: string | null;
  dedupeKey?: string;
}) {
  const r = await db.runAsync(
    `INSERT OR IGNORE INTO notifications (type, title, body, created_at, link, dedupe_key) VALUES (?, ?, ?, ?, ?, ?)`,
    n.type,
    n.title,
    n.body ?? null,
    Date.now(),
    n.link ?? null,
    n.dedupeKey ?? null,
  );
  return r.changes > 0;
}

export const listNotifications = (limit = 200) =>
  db.getAllAsync<AppNotification>('SELECT * FROM notifications ORDER BY created_at DESC, id DESC LIMIT ?', limit);

export const unreadCount = async () =>
  (await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM notifications WHERE read = 0'))?.n ?? 0;

export const markRead = (id: number) => db.runAsync('UPDATE notifications SET read = 1 WHERE id = ?', id);
export const markAllRead = () => db.runAsync('UPDATE notifications SET read = 1 WHERE read = 0');
