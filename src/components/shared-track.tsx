import { Text, View } from 'react-native';

import { distNum, unitLabel, type Units } from '@/lib/units';
import { F, makeStyles } from '@/theme';

import { Label } from './kit';

/**
 * Shared track bar (research p.3): progress along the route for you, the ghost and/or a live
 * partner. Markers differ by shape as well as colour: you = solid circle, ghost = hollow dashed
 * circle, pal = orange square. No coordinates involved, only distances.
 */
export function SharedTrack({
  totalM,
  youM,
  ghostM,
  palM,
  palName,
  units,
}: {
  totalM: number;
  youM: number;
  ghostM?: number | null;
  palM?: number | null;
  palName?: string;
  units: Units;
}) {
  const s = useStyles();
  const pct = (m: number) => `${Math.max(0, Math.min(1, totalM ? m / totalM : 0)) * 100}%` as const;
  return (
    <View
      style={s.box}
      accessible
      accessibilityLabel={`Shared track. You ${distNum(youM, units)} of ${distNum(totalM, units)} ${unitLabel(units)}.`}>
      <Label>
        Shared track · {distNum(youM, units)} / {distNum(totalM, units)} {unitLabel(units)}
      </Label>
      <View style={s.track}>
        <View style={[s.fill, { width: pct(youM) }]} />
        {ghostM != null && <View style={[s.ghost, { left: pct(ghostM) }]} />}
        {palM != null && <View style={[s.pal, { left: pct(palM) }]} />}
        <View style={[s.you, { left: pct(youM) }]} />
      </View>
      <View style={s.legend}>
        <Text style={s.legendText}>● you</Text>
        {ghostM != null && <Text style={s.legendText}>◌ ghost</Text>}
        {palM != null && <Text style={[s.legendText, s.palText]}>■ {palName ?? 'pal'}</Text>}
      </View>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  box: { backgroundColor: c.panel, borderRadius: 8, borderWidth: 1, borderColor: c.line, padding: 10, gap: 10 },
  track: { height: 22, justifyContent: 'center' },
  fill: { position: 'absolute', left: 0, height: 4, borderRadius: 2, backgroundColor: c.accent },
  you: {
    position: 'absolute',
    width: 16,
    height: 16,
    marginLeft: -8,
    borderRadius: 8,
    backgroundColor: c.accent,
    borderWidth: 2,
    borderColor: c.panel,
  },
  ghost: {
    position: 'absolute',
    width: 18,
    height: 18,
    marginLeft: -9,
    borderRadius: 9,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: c.ghost,
    backgroundColor: c.panel,
  },
  pal: { position: 'absolute', width: 14, height: 14, marginLeft: -7, borderRadius: 2, backgroundColor: c.pal },
  legend: { flexDirection: 'row', gap: 14 },
  legendText: { color: c.dim, fontFamily: F.mono, fontSize: 11 },
  palText: { color: c.pal },
}));
