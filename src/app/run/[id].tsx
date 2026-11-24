import { Camera, MapView } from '@/components/mapbox';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button, C, F, H, inputStyle, Label, P, Panel, Row, Stamp, Stat } from '@/components/kit';
import { MAP_STYLE, RouteLine } from '@/components/map-layers';
import { deleteRun, getPoints, getRun, listRoutes, saveRoute, type Route, type Run } from '@/lib/db';
import {
  bounds,
  formatDate,
  formatDuration,
  formatPace,
  splits,
  type TrackPoint,
} from '@/lib/geo';
import { useRunStore } from '@/store/run-store';

export default function RunDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const runId = Number(id);
  const [run, setRun] = useState<Run | null>(null);
  const [points, setPoints] = useState<TrackPoint[]>([]);
  const [ghostPoints, setGhostPoints] = useState<TrackPoint[]>([]);
  const [route, setRoute] = useState<Route | null>(null);
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState('');

  useEffect(() => {
    (async () => {
      const r = await getRun(runId);
      setRun(r);
      setPoints(await getPoints(runId));
      if (r?.ghost_run_id) setGhostPoints(await getPoints(r.ghost_run_id));
      if (r?.route_id) setRoute((await listRoutes()).find((x) => x.id === r.route_id) ?? null);
    })();
  }, [runId]);

  const mySplits = useMemo(() => splits(points), [points]);
  const ghostSplits = useMemo(() => splits(ghostPoints), [ghostPoints]);
  const box = bounds(points);

  if (!run) {
    return (
      <View style={styles.container}>
        <P dim>Loading…</P>
      </View>
    );
  }

  async function onSaveRoute() {
    const n = name.trim() || `Route ${new Date(run!.started_at).toLocaleDateString()}`;
    await saveRoute(run!.id, n);
    setRoute((await listRoutes()).find((x) => x.source_run_id === run!.id) ?? null);
    setRun(await getRun(run!.id));
    setNaming(false);
  }

  async function raceAgain() {
    if (!route) return;
    if (useRunStore.getState().run) {
      Alert.alert('Run in progress', 'Finish your current run first.');
      return;
    }
    await useRunStore.getState().start({ routeId: route.id, ghostRunId: route.best_run_id });
    router.navigate('/');
  }

  function remove() {
    Alert.alert('Delete this run?', 'This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await deleteRun(run!.id);
          router.back();
        },
      },
    ]);
  }

  const ghostTotal = ghostPoints.length ? ghostPoints[ghostPoints.length - 1].elapsedMs : null;

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ gap: 14, paddingBottom: 40 }}>
      <Stack.Screen options={{ title: formatDate(run.started_at) }} />
      <View style={styles.map}>
        <MapView style={StyleSheet.absoluteFill} styleURL={MAP_STYLE} scaleBarEnabled={false} logoPosition={{ bottom: 6, right: 6 }} attributionPosition={{ bottom: 6, left: 6 }}>
          {box && (
            <Camera
              bounds={{ ...box }}
              padding={{ paddingTop: 40, paddingBottom: 40, paddingLeft: 40, paddingRight: 40 }}
              animationDuration={0}
            />
          )}
          <RouteLine id="ghost" points={ghostPoints} color={C.ghost} width={4} opacity={0.8} dashed />
          <RouteLine id="run" points={points} />
        </MapView>
        {points.length < 2 && (
          <View style={styles.mapEmpty}>
            <P dim>Not enough GPS points were recorded to draw this run.</P>
          </View>
        )}
      </View>

      {ghostTotal != null && (
        <Stamp color={run.moving_ms <= ghostTotal ? C.ahead : C.behind} style={{ marginVertical: 6 }}>
          {run.moving_ms <= ghostTotal ? 'GHOST BEATEN' : 'GHOST WINS'} BY{' '}
          {formatDuration(Math.abs(ghostTotal - run.moving_ms))}
        </Stamp>
      )}

      <Panel>
        <Row>
          <Stat label="Km" value={(run.distance_m / 1000).toFixed(2)} />
          <Stat label="Moving time" value={formatDuration(run.moving_ms)} />
          <Stat label="Pace /km" value={formatPace(run.moving_ms, run.distance_m)} />
        </Row>
      </Panel>

      <Panel>
        <H>Splits</H>
        {mySplits.length === 0 ? (
          <P dim>Splits appear once a run passes 1 km.</P>
        ) : (
          <>
            <View style={styles.split}>
              <Label style={styles.colKm}>Km</Label>
              <Label style={styles.col}>You</Label>
              {ghostSplits.length > 0 && <Label style={styles.col}>Ghost</Label>}
              {ghostSplits.length > 0 && <Label style={styles.colGap}>Gap</Label>}
            </View>
            {mySplits.map((s, i) => {
              const g = ghostSplits[i];
              const delta = g ? (s.ms - g.ms) / 1000 : null;
              return (
                <View key={s.km} style={[styles.split, styles.splitRow]}>
                  <Text style={[styles.cell, styles.colKm, { color: C.dim }]}>{s.km}</Text>
                  <Text style={[styles.cell, styles.col]}>{formatDuration(s.ms)}</Text>
                  {ghostSplits.length > 0 && (
                    <Text style={[styles.cell, styles.col, { color: C.ghost }]}>{g ? formatDuration(g.ms) : ''}</Text>
                  )}
                  {ghostSplits.length > 0 && (
                    <Text
                      style={[
                        styles.cell,
                        styles.colGap,
                        delta == null ? null : { color: delta <= 0 ? C.ahead : C.behind },
                      ]}>
                      {delta == null ? '' : `${delta <= 0 ? '+' : '−'}${Math.abs(Math.round(delta))}s`}
                    </Text>
                  )}
                </View>
              );
            })}
          </>
        )}
        {ghostSplits.length > 0 && <Label>+ means you were faster than your ghost on that km</Label>}
      </Panel>

      <Panel>
        {route ? (
          <>
            <H>{route.name}</H>
            <P dim>
              Best {route.best_ms ? formatDuration(route.best_ms) : '–'} over {route.runs}{' '}
              {route.runs === 1 ? 'run' : 'runs'}.
            </P>
            <Button title="Race your PB ghost" kind="ghost" onPress={raceAgain} />
          </>
        ) : naming ? (
          <>
            <H>Name this route</H>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="e.g. River loop"
              placeholderTextColor={C.dim}
              style={styles.input}
              autoFocus
              accessibilityLabel="Route name"
              onSubmitEditing={onSaveRoute}
            />
            <Row>
              <Button title="Cancel" kind="secondary" onPress={() => setNaming(false)} style={{ flex: 1 }} />
              <Button title="Save" onPress={onSaveRoute} style={{ flex: 1 }} />
            </Row>
          </>
        ) : (
          <>
            <P dim>Save this run as a route to race it as a ghost next time.</P>
            <Button title="Save as route" onPress={() => setNaming(true)} disabled={points.length < 2} />
          </>
        )}
      </Panel>

      <Button title="Delete run" kind="secondary" onPress={remove} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg, padding: 16 },
  map: {
    height: 280,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: C.panelHi,
    borderWidth: 1,
    borderColor: C.line,
  },
  mapEmpty: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', padding: 24 },
  split: { flexDirection: 'row', alignItems: 'center', minHeight: 30 },
  splitRow: { borderTopWidth: 1, borderTopColor: C.line },
  cell: { color: C.text, fontFamily: F.mono, fontSize: 15, fontVariant: ['tabular-nums'] },
  colKm: { width: 44 },
  col: { flex: 1 },
  colGap: { width: 64, textAlign: 'right' },
  input: inputStyle,
});
