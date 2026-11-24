import { db } from './index';
import type { Settings, Units } from './types';

type Row = Omit<Settings, 'auto_pause' | 'mock_realtime' | 'local_auth'> & {
  auto_pause: number;
  mock_realtime: number;
  local_auth: number;
};

const fromRow = (r: Row): Settings => ({
  ...r,
  auto_pause: !!r.auto_pause,
  mock_realtime: !!r.mock_realtime,
  local_auth: !!r.local_auth,
});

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
