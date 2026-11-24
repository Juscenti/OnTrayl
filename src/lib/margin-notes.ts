/**
 * Which handwritten margin notes to show (pure, testable). Kept deliberately sparse: at most two
 * per screen, and only when something is genuinely worth a scribble.
 */
import { describeWeather, formatTemp } from './weather';
import type { Units } from './units';

export type SummaryNotes = {
  result?: string;
  bestSplit?: string;
  weather?: string;
};

export function summaryNotes(o: {
  newBest: boolean;
  vsGhost: number | null; // + = beat the ghost by n seconds
  splitCount: number;
  longestRun: boolean;
  weatherC: number | null;
  weatherCode: number | null;
  units: Units;
}): SummaryNotes {
  const out: SummaryNotes = {};
  if (o.newBest) out.result = 'new best!';
  else if (o.vsGhost != null && o.vsGhost < 0 && o.vsGhost > -5) out.result = 'so close…';
  else if (o.vsGhost != null && o.vsGhost > 30) out.result = 'ghost who?';
  else if (o.longestRun) out.result = 'longest run yet';

  if (o.splitCount >= 2) out.bestSplit = o.units === 'mi' ? 'fastest mile' : 'fastest km';

  if (o.weatherC != null) {
    const words = o.weatherCode != null ? describeWeather(o.weatherCode) : '';
    if (words.includes('snow')) out.weather = 'snow run!';
    else if (words === 'rain' || words === 'showers' || words === 'drizzle' || words === 'storms') out.weather = 'ran in the rain';
    else if (o.weatherC <= 5) out.weather = `brr, ${formatTemp(o.weatherC, o.units)}`;
    else if (o.weatherC >= 27) out.weather = `hot one, ${formatTemp(o.weatherC, o.units)}`;
  }

  // Never more than two scribbles on one screen.
  const keys = Object.keys(out) as (keyof SummaryNotes)[];
  for (const k of keys.slice(2)) delete out[k];
  return out;
}

export type HomeNotes = { goal?: string; streak?: string };

export function homeNotes(o: { goalPct: number; goalMet: boolean; streak: number; best: number }): HomeNotes {
  const out: HomeNotes = {};
  if (o.goalMet) out.goal = 'done!';
  else if (o.goalPct >= 0.85) out.goal = 'almost!';
  if (o.streak >= 2 && o.streak >= o.best) out.streak = 'record!';
  return out;
}
