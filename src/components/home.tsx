import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTabBarSpace } from '@/hooks/use-tab-bar-space';
import { listNotifications } from '@/db/notifications';
import { listRuns } from '@/db/runs';
import type { AppNotification, RunWithRoute } from '@/db/types';
import { useAuth } from '@/lib/auth';
import { homeNotes } from '@/lib/margin-notes';
import { checkWeeklyGoal } from '@/lib/notify';
import { goalProgress, thisWeek, weeklyStreak } from '@/lib/stats';
import { dayAndTime, greeting } from '@/lib/time';
import { clock, distNum, hm, M_PER_MI, pace, paceUnit, unitLabel } from '@/lib/units';
import { useSettings } from '@/store/settings';
import { currentWeather, weatherLine, type Weather } from '@/lib/weather';
import { F, makeStyles, useTheme } from '@/theme';

import { Label, ProgressBar, Tile } from './kit';
import { NotificationRow } from './notification-row';
import { MarginNote } from './scrapbook';
import { Splotch } from './splotch';

/**
 * Run tab home. Order (brief §3): header, 4 stats, weekly goal + streak, Run Solo / Run Together,
 * Drop something here, notifications. No map, no settings icon. Only notifications scroll.
 */
export function Home() {
  const insets = useSafeAreaInsets();
  const tabSpace = useTabBarSpace();
  const s = useStyles();
  const c = useTheme();
  const user = useAuth((a) => a.user);
  const { units, goal_type, goal_value, week_start } = useSettings();
  const [runs, setRuns] = useState<RunWithRoute[]>([]);
  const [notes, setNotes] = useState<AppNotification[]>([]);
  const [weather, setWeather] = useState<Weather | null>(null);

  const load = useCallback(() => {
    listRuns().then(setRuns);
    currentWeather().then(setWeather);
    checkWeeklyGoal()
      .catch(() => {})
      .finally(() => listNotifications(20).then(setNotes));
  }, []);
  useFocusEffect(load);

  const week = useMemo(() => thisWeek(runs, week_start), [runs, week_start]);
  const goal = useMemo(() => goalProgress(week, { goal_type, goal_value }), [week, goal_type, goal_value]);
  const streak = useMemo(
    () => weeklyStreak(runs, { goal_type, goal_value }, week_start),
    [runs, goal_type, goal_value, week_start],
  );

  const unitM = units === 'mi' ? M_PER_MI : 1000;
  const goalDone = goal_type === 'time' ? hm(goal.done) : `${(goal.done / unitM).toFixed(1)}`;
  const goalTarget = goal_type === 'time' ? hm(goal.target) : `${Math.round(goal.target / unitM)} ${unitLabel(units)}`;
  const goalLeft = goal_type === 'time' ? hm(goal.left) : `${(goal.left / unitM).toFixed(1)} ${unitLabel(units)}`;
  const firstName = user?.name?.split(' ')[0];
  const scribbles = homeNotes({ goalPct: goal.pct, goalMet: goal.met, streak: streak.current, best: streak.best });
  const unread = notes.filter((n) => !n.read).length;

  return (
    <View style={[s.screen, { paddingTop: insets.top + 8 }]}>
      {/* 1. Header */}
      <View style={s.header}>
        <Label>
          {dayAndTime()}
          {weather ? ` · ${weatherLine(weather, units)}` : ''}
        </Label>
        <Text style={s.greeting} accessibilityRole="header">
          {greeting()}
          {firstName ? `, ${firstName}` : ''}.
        </Text>
      </View>

      {/* 2. This week */}
      <Label>This week</Label>
      <View style={s.tiles}>
        <Tile label={unitLabel(units)} value={week.runs ? distNum(week.distanceM, units, 1) : '—'} />
        <Tile label="Runs" value={week.runs ? String(week.runs) : '—'} />
        <Tile label={`Pace ${paceUnit(units)}`} value={pace(week.avgPaceSPerM, units)} />
        <Tile label="Avg run" value={week.avgRunS != null ? clock(week.avgRunS) : '—'} />
      </View>

      {/* 3 + 4. Weekly goal and streak */}
      <View style={s.goalRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Weekly goal: ${goalDone} of ${goalTarget}. Tap to change.`}
          onPress={() => router.push('/goal')}
          style={({ pressed }) => [s.card, s.goal, pressed && { opacity: 0.8 }]}>
          <Label>Weekly goal</Label>
          <Text style={s.goalLine} numberOfLines={1} adjustsFontSizeToFit>
            <Text style={s.goalBig}>{goalDone}</Text>
            <Text style={s.goalOf}> of {goalTarget}</Text>
          </Text>
          <ProgressBar pct={goal.pct} color={goal.met ? c.ahead : c.accent} />
          <Label color={goal.met ? c.ahead : undefined}>{goal.met ? 'Goal hit · nice' : `${goalLeft} to go`}</Label>
          {scribbles.goal ? (
            <MarginNote text={scribbles.goal} angle={-8} style={{ position: 'absolute', right: 8, top: -12 }} />
          ) : null}
        </Pressable>
        <View style={[s.card, s.streak]} accessible accessibilityLabel={`${streak.current} week streak. Best ${streak.best}.`}>
          <Label>Streak</Label>
          <View style={s.streakLine}>
            <Text style={s.streakBig}>{streak.current}</Text>
            <Text style={s.streakUnit}>{streak.current === 1 ? 'WEEK' : 'WEEKS'}</Text>
          </View>
          <Label>best {streak.best}</Label>
          {scribbles.streak ? (
            <MarginNote text={scribbles.streak} angle={7} style={{ position: 'absolute', right: -4, top: -12 }} />
          ) : null}
        </View>
      </View>

      {/* 5. Run Solo / Run Together */}
      <BigAction
        title="Run Solo"
        subtitle="Race your past self"
        primary
        onPress={() => router.push('/run-solo')}
      />
      <BigAction title="Run Together" subtitle="Friends or a new running partner" onPress={() => router.push('/together')} />

      {/* 6. Drop something here */}
      <Pressable
        accessibilityRole="button"
        accessibilityHint="Leave a sound, photo or note pinned to where you are, without starting a run"
        onPress={() => router.push('/drop')}
        style={({ pressed }) => [s.drop, pressed && { opacity: 0.7 }]}>
        <Text style={s.dropIcon}>⌖</Text>
        <Text style={s.dropText}>Drop something here</Text>
        <Text style={s.dropHint}>sound · photo · note</Text>
      </Pressable>

      {/* 7. Notifications (only this part scrolls) */}
      <View style={s.notesHead}>
        <Label>Notifications{unread ? ` · ${unread} new` : ''}</Label>
        <Pressable accessibilityRole="link" onPress={() => router.push('/notifications')} hitSlop={10}>
          <Label color={c.accentInk}>View all</Label>
        </Pressable>
      </View>
      <ScrollView style={s.notes} contentContainerStyle={{ gap: 8, paddingBottom: tabSpace }}>
        {notes.length === 0 ? (
          <Text style={s.empty}>Nothing yet. Finish a run and things start happening.</Text>
        ) : (
          notes.slice(0, 3).map((n) => <NotificationRow key={n.id} n={n} onRead={load} />)
        )}
      </ScrollView>
    </View>
  );
}

function BigAction({
  title,
  subtitle,
  primary,
  onPress,
}: {
  title: string;
  subtitle: string;
  primary?: boolean;
  onPress: () => void;
}) {
  const s = useStyles();
  const c = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${subtitle}`}
      onPress={onPress}
      style={({ pressed }) => [s.bigOuter, pressed && { opacity: 0.85, transform: [{ scale: 0.98 }] }]}>
      <Splotch color={primary ? c.accent : c.line} seed={`home:${title}`} style={{ flexGrow: 1 }} bodyStyle={s.big}>
        <View style={{ flex: 1 }}>
          <Text style={[s.bigTitle, primary && s.onAccent]}>{title.toUpperCase()}</Text>
          <Text style={[s.bigSub, primary && s.onAccent]}>{subtitle}</Text>
        </View>
        {primary ? <View style={s.youDot} /> : <View style={s.palSquare} />}
        <Text style={[s.chev, primary && s.onAccent]}>›</Text>
      </Splotch>
    </Pressable>
  );
}

const useStyles = makeStyles((c) => ({
  screen: { flex: 1, backgroundColor: c.bg, paddingHorizontal: 16, gap: 10 },
  header: { gap: 2, marginBottom: 2 },
  greeting: { color: c.accentInk, fontFamily: F.head, fontSize: 30, lineHeight: 36, letterSpacing: -0.6 },
  tiles: { flexDirection: 'row', gap: 6, marginTop: -4 },
  goalRow: { flexDirection: 'row', gap: 8 },
  card: { backgroundColor: c.panel, borderRadius: 10, borderWidth: 1, borderColor: c.line, padding: 12, gap: 6 },
  goal: { flex: 2.2 },
  goalLine: { color: c.text },
  goalBig: { color: c.text, fontFamily: F.displayBold, fontSize: 30 },
  goalOf: { color: c.dim, fontFamily: F.display, fontSize: 18 },
  streak: { flex: 1, borderLeftWidth: 3, borderLeftColor: c.brick },
  streakLine: { flexDirection: 'row', alignItems: 'baseline', gap: 4 },
  streakBig: { color: c.accentInk, fontFamily: F.displayBold, fontSize: 38, lineHeight: 44 },
  streakUnit: { color: c.dim, fontFamily: F.monoBold, fontSize: 11, letterSpacing: 1 },
  bigOuter: { minHeight: 76, marginHorizontal: 4, marginVertical: 2 },
  big: {
    minHeight: 76,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  bigTitle: { color: c.text, fontFamily: F.displayBold, fontSize: 24, letterSpacing: 1.5, lineHeight: 30 },
  bigSub: { color: c.dim, fontFamily: F.mono, fontSize: 12 },
  onAccent: { color: c.onAccent },
  chev: { color: c.text, fontSize: 32, lineHeight: 34 },
  youDot: { width: 14, height: 14, borderRadius: 7, backgroundColor: c.onAccent },
  palSquare: { width: 14, height: 14, borderRadius: 2, backgroundColor: c.pal },
  drop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 44,
    alignSelf: 'flex-start',
    paddingHorizontal: 4,
  },
  dropIcon: { color: c.brick, fontSize: 20 },
  dropText: { color: c.accentInk, fontFamily: F.monoBold, fontSize: 14, textDecorationLine: 'underline' },
  dropHint: { color: c.dim, fontFamily: F.mono, fontSize: 11 },
  notesHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 24 },
  notes: { flex: 1 },
  empty: { color: c.dim, fontFamily: F.body, fontSize: 15 },
}));
