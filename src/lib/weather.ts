import * as Location from 'expo-location';
import Storage from 'expo-sqlite/kv-store';

import type { Units } from './units';

/**
 * Current weather for the Home date line ("Tuesday, 6:12am · 14°C drizzle") and run summaries.
 * Source: Open-Meteo (free, no API key, no account). Privacy: only a position rounded to 0.1°
 * (about 10 km) is sent, and results are cached for 30 minutes.
 */
export type Weather = { tempC: number; code: number; at: number };

const CACHE = 'weather.current';
const MAX_AGE = 30 * 60_000;

/** WMO weather code → a few words. */
export function describeWeather(code: number): string {
  if (code === 0) return 'clear';
  if (code <= 2) return 'partly cloudy';
  if (code === 3) return 'overcast';
  if (code === 45 || code === 48) return 'fog';
  if (code >= 51 && code <= 57) return 'drizzle';
  if (code >= 61 && code <= 67) return 'rain';
  if (code >= 71 && code <= 77) return 'snow';
  if (code >= 80 && code <= 82) return 'showers';
  if (code >= 85 && code <= 86) return 'snow showers';
  if (code >= 95) return 'storms';
  return 'mixed';
}

export function formatTemp(tempC: number, units: Units) {
  return units === 'mi' ? `${Math.round((tempC * 9) / 5 + 32)}°F` : `${Math.round(tempC)}°C`;
}

export function weatherLine(w: Weather | null, units: Units) {
  return w ? `${formatTemp(w.tempC, units)} ${describeWeather(w.code)}` : null;
}

function cached(): Weather | null {
  try {
    const raw = Storage.getItemSync(CACHE);
    const w = raw ? (JSON.parse(raw) as Weather) : null;
    return w && Date.now() - w.at < MAX_AGE ? w : null;
  } catch {
    return null;
  }
}

/** Current weather near you, or null (no permission, offline, or the service is down). */
export async function currentWeather(): Promise<Weather | null> {
  const hit = cached();
  if (hit) return hit;
  try {
    const { status } = await Location.getForegroundPermissionsAsync();
    if (status !== 'granted') return null;
    const l = (await Location.getLastKnownPositionAsync()) ?? (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low }));
    if (!l) return null;
    const lat = l.coords.latitude.toFixed(1);
    const lng = l.coords.longitude.toFixed(1);
    const res = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,weather_code`,
    );
    if (!res.ok) return null;
    const json = (await res.json()) as { current?: { temperature_2m?: number; weather_code?: number } };
    if (json.current?.temperature_2m == null || json.current.weather_code == null) return null;
    const w: Weather = { tempC: json.current.temperature_2m, code: json.current.weather_code, at: Date.now() };
    Storage.setItemSync(CACHE, JSON.stringify(w));
    return w;
  } catch {
    return null;
  }
}
