import { db } from './index';
import type { Settings, Units } from './types';

const BOOLS = ['auto_pause', 'mock_realtime', 'local_auth', 'voice_cues', 'haptics', 'notify_goal', 'notify_streak', 'notify_partners'] as const;
type BoolKey = (typeof BOOLS)[number];
type Row = Omit<Settings, BoolKey> & Record<BoolKey, number>;

const fromRow = (r: Row): Settings => {
  const out = { ...r } as unknown as Settings;
  for (const k of BOOLS) (out as Record<BoolKey, boolean>)[k] = !!r[k];
  return out;
};

/** Read settings synchronously (used at startup so the first frame has the right theme). */
export function getSettings(defaultUnits: Units): Settings {
  let row = db.getFirstSync<Row>('SELECT * FROM settings WHERE id = 1');
  if (!row) {
    // Miles default to a 3-mile-ish weekly distance; time goals are unit-free.
    db.runSync('INSERT INTO settings (id, units) VALUES (1, ?)', defaultUnits);
    row = db.getFirstSync<Row>('SELECT * FROM settings WHERE id = 1')!;
  }
  return fromRow(row);
}

export function saveSettings(patch: Partial<Settings>) {
  const entries = Object.entries(patch).filter(([, v]) => v !== undefined);
  if (!entries.length) return;
  const sql = `UPDATE settings SET ${entries.map(([k]) => `${k} = ?`).join(', ')} WHERE id = 1`;
  db.runSync(
    sql,
    entries.map(([, v]) => (typeof v === 'boolean' ? (v ? 1 : 0) : (v as string | number))),
  );
}
