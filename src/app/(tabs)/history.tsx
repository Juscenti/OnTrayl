import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, FlatList, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Label, P, Segmented, Ticket, Title } from '@/components/kit';
import { useTabBarSpace } from '@/hooks/use-tab-bar-space';
import { deleteRoute, listRoutes, setStarred } from '@/db/routes';
import { listRuns } from '@/db/runs';
import type { RouteSummary, RunType, RunWithRoute } from '@/db/types';
import { shortDateTime } from '@/lib/time';
import { clock, dist, distNum, pace, paceUnit, unitLabel } from '@/lib/units';
import { useSettings } from '@/store/settings';
import { F, makeStyles, useTheme } from '@/theme';

const TYPE_LABEL: Record<RunType, string> = {
  solo: 'Solo',
  solo_race: 'Ghost race',
  together_friend: 'With a friend',
  together_stranger: 'New partner',
};

/** Run log: every run as a ticket, and saved routes (starred first). */
export default function HistoryScreen() {
  const insets = useSafeAreaInsets();
  const tabSpace = useTabBarSpace();
  const s = useStyles();
  const c = useTheme();
  const units = useSettings((st) => st.units);
  const [tab, setTab] = useState<'runs' | 'routes'>('runs');
  const [runs, setRuns] = useState<RunWithRoute[]>([]);
  const [routes, setRoutes] = useState<RouteSummary[]>([]);

  const load = useCallback(() => {
    listRuns().then(setRuns);
    listRoutes().then(setRoutes);
  }, []);
  useFocusEffect(load);

  function removeRoute(r: RouteSummary) {
    Alert.alert(`Delete "${r.name}"?`, 'Your runs stay in the log.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => deleteRoute(r.id).then(load) },
    ]);
  }

  return (
    <View style={[s.root, { paddingTop: insets.top + 12 }]}>
      <Title eyebrow="Every run writes a longer story">Run log</Title>
      <Segmented
        value={tab}
        onChange={setTab}
        options={[
          { value: 'runs', label: `Runs (${runs.length})` },
          { value: 'routes', label: `Routes (${routes.length})` },
        ]}
      />
      {tab === 'runs' ? (
        <FlatList
          data={runs}
          keyExtractor={(r) => String(r.id)}
          contentContainerStyle={[s.list, { paddingBottom: tabSpace }]}
          ListEmptyComponent={<P dim>No runs yet. Tap Run Solo on the Run tab.</P>}
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push({ pathname: '/run/[id]', params: { id: String(item.id) } })}
              style={({ pressed }) => pressed && { opacity: 0.7 }}>
              <Ticket serial={item.id}>
                <View style={s.topLine}>
                  <Label>{TYPE_LABEL[item.type]}</Label>
                  <Label>{shortDateTime(item.started_at)}</Label>
                </View>
                {item.route_name || item.partner_name ? (
                  <Text style={s.name}>{item.partner_name ? `with ${item.partner_name}` : item.route_name}</Text>
                ) : null}
                <View style={s.statLine}>
                  <Text style={s.big}>{distNum(item.distance_m, units)}</Text>
                  <Text style={s.unit}>{unitLabel(units)}</Text>
                  <Text style={[s.big, s.right]}>{clock(item.moving_time_s)}</Text>
                </View>
                <Label>
                  {pace(item.distance_m ? item.moving_time_s / item.distance_m : null, units)} {paceUnit(units)}
                  {item.result ? ` · ${item.result} vs ghost` : ''}
                </Label>
              </Ticket>
            </Pressable>
          )}
        />
      ) : (
        <FlatList
          data={routes}
          keyExtractor={(r) => String(r.id)}
          contentContainerStyle={[s.list, { paddingBottom: tabSpace }]}
          ListEmptyComponent={
            <P dim>No saved routes. Run the same loop twice, or open a run and tap “Save as a route”.</P>
          }
          renderItem={({ item }) => (
            <Ticket serial={item.id}>
              <View style={s.topLine}>
                <Text style={s.name}>{item.name}</Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={item.starred ? `Unstar ${item.name}` : `Star ${item.name}`}
                  hitSlop={10}
                  onPress={() => setStarred(item.id, !item.starred).then(load)}>
                  <Text style={{ fontSize: 24, color: item.starred ? c.mustard : c.dim }}>{item.starred ? '★' : '☆'}</Text>
                </Pressable>
              </View>
              <Label>
                {dist(item.length_m, units)} · best {item.best_s ? clock(item.best_s) : '—'} · {item.run_count}{' '}
                {item.run_count === 1 ? 'run' : 'runs'}
              </Label>
              <View style={s.actions}>
                <Button
                  title="Race best ghost"
                  kind="ghost"
                  onPress={() => router.push({ pathname: '/run-solo', params: { route: String(item.id) } })}
                  style={{ flex: 1 }}
                />
                <Button title="Delete" kind="secondary" onPress={() => removeRoute(item)} />
              </View>
            </Ticket>
          )}
        />
      )}
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.bg, paddingHorizontal: 16, gap: 14 },
  list: { gap: 10, paddingBottom: 24 },
  topLine: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  name: { color: c.accentInk, fontFamily: F.serif, fontSize: 19, flexShrink: 1 },
  statLine: { flexDirection: 'row', alignItems: 'baseline', gap: 4 },
  big: { color: c.text, fontFamily: F.display, fontSize: 28, lineHeight: 36, fontVariant: ['tabular-nums'] },
  unit: { color: c.dim, fontFamily: F.mono, fontSize: 13 },
  right: { marginLeft: 'auto' },
  actions: { flexDirection: 'row', gap: 8, marginTop: 8 },
}));
