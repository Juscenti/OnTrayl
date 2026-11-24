import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';

import { Button, Label, P, Segmented } from '@/components/kit';
import { SheetHeader } from '@/components/sheet-header';
import { listRoutes, setStarred } from '@/db/routes';
import { listRunsOnRoute } from '@/db/runs';
import type { Run, RouteSummary } from '@/db/types';
import { shortDateTime } from '@/lib/time';
import { ensurePermissions } from '@/lib/tracking';
import { clock, dist } from '@/lib/units';
import { useRunStore } from '@/store/run-store';
import { useSettings } from '@/store/settings';
import { F, makeStyles, useTheme } from '@/theme';

type GhostPick = 'best' | 'last' | 'pick';

/** Run Solo sheet (brief §4): free run, or race a saved route against Best / Last / a past run. */
export default function RunSoloSheet() {
  const s = useStyles();
  const c = useTheme();
  const units = useSettings((st) => st.units);
  const params = useLocalSearchParams<{ route?: string }>();
  const [routes, setRoutes] = useState<RouteSummary[]>([]);
  const [routeId, setRouteId] = useState<number | null>(params.route ? Number(params.route) : null);
  const [pick, setPick] = useState<GhostPick>('best');
  const [runsOnRoute, setRunsOnRoute] = useState<Run[]>([]);
  const [pickedRun, setPickedRun] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const start = useRunStore((st) => st.start);

  const load = () => listRoutes().then(setRoutes);
  useEffect(() => {
    load();
  }, []);
  useEffect(() => {
    if (routeId == null) return;
    listRunsOnRoute(routeId).then((r) => {
      setRunsOnRoute(r);
      setPickedRun(r[0]?.id ?? null);
    });
  }, [routeId]);

  const route = routes.find((r) => r.id === routeId) ?? null;
  const ghostRunId =
    route == null ? null : pick === 'best' ? route.best_run_id : pick === 'last' ? route.last_run_id : pickedRun;

  async function go(race: boolean) {
    setBusy(true);
    try {
      const perm = await ensurePermissions();
      if (perm === 'denied') {
        Alert.alert('Location needed', 'Allow location access to record a run.');
        return;
      }
      if (perm === 'foreground-only') {
        Alert.alert('Heads up', 'Location is set to "While using". Tracking may stop when the screen locks. Choose "Always" in Settings to fix this.');
      }
      if (race && route && ghostRunId) {
        // No start line to pick: the race starts wherever the runner joins the route, either way.
        await start({ type: 'solo_race', routeId: route.id, ghostRunId });
      } else {
        await start({ type: 'solo' });
      }
      router.dismissTo('/');
    } catch (e) {
      Alert.alert('Could not start the run', String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView style={s.root} contentContainerStyle={s.content}>
      <SheetHeader eyebrow="How do you want to run?" title="Run solo" />
      <Button title="Free run" subtitle="Just track it" onPress={() => go(false)} busy={busy && !route} style={{ minHeight: 76 }} />

      <View style={{ gap: 4, marginTop: 8 }}>
        <Label>Race a route</Label>
        <P dim>
          Join the route at either end or anywhere along it, going either way. Your ghost starts from that spot, in your direction, as soon as you’re moving. Free runs on a saved route count too, and a
          second similar run saves a new route.
        </P>
      </View>

      {routes.length === 0 ? (
        <P dim>No routes yet. Run the same loop twice, or tap “Save as a route” on a run summary.</P>
      ) : (
        routes.map((r) => {
          const on = r.id === routeId;
          return (
            <Pressable
              key={r.id}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              onPress={() => setRouteId(on ? null : r.id)}
              style={[s.route, on && s.routeOn]}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={s.routeName}>{r.name}</Text>
                <Label>
                  {dist(r.length_m, units)} · best {r.best_s ? clock(r.best_s) : '—'} · {r.run_count}{' '}
                  {r.run_count === 1 ? 'run' : 'runs'}
                </Label>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={r.starred ? `Unstar ${r.name}` : `Star ${r.name}`}
                hitSlop={10}
                onPress={() => setStarred(r.id, !r.starred).then(load)}>
                <Text style={[s.star, { color: r.starred ? c.mustard : c.dim }]}>{r.starred ? '★' : '☆'}</Text>
              </Pressable>
            </Pressable>
          );
        })
      )}

      {route ? (
        <View style={s.ghostBox}>
          <Label>Pick a ghost</Label>
          <Segmented<GhostPick>
            value={pick}
            onChange={setPick}
            options={[
              { value: 'best', label: `Best ${route.best_s ? clock(route.best_s) : ''}` },
              { value: 'last', label: `Last ${route.last_s ? clock(route.last_s) : ''}` },
              { value: 'pick', label: 'Pick a run' },
            ]}
          />
          {pick === 'pick' &&
            runsOnRoute.map((run) => (
              <Pressable
                key={run.id}
                accessibilityRole="radio"
                accessibilityState={{ selected: pickedRun === run.id }}
                onPress={() => setPickedRun(run.id)}
                style={[s.runRow, pickedRun === run.id && s.routeOn]}>
                <Text style={s.runText}>{shortDateTime(run.started_at)}</Text>
                <Text style={s.runTime}>{clock(run.moving_time_s)}</Text>
              </Pressable>
            ))}
          <Button
            title={`Race ${route.name}`}
            subtitle="Join it anywhere, either way"
            onPress={() => go(true)}
            busy={busy}
            disabled={!ghostRunId}
            style={{ minHeight: 76 }}
          />
        </View>
      ) : null}
    </ScrollView>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.bg },
  // Generous padding: paint buttons bleed past their edges and a ScrollView clips its content.
  content: { paddingTop: 30, paddingHorizontal: 26, gap: 12, paddingBottom: 48 },
  route: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 64,
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: c.line,
    backgroundColor: c.panel,
  },
  routeOn: { borderColor: c.accentInk, borderWidth: 1.5, backgroundColor: c.accentSoft },
  routeName: { color: c.accentInk, fontFamily: F.serif, fontSize: 19 },
  star: { fontSize: 26 },
  ghostBox: { gap: 10, marginTop: 6 },
  runRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    minHeight: 48,
    paddingHorizontal: 12,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: c.line,
    backgroundColor: c.panel,
  },
  runText: { color: c.text, fontFamily: F.mono, fontSize: 14 },
  runTime: { color: c.text, fontFamily: F.display, fontSize: 18 },
}));
