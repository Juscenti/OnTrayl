import * as Location from 'expo-location';
import { useEffect } from 'react';

import { tap } from '@/lib/haptics';
import { usePins } from '@/lib/pins';
import { useRunStore } from '@/store/run-store';

/**
 * Unlocks sound pins as you reach them (AGENT_PROMPT Phase 3). During a run the tracker supplies
 * positions; otherwise a low-power foreground watch does, only while the calling screen is mounted.
 * Sounds that unlock mid-run play straight away, ducking your music.
 */
export function useProximity(enabled = true) {
  const lastFix = useRunStore((s) => s.lastFix);
  const running = useRunStore((s) => s.run != null);
  const { checkProximity, play, refresh } = usePins.getState();

  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(() => {
    if (!running || !lastFix) return;
    checkProximity(lastFix).then((fresh) => {
      const sound = fresh.find((p) => p.type === 'sound');
      if (fresh.length) tap();
      if (sound) play({ ...sound, unlocked_at: Date.now() }).catch(() => {}); // missing file: skip quietly mid-run
    });
  }, [running, lastFix, checkProximity, play]);

  useEffect(() => {
    if (!enabled || running) return;
    let sub: Location.LocationSubscription | null = null;
    let cancelled = false;
    (async () => {
      const { status } = await Location.getForegroundPermissionsAsync();
      if (status !== 'granted' || cancelled) return;
      sub = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.Balanced, timeInterval: 5000, distanceInterval: 5 },
        (l) => checkProximity({ lat: l.coords.latitude, lng: l.coords.longitude }),
      );
      if (cancelled) sub.remove();
    })();
    return () => {
      cancelled = true;
      sub?.remove();
    };
  }, [enabled, running, checkProximity]);
}
