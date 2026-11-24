/** "2m ago", "3h ago", "yesterday", "4d ago". */
export function relativeTime(t: number, now = Date.now()) {
  const s = Math.max(0, (now - t) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  const d = Math.round(s / 86400);
  return d === 1 ? 'yesterday' : `${d}d ago`;
}

/** "Tuesday, 6:12am" */
export function dayAndTime(d = new Date()) {
  const day = d.toLocaleDateString(undefined, { weekday: 'long' });
  const time = d
    .toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
    .toLowerCase()
    .replace(/\s/g, '');
  return `${day}, ${time}`;
}

export function greeting(d = new Date()) {
  const h = d.getHours();
  return h < 5 ? 'Up early' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

/** "Tue 18 Nov · 7:02am" */
export function shortDateTime(t: number) {
  const d = new Date(t);
  return `${d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })} · ${d
    .toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
    .toLowerCase()
    .replace(/\s/g, '')}`;
}
