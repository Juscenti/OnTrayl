import * as Haptics from 'expo-haptics';

import { useSettings } from '@/store/settings';

/**
 * "Haptics do the talking" (research p.12): runners feel cues without looking.
 * expo-haptics loads its native module optionally, so on builds without it these just no-op.
 */
const safe = (fn: () => Promise<void>) => {
  if (!useSettings.getState().haptics) return;
  fn().catch(() => {});
};

/** One light tap: a km/mi cue. */
export const tap = () => safe(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light));

/** Double tap: you took the lead. */
export function lead() {
  safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success));
}

/** Long buzz: the ghost (or your partner) took the lead. */
export function lostLead() {
  safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning));
}

/** A heavy thud: countdown ticks, run start. */
export const thud = () => safe(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy));
