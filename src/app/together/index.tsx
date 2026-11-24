import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { Button, Chip, H, Label, P, Panel, useInputStyle } from '@/components/kit';
import { listRuns } from '@/db/runs';
import { recentPace } from '@/lib/stats';
import { ensurePermissions } from '@/lib/tracking';
import { pace, paceUnit } from '@/lib/units';
import { useSettings } from '@/store/settings';
import { realtime, useTogether } from '@/store/together';
import { F, makeStyles, useTheme } from '@/theme';

const DISTANCES = [1000, 3000, 5000, 10000];
const BAND_STEP = 10 / 1000; // widen/narrow by 10 s per km

/** Run Together: with friends (room code) or with a new running partner (stranger matchup). */
export default function TogetherHome() {
  const s = useStyles();
  const c = useTheme();
  const input = useInputStyle();
  const units = useSettings((st) => st.units);
  const { createRoom, joinRoom, findPartner, error } = useTogether();
  const [code, setCode] = useState('');
  const [distanceM, setDistanceM] = useState(5000);
  const [center, setCenter] = useState(0.33); // s/m, default 5:30/km
  const [half, setHalf] = useState(0.02); // ±20 s/km
  const [busy, setBusy] = useState<null | 'create' | 'join' | 'find'>(null);

  // Default pace band from the last 10 runs.
  useFocusEffect(
    useCallback(() => {
      listRuns(10).then((r) => {
        const p = recentPace(r);
        if (p) setCenter(p);
      });
    }, []),
  );

  async function guard(kind: 'create' | 'join' | 'find', fn: () => Promise<void>, to: '/together/lobby' | '/together/match') {
    const perm = await ensurePermissions();
    if (perm === 'denied') {
      Alert.alert('Location needed', 'Your phone tracks your own distance with GPS. Your location is never shared.');
      return;
    }
    setBusy(kind);
    try {
      await fn();
      if (!useTogether.getState().error) router.push(to);
    } finally {
      setBusy(null);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView style={s.root} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
        <P dim>Run at the same time, anywhere. You both see distance and pace on a shared track, never each other’s location or map.</P>
        {realtime().kind === 'mock' ? <Label color={c.mustardInk}>Practice mode: your partner is simulated</Label> : null}
        {error ? <Label color={c.brick}>{error}</Label> : null}

        <Panel>
          <H>With friends</H>
          <Button title="Create a room" subtitle="Get a 6-letter code to share" onPress={() => guard('create', createRoom, '/together/lobby')} busy={busy === 'create'} style={{ minHeight: 72 }} />
          <View style={s.joinRow}>
            <TextInput
              value={code}
              onChangeText={(t) => setCode(t.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
              placeholder="CODE"
              placeholderTextColor={c.dim}
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={6}
              style={[input.input, s.codeInput]}
              accessibilityLabel="Room code"
            />
            <Button
              title="Join"
              kind="secondary"
              disabled={code.length !== 6}
              busy={busy === 'join'}
              onPress={() => guard('join', () => joinRoom(code), '/together/lobby')}
              style={{ flex: 1 }}
            />
          </View>
        </Panel>

        <Panel>
          <H>With a new running partner</H>
          <Label>Distance</Label>
          <View style={s.chips}>
            {DISTANCES.map((d) => (
              <Chip key={d} label={`${d / 1000}K`} on={distanceM === d} onPress={() => setDistanceM(d)} />
            ))}
          </View>
          <Label>Match me with pace</Label>
          <View style={s.band}>
            <Pressable accessibilityRole="button" accessibilityLabel="Narrower pace band" onPress={() => setHalf((h) => Math.max(BAND_STEP, h - BAND_STEP))} style={s.bandBtn}>
              <Text style={s.bandSign}>−</Text>
            </Pressable>
            <Text style={s.bandText}>
              {pace(center - half, units)} – {pace(center + half, units)} {paceUnit(units)}
            </Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Wider pace band" onPress={() => setHalf((h) => Math.min(0.1, h + BAND_STEP))} style={s.bandBtn}>
              <Text style={s.bandSign}>+</Text>
            </Pressable>
          </View>
          <Label>From your last 10 runs. Tighter = fairer race, longer wait.</Label>
          <Button
            title="Find a partner"
            onPress={() => guard('find', () => findPartner({ distanceM, paceMin: center - half, paceMax: center + half }), '/together/match')}
            busy={busy === 'find'}
            style={{ minHeight: 72 }}
          />
          <Label>Your partner sees your name and pace band. Never your location or map.</Label>
        </Panel>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.bg },
  content: { paddingVertical: 18, paddingHorizontal: 20, gap: 14, paddingBottom: 40 },
  joinRow: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  codeInput: { flex: 1.4, fontFamily: F.monoBold, fontSize: 20, letterSpacing: 4, textAlign: 'center' },
  chips: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  band: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  bandBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 1.5,
    borderColor: c.accentInk,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bandSign: { color: c.accentInk, fontFamily: F.display, fontSize: 24, lineHeight: 28 },
  bandText: { color: c.text, fontFamily: F.display, fontSize: 24 },
}));
