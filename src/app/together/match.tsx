import { router } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, Alert, Text, View } from 'react-native';

import { Countdown } from '@/components/countdown';
import { Button, Label, P, Row } from '@/components/kit';
import { useAuth } from '@/lib/auth';
import { pace, paceUnit } from '@/lib/units';
import { useSettings } from '@/store/settings';
import { useTogether } from '@/store/together';
import { F, makeStyles, useTheme } from '@/theme';

/** Stranger matchup: queue → match found (Ready / Skip / Report-block) → synced countdown. */
export default function MatchScreen() {
  const s = useStyles();
  const c = useTheme();
  const units = useSettings((st) => st.units);
  const user = useAuth((a) => a.user);
  const { phase, room, partner, prefs, ready, skip, reportBlock, beginRun, reset } = useTogether();
  const meReady = room?.peers.find((p) => p.id === user?.id)?.ready ?? false;

  useEffect(() => {
    if (phase === 'running') router.dismissTo('/');
  }, [phase]);

  async function cancel() {
    await reset();
    router.back();
  }

  if (phase === 'queue' || !partner || !room) {
    return (
      <View style={[s.root, s.center]}>
        <ActivityIndicator color={c.accentInk} size="large" />
        <Text style={s.big}>Finding a runner</Text>
        <P dim style={{ textAlign: 'center' }}>
          {prefs ? `${prefs.distanceM / 1000}K · ${pace(prefs.paceMin, units)}–${pace(prefs.paceMax, units)} ${paceUnit(units)}` : ''}
        </P>
        <Button title="Cancel" kind="secondary" onPress={cancel} />
      </View>
    );
  }

  return (
    <View style={s.root}>
      <Label style={{ textAlign: 'center' }} color={c.accentInk}>
        Match found · {(room.targetM ?? 0) / 1000}K
      </Label>
      <Text style={s.vs}>You vs {partner.name}</Text>
      <Row style={{ alignItems: 'stretch' }}>
        <View style={[s.card, s.cardYou]}>
          <View style={s.youMark} />
          <Text style={s.cardName}>You</Text>
          <Label>{meReady ? 'Ready' : 'Not ready'}</Label>
        </View>
        <View style={[s.card, s.cardPal]}>
          <View style={s.palMark} />
          <Text style={s.cardName}>{partner.name}</Text>
          <Label>
            {partner.paceSPerM ? `${pace(partner.paceSPerM, units)} ${paceUnit(units)} · ` : ''}
            {room.peers.find((p) => p.id === partner.id)?.ready ? 'Ready' : 'Not ready'}
          </Label>
        </View>
      </Row>
      <P dim style={{ textAlign: 'center' }}>You each run your own route. Only distance and pace are shared.</P>

      {room.startAt ? (
        <Countdown startAt={room.startAt} onZero={beginRun} />
      ) : (
        <>
          <Button title={meReady ? 'Waiting for them…' : "I'm ready"} onPress={ready} disabled={meReady} style={{ minHeight: 72 }} />
          <Row>
            <Button title="Skip this runner" kind="secondary" onPress={skip} style={{ flex: 1 }} />
            <Button
              title="Report / block"
              kind="secondary"
              onPress={() =>
                Alert.alert(`Report ${partner.name}?`, 'They’re blocked and won’t be matched with you again.', [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Report and block', style: 'destructive', onPress: reportBlock },
                ])
              }
              style={{ flex: 1 }}
            />
          </Row>
        </>
      )}
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.bg, padding: 16, gap: 14 },
  center: { alignItems: 'center', justifyContent: 'center' },
  big: { color: c.accentInk, fontFamily: F.serif, fontSize: 28 },
  vs: { color: c.accentInk, fontFamily: F.serif, fontSize: 30, textAlign: 'center' },
  card: { flex: 1, alignItems: 'center', gap: 6, padding: 16, borderRadius: 10, borderWidth: 1.5 },
  cardYou: { borderColor: c.accent, backgroundColor: c.accentSoft },
  cardPal: { borderColor: c.pal, backgroundColor: c.panel },
  youMark: { width: 40, height: 40, borderRadius: 20, backgroundColor: c.accent },
  palMark: { width: 40, height: 40, borderRadius: 6, backgroundColor: c.pal },
  cardName: { color: c.text, fontFamily: F.serif, fontSize: 20 },
}));
