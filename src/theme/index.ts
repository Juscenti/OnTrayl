import { useEffect } from 'react';
import { Appearance, StyleSheet, useColorScheme } from 'react-native';

import { useSettings } from '@/store/settings';

/**
 * Palettes. Light = beige paper (V2) with forest-green accents (V3).
 * Dark = warm brown paper, never grey; green stays an accent, never the background.
 * Shared kit colours: Hunter #1E4D3A, Brick #B5452B, Mustard #D8A32E, Paper #F1EADB.
 */
export const light = {
  dark: false,
  bg: '#F1EADB',
  panel: '#F8F3E7',
  panelHi: '#E8DFCB',
  line: '#D6C9AE',
  text: '#1C2A22',
  dim: '#6B6656',
  onAccent: '#F8F3E7',
  accent: '#1E4D3A', // fills: primary buttons, you
  accentInk: '#1E4D3A', // green text and lines on the background
  accentSoft: '#DCE5D6',
  ghost: '#8A8272',
  ahead: '#2E6B4A',
  behind: '#B5452B',
  behindSoft: '#F3DDD3',
  brick: '#B5452B',
  mustard: '#D8A32E',
  mustardInk: '#8A6410',
  pal: '#C7702E', // live partner: orange, square marker
  locked: '#9C9481',
  unlocked: '#D8A32E',
  heard: '#1E4D3A',
  zone: '#B5452B',
  shadow: '#3B3020',
};

export type Palette = typeof light;

export const dark: Palette = {
  dark: true,
  bg: '#221C16', // warm brown, not grey
  panel: '#2C241C',
  panelHi: '#382E24',
  line: '#4B3E31',
  text: '#F1E8D6',
  dim: '#B5A68C',
  onAccent: '#F8F3E7',
  accent: '#3F7A5A',
  accentInk: '#93C6A3',
  accentSoft: '#2D3A2B',
  ghost: '#A99C85',
  ahead: '#93C6A3',
  behind: '#E58468',
  behindSoft: '#3E2720',
  brick: '#D0674B',
  mustard: '#E2B24C',
  mustardInk: '#E2B24C',
  pal: '#E99A55',
  locked: '#8C7F6B',
  unlocked: '#E2B24C',
  heard: '#93C6A3',
  zone: '#E58468',
  shadow: '#000000',
};

/** Font families, loaded in the root layout. */
export const F = {
  display: 'Oswald_600SemiBold', // big numbers
  displayBold: 'Oswald_700Bold',
  // Bricolage Grotesque: a grotesque with a little quirk in its shapes; pairs with the typewriter
  // labels and condensed numbers without looking dressed up.
  head: 'BricolageGrotesque_600SemiBold', // headings, names, greetings
  lead: 'BricolageGrotesque_500Medium', // taglines and lead-ins
  body: 'BricolageGrotesque_400Regular', // running text
  mono: 'IBMPlexMono_400Regular', // typewriter labels and data
  monoBold: 'IBMPlexMono_600SemiBold',
  zine: 'SpecialElite_400Regular', // V1 splash and welcome
  hand: 'Caveat_600SemiBold', // margin notes
};

/** The active palette: Settings override, else the system appearance. */
export function useTheme(): Palette {
  const pref = useSettings((s) => s.theme);
  const system = useColorScheme();
  const mode = pref === 'system' ? (system === 'dark' ? 'dark' : 'light') : pref;
  return mode === 'dark' ? dark : light;
}

/** Keep native UI (alerts, keyboards) in step with the in-app override. */
export function useNativeAppearanceSync() {
  const pref = useSettings((s) => s.theme);
  useEffect(() => {
    Appearance.setColorScheme(pref === 'system' ? 'unspecified' : pref);
  }, [pref]);
}

type Styles = Parameters<typeof StyleSheet.create>[0];

/** Theme-aware StyleSheet: `const useStyles = makeStyles((c) => ({...}))`, then `const s = useStyles()`. */
export function makeStyles<S extends Styles>(fn: (c: Palette) => S & Styles): () => Readonly<S> {
  const cache = new Map<Palette, Readonly<S>>();
  return function useStyles() {
    const c = useTheme();
    const hit = cache.get(c);
    if (hit) return hit;
    const made = StyleSheet.create<S>(fn(c));
    cache.set(c, made);
    return made;
  };
}
