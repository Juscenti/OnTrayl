import * as Location from 'expo-location';
import { useEffect } from 'react';

import { useSoundmarks } from '@/lib/soundmarks';
import { useRunStore } from '@/store/run-store';

/**
 * Unlocks soundmarks as you reach them. During a run the tracker supplies positions;
 * otherwise a low-power foreground watch does, only while the calling screen is mounted.
 * Clips that unlock mid-run play straight away.
 */
export function useProximity(enabled = true) {
  const lastFix = useRunStore((s) => s.lastFix);
  const running = useRunStore((s) => s.run != null);
  const { checkProximity, play, refresh } = useSoundmarks.getState();

  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(() => {
    if (!running || !lastFix) return;
    checkProximity(lastFix).then((fresh) => {
      if (fresh[0]) play({ ...fresh[0], unlocked_at: Date.now() });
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
