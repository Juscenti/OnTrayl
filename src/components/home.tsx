import * as Location from 'expo-location';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { listRoutes, listRuns, type Route, type Run } from '@/lib/db';
import { formatDistance, formatDuration, haversine, type LatLng } from '@/lib/geo';
import { useSoundmarks } from '@/lib/soundmarks';
import { GOAL_OPTIONS, getWeeklyGoalKm, relativeTime, setWeeklyGoalKm, streak, thisWeek } from '@/lib/stats-legacy';
import { ensurePermissions } from '@/lib/tracking';
import { useRunStore } from '@/store/run-store';

import { C, F, Label, Segmented, Ticket } from './kit';

type Mode = 'ghost' | 'soundmark' | 'pals';
type RunRow = Run & { route_name: string | null };
type Note = { key: string; text: string; when?: number; serial: number; onPress?: () => void };

/**
 * Run tab home, merged from the three design concepts:
 * date line + "Today" (V2/V3), half-filled weekly goal circle (V1), streak with tally marks (V1/V3),
 * notification tickets (V1/V3), Ghost/Soundmark/Pals switcher (V2), START stamp (V1), status strip (V3).
 */
export function Home() {
  const insets = useSafeAreaInsets();
  const [runs, setRuns] = useState<RunRow[]>([]);
  const [routes, setRoutes] = useState<Route[]>([]);
  const [here, setHere] = useState<LatLng | null>(null);
  const [gps, setGps] = useState<'ready' | 'off' | 'unknown'>('unknown');
  const [goal, setGoal] = useState(getWeeklyGoalKm);
  const [mode, setMode] = useState<Mode>('soundmark');
  const [routeId, setRouteId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const soundmarks = useSoundmarks((s) => s.items);
  const start = useRunStore((s) => s.start);

  useFocusEffect(
    useCallback(() => {
      listRuns().then((r) => setRuns(r as RunRow[]));
      listRoutes().then((r) => {
        setRoutes(r);
        setRouteId((id) => id ?? r[0]?.id ?? null);
      });
      useSoundmarks.getState().refresh();
      Location.getForegroundPermissionsAsync().then(async ({ status }) => {
        setGps(status === 'granted' ? 'ready' : 'off');
        if (status !== 'granted') return;
        const l = await Location.getLastKnownPositionAsync();
        if (l) setHere({ lat: l.coords.latitude, lng: l.coords.longitude });
      });
    }, []),
  );

  const week = useMemo(() => thisWeek(runs), [runs]);
  const st = useMemo(() => streak(runs), [runs]);
  const notes = useMemo(
    () => buildNotes(runs, routes, soundmarks, here, (id) => {
      setMode('ghost');
      setRouteId(id);
    }),
    [runs, routes, soundmarks, here],
  );

  function pickGoal() {
    Alert.alert('Weekly goal', 'How far do you want to run each week?', [
      ...GOAL_OPTIONS.map((km) => ({
        text: `${km} km`,
        onPress: () => {
          setWeeklyGoalKm(km);
          setGoal(km);
        },
      })),
      { text: 'Cancel', style: 'cancel' as const },
    ]);
  }

  const route = routes.find((r) => r.id === routeId) ?? null;
  const canStart = mode === 'soundmark' || (mode === 'ghost' && route != null);

  async function begin() {
    setBusy(true);
    try {
      const perm = await ensurePermissions();
      if (perm === 'denied') {
        Alert.alert('Location needed', 'Allow location access to record a run.');
        return;
      }
      if (perm === 'foreground-only') {
        Alert.alert(
          'Keep the screen on',
          'Background location is off, so tracking may stop when the screen locks. Set location to "Allow all the time" in Settings to fix this.',
        );
      }
      if (mode === 'ghost' && route) await start({ routeId: route.id, ghostRunId: route.best_run_id });
      else await start();
    } catch (e) {
      Alert.alert('Could not start the run', String(e));
    } finally {
      setBusy(false);
    }
  }

  const pct = Math.min(1, week.km / goal);

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + 10 }]}
      showsVerticalScrollIndicator={false}>
      {/* Header */}
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Label>{dateLine()}</Label>
          <Text style={styles.today}>Today</Text>
          <Text style={styles.tagline}>{st.ranToday ? 'Nice work. Go again?' : 'Let’s get after it.'}</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Settings"
          onPress={() => router.navigate('/profile')}
          hitSlop={12}
          style={styles.gear}>
          <Text style={styles.gearText}>⚙</Text>
        </Pressable>
      </View>
      <View style={styles.rule} />

      {/* Weekly goal: the half-tone circle from V1, filling up like a glass */}
      <Label style={styles.center}>Weekly goal</Label>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Weekly goal: ${week.km.toFixed(1)} of ${goal} kilometres. Tap to change.`}
        onPress={pickGoal}
        style={styles.goalWrap}>
        <View style={styles.goal}>
          <View style={[styles.goalFill, { height: `${Math.max(4, pct * 100)}%` }]} />
          <Text style={styles.goalNum}>{week.km.toFixed(1)}</Text>
          <Text style={styles.goalOf}>of {goal} km</Text>
        </View>
      </Pressable>
      <Label style={styles.center}>
        {week.runs} {week.runs === 1 ? 'run' : 'runs'} · {formatDuration(week.ms)} this week
      </Label>

      {/* Streak: big count with a brick side bar (V3) and tally marks (V1) */}
      <Label style={{ marginTop: 18 }}>Streak</Label>
      <View style={styles.streak}>
        <Text style={styles.streakNum}>{st.current}</Text>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={styles.streakUnit}>{st.current === 1 ? 'DAY' : 'DAYS'}{'\n'}IN A ROW</Text>
          <Tally n={st.current} />
        </View>
        <Text style={styles.streakBest}>Best{'\n'}{st.best} {st.best === 1 ? 'day' : 'days'}</Text>
      </View>

      {/* Notifications as tickets */}
      <Label style={{ marginTop: 18 }}>Notifications</Label>
      <View style={{ gap: 8 }}>
        {notes.map((n) => (
          <Pressable
            key={n.key}
            accessibilityRole={n.onPress ? 'button' : undefined}
            onPress={n.onPress}
            disabled={!n.onPress}
            style={({ pressed }) => pressed && { opacity: 0.7 }}>
            <Ticket serial={n.serial}>
              <View style={styles.noteRow}>
                <Text style={styles.noteText}>{n.text}</Text>
                {n.when ? <Text style={styles.noteWhen}>{relativeTime(n.when)}</Text> : null}
              </View>
            </Ticket>
          </Pressable>
        ))}
      </View>

      {/* Mode switcher (V2) */}
      <View style={{ marginTop: 22 }}>
        <Segmented
          value={mode}
          onChange={setMode}
          options={[
            { value: 'ghost', label: 'Ghost' },
            { value: 'soundmark', label: 'Soundmark' },
            { value: 'pals', label: 'Pals' },
          ]}
        />
      </View>
      <ModeBody mode={mode} routes={routes} routeId={routeId} onPick={setRouteId} nearby={nearbyCount(soundmarks, here)} />

      {/* START stamp (V1) */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={mode === 'ghost' && route ? `Start a race against your ${route.name} ghost` : 'Start run'}
        disabled={!canStart || busy}
        onPress={begin}
        style={({ pressed }) => [styles.start, { opacity: !canStart || busy ? 0.45 : pressed ? 0.85 : 1 }]}>
        <View style={styles.startInner}>
          <Text style={styles.startText}>{busy ? '…' : 'START'}</Text>
          <Text style={styles.startSub}>
            {mode === 'ghost' ? (route ? `vs ${route.name} PB ghost` : 'save a route first') : mode === 'pals' ? 'coming soon' : 'solo · sounds unlock as you pass'}
          </Text>
        </View>
      </Pressable>

      {/* Status strip (V3) */}
      <View style={styles.status}>
        <Text style={styles.statusText}>{gps === 'off' ? '○ GPS OFF' : '● GPS READY'}</Text>
        <View style={styles.statusDiv} />
        <Text style={styles.statusText}>⇣ OFFLINE OK</Text>
        <View style={styles.statusDiv} />
        <Text style={styles.statusText}>{soundmarks.length} SOUNDS</Text>
      </View>
    </ScrollView>
  );
}

function ModeBody({
  mode,
  routes,
  routeId,
  onPick,
  nearby,
}: {
  mode: Mode;
  routes: Route[];
  routeId: number | null;
  onPick: (id: number) => void;
  nearby: number;
}) {
  if (mode === 'pals') {
    return (
      <Text style={styles.modeText}>
        Run live with a friend anywhere, on a shared track. Real locations never leave your phone. Coming soon.
      </Text>
    );
  }
  if (mode === 'soundmark') {
    return (
      <Text style={styles.modeText}>
        A free run. Soundmarks unlock when you pass within 30 m{nearby ? `; ${nearby} within 1 km of you` : ''}. Drop your
        own mid-run.
      </Text>
    );
  }
  if (!routes.length) {
    return (
      <Text style={styles.modeText}>
        No ghosts yet. Finish a run and tap “Save as route” on its summary, then race it here.
      </Text>
    );
  }
  return (
    <View style={{ gap: 8, marginTop: 12 }}>
      <Label>Pick your ghost</Label>
      {routes.slice(0, 4).map((r) => {
        const on = r.id === routeId;
        return (
          <Pressable
            key={r.id}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            onPress={() => onPick(r.id)}>
            <Ticket serial={r.id} tint={on ? C.accentSoft : undefined} style={on ? styles.picked : undefined}>
              <Text style={styles.routeName}>{r.name}</Text>
              <Label>
                {formatDistance(r.distance_m)} · PB {r.best_ms ? formatDuration(r.best_ms) : '–'} · {r.runs}{' '}
                {r.runs === 1 ? 'run' : 'runs'}
              </Label>
            </Ticket>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Tally marks: groups of four strokes with a slash through them. */
function Tally({ n }: { n: number }) {
  const count = Math.min(n, 30);
  const groups = Array.from({ length: Math.ceil(count / 5) }, (_, i) => Math.min(5, count - i * 5));
  if (!groups.length) return <Text style={styles.noteWhen}>Run today to start one</Text>;
  return (
    <View style={styles.tally} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {groups.map((g, i) => (
        <View key={i} style={styles.tallyGroup}>
          {Array.from({ length: Math.min(g, 4) }, (_, j) => (
            <View key={j} style={styles.stroke} />
          ))}
          {g === 5 && <View style={styles.slash} />}
        </View>
      ))}
    </View>
  );
}

function dateLine() {
  const d = new Date();
  const day = d.toLocaleDateString(undefined, { weekday: 'long' });
  const time = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }).toLowerCase().replace(' ', '');
  return `${day}, ${time}`;
}

function nearbyCount(items: { lat: number; lng: number; unlocked_at: number | null }[], here: LatLng | null) {
  if (!here) return 0;
  return items.filter((s) => !s.unlocked_at && haversine(here, s) <= 1000).length;
}

function buildNotes(
  runs: RunRow[],
  routes: Route[],
  sounds: { id: number; lat: number; lng: number; unlocked_at: number | null; heard_at: number | null; created_at: number }[],
  here: LatLng | null,
  raceRoute: (id: number) => void,
): Note[] {
  const notes: Note[] = [];
  const done = runs.filter((r) => r.status === 'done');

  // Last ghost race result.
  const lastRace = done.find((r) => r.ghost_run_id);
  if (lastRace) {
    const ghost = runs.find((r) => r.id === lastRace.ghost_run_id);
    if (ghost) {
      const diff = ghost.moving_ms - lastRace.moving_ms;
      notes.push({
        key: 'race',
        serial: lastRace.id,
        when: lastRace.ended_at ?? lastRace.started_at,
        text:
          diff >= 0
            ? `You beat your ${lastRace.route_name ?? ''} ghost by ${formatDuration(diff)}`.replace('  ', ' ')
            : `Your ${lastRace.route_name ?? ''} ghost won by ${formatDuration(-diff)}. Rematch?`.replace('  ', ' '),
        onPress: () => router.push({ pathname: '/run/[id]', params: { id: String(lastRace.id) } }),
      });
    }
  }

  // Nearest locked sound, or sounds ready to play.
  const ready = sounds.filter((s) => s.unlocked_at && !s.heard_at);
  if (ready.length) {
    notes.push({
      key: 'ready',
      serial: ready[0].id,
      when: ready[0].unlocked_at ?? undefined,
      text: `${ready.length} ${ready.length === 1 ? 'sound is' : 'sounds are'} ready to hear`,
      onPress: () => router.navigate('/sounds'),
    });
  }
  const locked = here ? sounds.filter((s) => !s.unlocked_at) : [];
  if (locked.length && here) {
    const near = locked.reduce((a, b) => (haversine(here, a) <= haversine(here, b) ? a : b));
    notes.push({
      key: 'locked',
      serial: near.id,
      when: near.created_at,
      text: `A sound is waiting ${formatDistance(haversine(here, near))} away`,
      onPress: () => router.navigate('/sounds'),
    });
  }

  // Invite to race the most-run route.
  const fav = [...routes].sort((a, b) => b.runs - a.runs)[0];
  if (fav?.best_ms && notes.length < 3) {
    notes.push({
      key: 'route',
      serial: fav.id,
      text: `Race your ${fav.name} PB ghost · ${formatDuration(fav.best_ms)}`,
      onPress: () => raceRoute(fav.id),
    });
  }

  if (!notes.length) {
    const last = done[0];
    notes.push(
      last
        ? {
            key: 'last',
            serial: last.id,
            when: last.started_at,
            text: `Last run: ${formatDistance(last.distance_m)} in ${formatDuration(last.moving_ms)}`,
            onPress: () => router.push({ pathname: '/run/[id]', params: { id: String(last.id) } }),
          }
        : { key: 'hello', serial: 1, text: 'Welcome to Trayl. Your first run leaves your first ghost.' },
    );
  }
  return notes.slice(0, 3);
}

const GOAL = 188;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  content: { paddingHorizontal: 18, paddingBottom: 28 },
  header: { flexDirection: 'row', alignItems: 'flex-start' },
  today: { color: C.accent, fontFamily: F.serif, fontSize: 44, lineHeight: 50, marginTop: 4 },
  tagline: { color: C.dim, fontFamily: F.serifItalic, fontSize: 17 },
  gear: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  gearText: { color: C.accent, fontSize: 26 },
  rule: { width: 28, height: 2, backgroundColor: C.brick, marginTop: 12, marginBottom: 18 },
  center: { textAlign: 'center' },
  goalWrap: { alignSelf: 'center', marginVertical: 10 },
  goal: {
    width: GOAL,
    height: GOAL,
    borderRadius: GOAL / 2,
    borderWidth: 3,
    borderColor: C.brick,
    backgroundColor: C.panel,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  goalFill: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#C3D3BC',
    borderTopWidth: 3,
    borderTopColor: C.accent,
  },
  goalNum: { color: C.brick, fontFamily: F.displayBold, fontSize: 58, lineHeight: 66, fontVariant: ['tabular-nums'] },
  goalOf: { color: C.brick, fontFamily: F.display, fontSize: 20, lineHeight: 26, marginTop: -4 },
  streak: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderLeftWidth: 3,
    borderLeftColor: C.brick,
    paddingLeft: 14,
    marginTop: 6,
  },
  streakNum: { color: C.accent, fontFamily: F.displayBold, fontSize: 64, lineHeight: 72, fontVariant: ['tabular-nums'] },
  streakUnit: { color: C.dim, fontFamily: F.monoBold, fontSize: 12, letterSpacing: 1.2, lineHeight: 16 },
  streakBest: { color: C.dim, fontFamily: F.mono, fontSize: 12, textAlign: 'right' },
  tally: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
  tallyGroup: { flexDirection: 'row', gap: 4, height: 20, alignItems: 'center' },
  stroke: { width: 2, height: 18, backgroundColor: C.text, borderRadius: 1 },
  slash: {
    position: 'absolute',
    left: -3,
    width: 26,
    height: 2,
    backgroundColor: C.brick,
    transform: [{ rotate: '-35deg' }],
  },
  noteRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 34 },
  noteText: { flex: 1, color: C.brick, fontFamily: F.mono, fontSize: 14, lineHeight: 19 },
  noteWhen: { color: C.dim, fontFamily: F.mono, fontSize: 11 },
  modeText: { color: C.dim, fontFamily: F.body, fontSize: 16, lineHeight: 22, marginTop: 12 },
  routeName: { color: C.accent, fontFamily: F.serif, fontSize: 19 },
  picked: { borderColor: C.accent, borderWidth: 1.5 },
  start: {
    marginTop: 20,
    backgroundColor: C.accent,
    borderRadius: 18,
    padding: 6,
    shadowColor: '#1E4D3A',
    shadowOpacity: 0.25,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  startInner: {
    borderWidth: 1.5,
    borderColor: 'rgba(248,243,231,0.55)',
    borderStyle: 'dashed',
    borderRadius: 13,
    alignItems: 'center',
    paddingVertical: 12,
  },
  startText: { color: C.onAccent, fontFamily: F.displayBold, fontSize: 44, lineHeight: 52, letterSpacing: 4 },
  startSub: { color: 'rgba(248,243,231,0.8)', fontFamily: F.mono, fontSize: 12, letterSpacing: 0.5 },
  status: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    marginTop: 16,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: C.accentSoft,
  },
  statusText: { color: C.accent, fontFamily: F.monoBold, fontSize: 11, letterSpacing: 1 },
  statusDiv: { width: 1, height: 14, backgroundColor: C.accent, opacity: 0.3 },
});
