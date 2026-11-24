import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { say } from '@/lib/cues';
import { thud } from '@/lib/haptics';
import { F, makeStyles } from '@/theme';

import { Label } from './kit';

/** Synced 3-2-1: every phone counts down to the same `startAt`, then calls onZero once. */
export function Countdown({ startAt, onZero }: { startAt: number; onZero: () => void }) {
  const s = useStyles();
  const [now, setNow] = useState(() => Date.now());
  const left = Math.ceil((startAt - now) / 1000);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (left > 0 && left <= 3) {
      say(String(left));
      thud();
    }
    if (left <= 0) {
      say('Go!');
      thud();
      onZero();
    }
    // Fire once per whole second.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [left <= 0 ? 0 : left]);

  return (
    <View style={s.root} accessibilityLiveRegion="assertive">
      <Label>Both phones start together at zero</Label>
      <Text style={s.big}>{left > 3 ? 'Ready' : left > 0 ? left : 'GO'}</Text>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { alignItems: 'center', gap: 6, paddingVertical: 20 },
  big: { color: c.accentInk, fontFamily: F.displayBold, fontSize: 120, lineHeight: 132 },
}));
