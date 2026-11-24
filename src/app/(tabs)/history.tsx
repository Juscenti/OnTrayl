import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, C, F, Label, P, Segmented, Ticket, Title } from '@/components/kit';
import { deleteRoute, listRoutes, listRuns, type Route, type Run } from '@/lib/db';
import { formatDate, formatDistance, formatDuration, formatPace } from '@/lib/geo';
import { useRunStore } from '@/store/run-store';

type RunRow = Run & { route_name: string | null };

export default function HistoryScreen() {
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<'runs' | 'routes'>('runs');
  const [runs, setRuns] = useState<RunRow[]>([]);
  const [routes, setRoutes] = useState<Route[]>([]);
  const running = useRunStore((s) => s.run != null);

  const load = useCallback(() => {
    listRuns().then(setRuns);
    listRoutes().then(setRoutes);
  }, []);
  useFocusEffect(load);

  async function race(r: Route) {
    if (running) {
      Alert.alert('Run in progress', 'Finish your current run first.');
      return;
    }
    await useRunStore.getState().start({ routeId: r.id, ghostRunId: r.best_run_id });
    router.navigate('/');
  }

  function removeRoute(r: Route) {
    Alert.alert(`Delete "${r.name}"?`, 'Your runs stay in history.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => deleteRoute(r.id).then(load) },
    ]);
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top + 12 }]}>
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
          contentContainerStyle={styles.list}
          ListEmptyComponent={<P dim>No runs yet. Head to the Run tab and tap Start run.</P>}
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push({ pathname: '/run/[id]', params: { id: String(item.id) } })}
              style={({ pressed }) => pressed && { opacity: 0.7 }}>
              <Ticket serial={item.id}>
                <Label>{formatDate(item.started_at)}</Label>
                <View style={styles.statLine}>
                  <Text style={styles.big}>{(item.distance_m / 1000).toFixed(2)}</Text>
                  <Text style={styles.unit}>km</Text>
                  <Text style={[styles.big, styles.right]}>{formatDuration(item.moving_ms)}</Text>
                </View>
                <Label>
                  {formatPace(item.moving_ms, item.distance_m)} /km
                  {item.route_name ? ` · ${item.route_name}` : ''}
                </Label>
                {item.ghost_run_id ? <Label color={C.accent}>Ghost race</Label> : null}
              </Ticket>
            </Pressable>
          )}
        />
      ) : (
        <FlatList
          data={routes}
          keyExtractor={(r) => String(r.id)}
          contentContainerStyle={styles.list}
          ListEmptyComponent={<P dim>No saved routes. Open a run and tap “Save as route”.</P>}
          renderItem={({ item }) => (
            <Ticket serial={item.id}>
              <Text style={styles.routeName}>{item.name}</Text>
              <Label>
                {formatDistance(item.distance_m)} · PB {item.best_ms ? formatDuration(item.best_ms) : '–'} · {item.runs}{' '}
                {item.runs === 1 ? 'run' : 'runs'}
              </Label>
              <View style={styles.actions}>
                <Button title="Race PB ghost" kind="ghost" onPress={() => race(item)} style={{ flex: 1 }} />
                <Button title="Delete" kind="secondary" onPress={() => removeRoute(item)} />
              </View>
            </Ticket>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg, paddingHorizontal: 16, gap: 14 },
  list: { gap: 10, paddingBottom: 24 },
  statLine: { flexDirection: 'row', alignItems: 'baseline', gap: 4 },
  big: { color: C.text, fontFamily: F.display, fontSize: 28, lineHeight: 36, fontVariant: ['tabular-nums'] },
  unit: { color: C.dim, fontFamily: F.mono, fontSize: 13 },
  right: { marginLeft: 'auto' },
  routeName: { color: C.accent, fontFamily: F.serif, fontSize: 20 },
  actions: { flexDirection: 'row', gap: 8, marginTop: 8 },
});
