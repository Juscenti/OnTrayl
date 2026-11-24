import { create } from 'zustand';

import { addZone, deleteZone, listZones } from '@/db/zones';
import type { PrivacyZone } from '@/db/types';
import { haversine, type LatLng } from './geo';

export const DEFAULT_ZONE_RADIUS_M = 200;

export const inAnyZone = (p: LatLng, zones: PrivacyZone[]) =>
  zones.some((z) => haversine(p, z) <= z.radius_m);

/**
 * Drop every point inside a privacy zone. Used for anything that leaves the device
 * (uploads, shared ghosts), so the start and end of a run near home stay hidden.
 */
export function trimForSharing<T extends LatLng>(points: T[], zones: PrivacyZone[]): T[] {
  if (!zones.length) return points;
  return points.filter((p) => !inAnyZone(p, zones));
}

/** Approximate circle polygon for drawing a zone on the map. */
export function zoneCircle(z: PrivacyZone, steps = 48): GeoJSON.Feature<GeoJSON.Polygon> {
  const coords: [number, number][] = [];
  const latR = z.radius_m / 111320;
  const lngR = z.radius_m / (111320 * Math.cos((z.lat * Math.PI) / 180));
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * 2 * Math.PI;
    coords.push([z.lng + lngR * Math.cos(a), z.lat + latR * Math.sin(a)]);
  }
  return { type: 'Feature', properties: { id: z.id }, geometry: { type: 'Polygon', coordinates: [coords] } };
}

type Store = {
  zones: PrivacyZone[];
  refresh: () => Promise<void>;
  add: (z: Omit<PrivacyZone, 'id'>) => Promise<void>;
  remove: (id: number) => Promise<void>;
};

export const usePrivacyZones = create<Store>((set, get) => ({
  zones: [],
  refresh: async () => set({ zones: await listZones() }),
  add: async (z) => {
    await addZone(z);
    await get().refresh();
  },
  remove: async (id) => {
    await deleteZone(id);
    await get().refresh();
  },
}));
