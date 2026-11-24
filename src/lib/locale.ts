import { requireOptionalNativeModule } from 'expo';

import type { Units } from './units';

// Regions that run in miles. The UK uses miles for road and running distances.
const MILE_REGIONS = new Set(['US', 'GB', 'LR', 'MM']);

/**
 * Default units from the device region. expo-localization is native, and dev builds made before
 * it was added don't have it, so check first and fall back to km.
 */
export function defaultUnits(): Units {
  if (!requireOptionalNativeModule('ExpoLocalization')) return 'km';
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- must stay lazy (see above)
    const { getLocales } = require('expo-localization') as typeof import('expo-localization');
    const l = getLocales()[0];
    if (l?.measurementSystem === 'us' || l?.measurementSystem === 'uk') return 'mi';
    return l?.regionCode && MILE_REGIONS.has(l.regionCode) ? 'mi' : 'km';
  } catch {
    return 'km';
  }
}
