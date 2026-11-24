import { db } from './index';
import type { PrivacyZone } from './types';

export const listZones = () => db.getAllAsync<PrivacyZone>('SELECT * FROM privacy_zones ORDER BY id');

export async function addZone(z: Omit<PrivacyZone, 'id'>) {
  const r = await db.runAsync(
    'INSERT INTO privacy_zones (name, lat, lng, radius_m) VALUES (?, ?, ?, ?)',
    z.name,
    z.lat,
    z.lng,
    z.radius_m,
  );
  return r.lastInsertRowId;
}

export const deleteZone = (id: number) => db.runAsync('DELETE FROM privacy_zones WHERE id = ?', id);
