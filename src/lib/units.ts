/** Unit-aware formatting. Every displayed distance and pace goes through here. */
export type Units = 'km' | 'mi';

export const M_PER_MI = 1609.344;
export const unitMetres = (u: Units) => (u === 'mi' ? M_PER_MI : 1000);
export const unitLabel = (u: Units) => (u === 'mi' ? 'mi' : 'km');

/** "3.42" in km or mi (no unit). */
export function distNum(m: number, u: Units, digits = 2) {
  return (m / unitMetres(u)).toFixed(digits);
}

/** "3.42 km", or "850 m" / "0.25 mi" for short distances. */
export function dist(m: number, u: Units) {
  if (u === 'km' && m < 1000) return `${Math.round(m)} m`;
  return `${distNum(m, u)} ${unitLabel(u)}`;
}

/** Short distance for gaps: metres or feet-free miles fallback. */
export function shortDist(m: number, u: Units) {
  const a = Math.abs(m);
  if (u === 'mi') return a < 160 ? `${Math.round(a * 3.281)} ft` : `${(a / M_PER_MI).toFixed(2)} mi`;
  return a < 1000 ? `${Math.round(a)} m` : `${(a / 1000).toFixed(2)} km`;
}

/** Pace as "5:12" per km or mi, from seconds per metre. "—" when unknown. */
export function pace(sPerM: number | null | undefined, u: Units) {
  if (sPerM == null || !isFinite(sPerM) || sPerM <= 0) return '—';
  const s = sPerM * unitMetres(u);
  if (s > 3600) return '—';
  const m = Math.floor(s / 60);
  const sec = Math.round(s % 60);
  return sec === 60 ? `${m + 1}:00` : `${m}:${String(sec).padStart(2, '0')}`;
}
export const paceUnit = (u: Units) => `/${unitLabel(u)}`;

/** Clock time "26:58" or "1:02:03". */
export function clock(s: number) {
  const t = Math.max(0, Math.round(s));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const sec = t % 60;
  return `${h ? `${h}:${String(m).padStart(2, '0')}` : m}:${String(sec).padStart(2, '0')}`;
}

/** Human duration "3h 12m", "48m", "35s". */
export function hm(s: number) {
  const t = Math.max(0, Math.round(s));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  if (h) return m ? `${h}h ${m}m` : `${h}h`;
  if (m) return `${m}m`;
  return `${t}s`;
}

/** Signed gap seconds: "+4.2s" / "−12s". Positive = ahead. */
export function gapSeconds(s: number) {
  const a = Math.abs(s);
  return `${s >= 0 ? '+' : '−'}${a < 10 ? a.toFixed(1) : Math.round(a)}s`;
}
