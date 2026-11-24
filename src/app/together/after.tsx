import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import { Button, Label, P, Row, Stamp, Tile } from '@/components/kit';
import { getRun } from '@/db/runs';
import type { Run } from '@/db/types';
import { clock, distNum, unitLabel } from '@/lib/units';
import { useSettings } from '@/store/settings';
import { useTogether } from '@/store/together';
import { F, makeStyles, useTheme } from '@/theme';

/**
 * After a run with a new partner: one shared card, then "Run again sometime?".
 * Only if BOTH say yes are you connected (source = stranger_run). Otherwise nothing is shared.
 */
export default function AfterRun() {
  const s = useStyles();
  const c = useTheme();
  const units = useSettings((st) => st.units);
  const { runId, partner, partnerProgress, room, again, answerAgain, reset } = useTogether();
  const [run, setRun] = useState<Run | null>(null);

  useEffect(() => {
    if (runId) getRun(runId).then(setRun);
  }, [runId]);

  async function done() {
    const id = runId;
    await reset();
    router.dismissTo('/');
    if (id) router.push({ pathname: '/run/[id]', params: { id: String(id) } });
  }

  const myM = run?.distance_m ?? 0;
  const theirM = partnerProgress?.distance_m ?? 0;
  const target = room?.targetM ?? null;

  return (
    <View style={s.root}>
      <Stamp>{target ? `${target / 1000}K WITH ${partner?.name?.toUpperCase() ?? 'A PARTNER'}` : 'RUN TOGETHER'}</Stamp>
      <Row>
        <Tile label={`You ${unitLabel(units)}`} value={distNum(myM, units)} note={run ? clock(run.moving_time_s) : ''} />
        <Tile
          label={`${partner?.name ?? 'Them'} ${unitLabel(units)}`}
          value={distNum(theirM, units)}
          note={partnerProgress ? clock(partnerProgress.elapsed) : ''}
        />
      </Row>

      <View style={s.ask}>
        {again === null ? (
          <>
            <Text style={s.q}>Run again sometime?</Text>
            <P dim style={{ textAlign: 'center' }}>
              If you both say yes, you’ll be connected as running partners. If not, nothing is shared.
            </P>
            <Row>
              <Button title="Not this time" kind="secondary" onPress={() => answerAgain(false)} style={{ flex: 1 }} />
              <Button title="Yes" onPress={() => answerAgain(true)} style={{ flex: 1 }} />
            </Row>
          </>
        ) : again === 'waiting' ? (
          <>
            <ActivityIndicator color={c.accentInk} />
            <Label>Waiting for {partner?.name ?? 'them'}…</Label>
          </>
        ) : again === 'friends' ? (
          <>
            <Text style={s.q}>You’re running partners</Text>
            <P dim style={{ textAlign: 'center' }}>You both said yes. Find {partner?.name} under Run Together next time.</P>
          </>
        ) : (
          <>
            <Text style={s.q}>Maybe next time</Text>
            <P dim style={{ textAlign: 'center' }}>Nothing was shared.</P>
          </>
        )}
      </View>

      <Button title="See my run" kind={again === 'friends' || again === 'no' ? 'primary' : 'ghost'} onPress={done} />
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.bg, padding: 16, gap: 16 },
  ask: { gap: 12, alignItems: 'center', paddingVertical: 12 },
  q: { color: c.accentInk, fontFamily: F.serif, fontSize: 28, textAlign: 'center' },
}));
