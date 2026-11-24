import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { Button, H, Label, P, Panel, Row, Stamp, Tile, useInputStyle } from '@/components/kit';
import { MAP_STYLE, RouteLine } from '@/components/map-layers';
import { Camera, MapView } from '@/components/mapbox';
import { PinRow } from '@/components/pin-row';
import { MarginNote } from '@/components/scrapbook';
import { listPinsForRun } from '@/db/pins';
import { createRoute, getRoute, refreshRouteStats, setStarred } from '@/db/routes';
import { deleteRun, getPoints, getRun, listRuns, setRunRoute } from '@/db/runs';
import type { Pin, Route, Run } from '@/db/types';
import { bounds, splits, type TrackPoint } from '@/lib/geo';
import { makeRaceGhost, raceGhostFor } from '@/lib/ghost';
import { shapeOf, simplify } from '@/lib/route-match';
import { shortDateTime } from '@/lib/time';
import { summaryNotes } from '@/lib/margin-notes';
import { clock, dist, distNum, pace, paceUnit, unitLabel, unitMetres } from '@/lib/units';
import { weatherLine } from '@/lib/weather';
import { useSettings } from '@/store/settings';
import { F, makeStyles, useTheme } from '@/theme';

/** Run summary (brief §4 / research p.10): instant result, stats, splits vs ghost, pins, route. */
export default function RunSummary() {
  const { id, how } = useLocalSearchParams<{ id: string; how?: string }>();
  const runId = Number(id);
  const s = useStyles();
  const c = useTheme();
  const input = useInputStyle();
  const units = useSettings((st) => st.units);
  const [run, setRun] = useState<Run | null>(null);
  const [points, setPoints] = useState<TrackPoint[]>([]);
  const [ghostPts, setGhostPts] = useState<TrackPoint[]>([]);
  const [ghostRun, setGhostRun] = useState<Run | null>(null);
  const [route, setRoute] = useState<Route | null>(null);
  const [pins, setPins] = useState<Pin[]>([]);
  const [longest, setLongest] = useState(false);
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState('');

  const load = useCallback(async () => {
    const r = await getRun(runId);
    setRun(r);
    setPoints(await getPoints(runId));
    setPins(await listPinsForRun(runId));
    const all = await listRuns();
    setLongest(!!r && all.length > 2 && all.every((x) => x.id === r.id || x.distance_m < r.distance_m));
    if (r?.ghost_run_id) {
      setGhostRun(await getRun(r.ghost_run_id));
      setGhostPts(await getPoints(r.ghost_run_id));
    }
    setRoute(r?.route_id ? await getRoute(r.route_id) : null);
  }, [runId]);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const every = unitMetres(units);
  const raceMine = useMemo(
    () => (run ? (makeRaceGhost(run.id, points, run.race_offset_ms)?.points ?? points) : points),
    [run, points],
  );
  // The ghost as raced: its own line trimmed, then reversed / started part-way like this run.
  const raceGhost = useMemo(
    () =>
      ghostRun && run
        ? (raceGhostFor(ghostRun.id, ghostPts, ghostRun.race_offset_ms, run.race_dir, run.race_from_m)?.points ?? [])
        : [],
    [ghostRun, ghostPts, run],
  );
  const mySplits = useMemo(() => splits(raceMine, every), [raceMine, every]);
  const ghostSplits = useMemo(() => splits(raceGhost, every), [raceGhost, every]);
  const bestSplit = mySplits.length ? Math.min(...mySplits.map((x) => x.ms)) : null;
  const gain = useMemo(() => elevationGain(points), [points]);
  const box = bounds(points);
  // Cumulative gap per split (+ = ahead of the ghost).
  const cumGaps = useMemo(
    () =>
      mySplits.reduce<{ out: (number | null)[]; sum: number }>(
        (acc, sp, i) => {
          const g = ghostSplits[i];
          if (!g) return { out: [...acc.out, null], sum: acc.sum };
          const sum = acc.sum + (g.ms - sp.ms) / 1000;
          return { out: [...acc.out, sum], sum };
        },
        { out: [], sum: 0 },
      ).out,
    [mySplits, ghostSplits],
  );

  if (!run) {
    return (
      <View style={s.root}>
        <P dim>Loading…</P>
      </View>
    );
  }

  const vs = run.result ? parseFloat(run.result.replace('−', '-')) : null;
  const bestIdx = bestSplit != null ? mySplits.findIndex((x) => x.ms === bestSplit) : -1;
  const notes = summaryNotes({
    newBest: route?.best_run_id === run.id && (route?.run_count ?? 0) > 1,
    vsGhost: vs,
    splitCount: mySplits.length,
    longestRun: longest,
    weatherC: run.weather_c,
    weatherCode: run.weather_code,
    units,
  });
  const wLine =
    run.weather_c != null && run.weather_code != null
      ? weatherLine({ tempC: run.weather_c, code: run.weather_code, at: 0 }, units)
      : null;

  async function saveRoute() {
    const shape = shapeOf(points);
    if (!shape || !run) return;
    const rid = await createRoute({
      name: name.trim() || `Route · ${new Date(run.started_at).toLocaleDateString()}`,
      path: simplify(points),
      lengthM: shape.lengthM,
    });
    await setRunRoute(run.id, rid);
    await refreshRouteStats(rid);
    setNaming(false);
    load();
  }

  function remove() {
    if (!run) return;
    Alert.alert('Delete this run?', 'This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await deleteRun(run.id);
          if (run.route_id) await refreshRouteStats(run.route_id);
          router.back();
        },
      },
    ]);
  }

  return (
    <ScrollView style={s.root} contentContainerStyle={s.content}>
      <Stack.Screen options={{ title: shortDateTime(run.started_at) }} />

      {/* Instant result (rule 11), with a margin scribble when it's worth one */}
      <View>
        {vs != null ? (
          <Stamp color={vs >= 0 ? c.ahead : c.behind} style={{ marginVertical: 4 }}>
            {vs >= 0 ? 'GHOST BEATEN' : 'GHOST WON'} BY {Math.abs(Math.round(vs))}S
          </Stamp>
        ) : null}
        {notes.result ? (
          <MarginNote
            text={notes.result}
            arrow={vs != null ? 'left' : 'none'}
            angle={-6}
            style={vs != null ? { position: 'absolute', right: 0, top: -12 } : { alignSelf: 'flex-start' }}
          />
        ) : null}
      </View>
      {wLine ? <Label>{wLine}</Label> : null}
      {run.ghost_run_id && (run.race_dir === 'reverse' || run.race_from_m > 0) ? (
        <Label>
          Raced {run.race_dir === 'reverse' ? 'backwards' : ''}
          {run.race_dir === 'reverse' && run.race_from_m > 0 ? ', ' : ''}
          {run.race_from_m > 0 ? 'from part-way · part-way races don’t set the route best' : ''}
        </Label>
      ) : null}
      {how === 'created' && route ? <Label color={c.accentInk}>New route saved: {route.name}</Label> : null}
      {how === 'matched' && route ? <Label color={c.accentInk}>Matched your route {route.name}</Label> : null}
      {route?.best_run_id === run.id && route.run_count > 1 ? <Label color={c.ahead}>New best on {route.name}</Label> : null}

      <View style={s.mapWrap}>
        {notes.weather ? (
          <MarginNote text={notes.weather} arrow="down-right" angle={5} style={{ position: 'absolute', right: 6, top: -16, zIndex: 5 }} />
        ) : null}
        <View style={s.map}>
          <MapView
            style={{ flex: 1 }}
            styleURL={MAP_STYLE}
            scaleBarEnabled={false}
            logoPosition={{ bottom: 6, right: 6 }}
            attributionPosition={{ bottom: 6, left: 6 }}>
            {box && (
              <Camera
                bounds={{ ...box }}
                padding={{ paddingTop: 40, paddingBottom: 40, paddingLeft: 40, paddingRight: 40 }}
                animationDuration={0}
              />
            )}
            <RouteLine id="ghost" points={raceGhost} color={c.ghost} width={4} opacity={0.8} dashed />
            <RouteLine id="run" points={points} color={c.accent} />
          </MapView>
          {points.length < 2 && (
            <View style={s.mapEmpty}>
              <P dim>Not enough GPS points to draw this run.</P>
            </View>
          )}
        </View>
      </View>

      <View style={s.grid}>
        <Tile label={unitLabel(units)} value={distNum(run.distance_m, units)} />
        <Tile label="Moving" value={clock(run.moving_time_s)} />
        <Tile label={`Pace ${paceUnit(units)}`} value={pace(run.distance_m ? run.moving_time_s / run.distance_m : null, units)} />
      </View>
      <View style={s.grid}>
        <Tile label={`Best ${unitLabel(units)}`} value={bestSplit != null ? clock(bestSplit / 1000) : '—'} />
        <Tile label="Climb" value={gain != null ? `${Math.round(gain)} m` : '—'} />
        <Tile label="Elapsed" value={clock(run.elapsed_time_s)} />
      </View>

      <Panel>
        <H>Splits</H>
        {mySplits.length === 0 ? (
          <P dim>Splits appear once a run passes 1 {unitLabel(units)}.</P>
        ) : (
          <>
            <View style={s.split}>
              <Label style={s.colKm}>{unitLabel(units)}</Label>
              <Label style={s.col}>You</Label>
              {ghostSplits.length > 0 && <Label style={s.col}>Ghost</Label>}
              {ghostSplits.length > 0 && <Label style={s.colGap}>Gap</Label>}
            </View>
            {mySplits.map((sp, i) => {
              const g = ghostSplits[i];
              const cum = cumGaps[i];
              return (
                <View key={sp.km} style={[s.split, s.splitRow]}>
                  {i === bestIdx && notes.bestSplit ? (
                    <MarginNote
                      text={notes.bestSplit}
                      arrow="left"
                      angle={-3}
                      style={{ position: 'absolute', left: 104, top: -8, zIndex: 2 }}
                    />
                  ) : null}
                  <Text style={[s.cell, s.colKm, { color: c.dim }]}>{sp.km}</Text>
                  <Text style={[s.cell, s.col]}>{clock(sp.ms / 1000)}</Text>
                  {ghostSplits.length > 0 && (
                    <Text style={[s.cell, s.col, { color: c.ghost }]}>{g ? clock(g.ms / 1000) : ''}</Text>
                  )}
                  {ghostSplits.length > 0 && (
                    <Text style={[s.cell, s.colGap, cum != null ? { color: cum >= 0 ? c.ahead : c.behind } : null]}>
                      {cum != null ? `${cum >= 0 ? '+' : '−'}${Math.abs(Math.round(cum))}s` : ''}
                    </Text>
                  )}
                </View>
              );
            })}
            {ghostSplits.length > 0 && <Label>Gap is cumulative. + means ahead of the ghost.</Label>}
          </>
        )}
      </Panel>

      <Panel>
        <H>Pins on this run</H>
        {pins.length === 0 ? <P dim>Nothing dropped on this run.</P> : pins.map((p) => <PinRow key={p.id} pin={p} clipped />)}
      </Panel>

      <Panel>
        {route ? (
          <>
            <Row>
              <View style={{ flex: 1 }}>
                <H>{route.name}</H>
                <Label>
                  {dist(route.length_m, units)} · {route.run_count} {route.run_count === 1 ? 'run' : 'runs'}
                </Label>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={route.starred ? 'Unstar route' : 'Star route'}
                hitSlop={10}
                onPress={() => setStarred(route.id, !route.starred).then(load)}>
                <Text style={{ fontSize: 28, color: route.starred ? c.mustard : c.dim }}>{route.starred ? '★' : '☆'}</Text>
              </Pressable>
            </Row>
            <Button
              title="Race this route"
              kind="ghost"
              onPress={() => router.push({ pathname: '/run-solo', params: { route: String(route.id) } })}
            />
          </>
        ) : naming ? (
          <>
            <H>Name this route</H>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="e.g. Riverside Loop"
              placeholderTextColor={c.dim}
              style={input.input}
              autoFocus
              accessibilityLabel="Route name"
              onSubmitEditing={saveRoute}
            />
            <Row>
              <Button title="Cancel" kind="secondary" onPress={() => setNaming(false)} style={{ flex: 1 }} />
              <Button title="Save" onPress={saveRoute} style={{ flex: 1 }} />
            </Row>
          </>
        ) : (
          <>
            <P dim>Save this run as a route to race it as a ghost. Run it again and it saves itself.</P>
            <Button title="Save as a route" onPress={() => setNaming(true)} disabled={points.length < 2} />
          </>
        )}
      </Panel>

      <Label style={{ textAlign: 'center' }}>Start and end are trimmed by your privacy zones before anything is shared.</Label>
      <Button title="Delete run" kind="secondary" onPress={remove} />
    </ScrollView>
  );
}

/** Total climb in metres, ignoring sub-2 m GPS altitude jitter. Null without altitude data. */
function elevationGain(points: TrackPoint[]) {
  const alts = points.map((p) => p.alt).filter((a): a is number => a != null);
  if (alts.length < 2) return null;
  let gain = 0;
  let base = alts[0];
  for (const a of alts) {
    if (a - base > 2) {
      gain += a - base;
      base = a;
    } else if (base - a > 2) base = a;
  }
  return gain;
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.bg },
  content: { padding: 16, gap: 12, paddingBottom: 40 },
  mapWrap: { marginTop: 4 },
  map: { height: 240, borderRadius: 10, overflow: 'hidden', backgroundColor: c.panelHi, borderWidth: 1, borderColor: c.line },
  mapEmpty: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', padding: 24 },
  grid: { flexDirection: 'row', gap: 8 },
  split: { flexDirection: 'row', alignItems: 'center', minHeight: 30 },
  splitRow: { borderTopWidth: 1, borderTopColor: c.line },
  cell: { color: c.text, fontFamily: F.mono, fontSize: 15, fontVariant: ['tabular-nums'] },
  colKm: { width: 44 },
  col: { flex: 1 },
  colGap: { width: 64, textAlign: 'right' },
}));
