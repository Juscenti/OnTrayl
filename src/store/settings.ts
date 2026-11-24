import { create } from 'zustand';

import { getSettings, saveSettings } from '@/db/settings';
import type { Settings } from '@/db/types';
import { defaultUnits } from '@/lib/locale';

type SettingsState = Settings & { set: (patch: Partial<Settings>) => void };

/** App settings, read synchronously from SQLite at startup so the first frame is right. */
export const useSettings = create<SettingsState>((set) => ({
  ...getSettings(defaultUnits()),
  set: (patch) => {
    saveSettings(patch);
    set(patch);
  },
}));

/** Current units, for formatting. */
export const useUnits = () => useSettings((s) => s.units);
