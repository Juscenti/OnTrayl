import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Polaroid } from '@/components/avatar';
import { Button, H, Label, P, Panel, Stamp, Tile } from '@/components/kit';
import { MarginNote } from '@/components/scrapbook';
import { useTabBarSpace } from '@/hooks/use-tab-bar-space';
import { listFriends } from '@/db/friends';
import { pinCounts } from '@/db/profile';
import { listRoutes } from '@/db/routes';
import { getPoints, listRuns } from '@/db/runs';
import type { Friend, RouteSummary, RunWithRoute } from '@/db/types';
import { useAuth } from '@/lib/auth';
import { bestEffort, PB_DISTANCES, totals } from '@/lib/profile-stats';
import { weeklyStreak } from '@/lib/stats';
import { clock, distNum, hm, pace, paceUnit, unitLabel } from '@/lib/units';
import { useProfile } from '@/store/profile';
import { useSettings } from '@/store/settings';
import { F, makeStyles, useTheme } from '@/theme';

/**
 * You tab: the running passport (V1). Photo, name, nickname, bio, join date, partners, totals,
 * personal bests and the three layers. Settings sit behind the gear.
 */
export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const tabSpace = useTabBarSpace();
  const s = useStyles();
  const c = useTheme();
  const user = useAuth((a) => a.user);
  const { profile, load } = useProfile();
  const { units, goal_type, goal_value, week_start } = useSettings();
  const [runs, setRuns] = useState<RunWithRoute[]>([]);
  const [routes, setRoutes] = useState<RouteSummary[]>([]);
  const [friends, setFriends] = useState<Friend[]>([]);
  const [pins, setPins] = useState({ sound: 0, photo: 0, note: 0, found: 0 });
  const [pbs, setPbs] = useState<Record<string, number | null>>({});

  useFocusEffect(
    useCallback(() => {
      load();
      listRuns().then((r) => {
        setRuns(r);
        computePbs(r).then(setPbs);
      });
      listRoutes().then(setRoutes);
      listFriends().then(setFriends);
      pinCounts(useAuth.getState().user?.id ?? null).then(setPins);
    }, [load]),
  );

  const t = useMemo(() => totals(runs), [runs]);
  const streak = useMemo(() => weeklyStreak(runs, { goal_type, goal_value }, week_start), [runs, goal_type, goal_value, week_start]);
  const joined = profile?.joined_at ?? user?.createdAt ?? null;
  const handle = user?.email?.split('@')[0];
  const name = profile?.display_name ?? user?.name ?? handle ?? 'Runner';

  return (
    <ScrollView style={s.screen} contentContainerStyle={[s.content, { paddingTop: insets.top + 8, paddingBottom: tabSpace + 16 }]}>
      <View style={s.top}>
        <Label>Running passport</Label>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Settings"
          onPress={() => router.push('/settings')}
          hitSlop={8}
          style={({ pressed }) => [s.gear, pressed && { opacity: 0.6 }]}>
          <Text style={s.gearGlyph}>⚙</Text>
          <Text style={s.gearText}>Settings</Text>
        </Pressable>
      </View>

      {/* Identity */}
      <View style={s.identity}>
        <Polaroid uri={profile?.avatar_uri ?? null} name={name} />
        <View style={s.who}>
          <Text style={s.name} numberOfLines={2} accessibilityRole="header">
            {name}
          </Text>
          {profile?.nickname ? <Text style={s.nick}>aka “{profile.nickname}”</Text> : null}
          {handle ? <Label>@{handle}</Label> : null}
          {joined ? (
            <Label>Running since {new Date(joined).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}</Label>
          ) : null}
          <Label color={c.pal}>
            ■ {friends.length} running {friends.length === 1 ? 'partner' : 'partners'}
          </Label>
        </View>
        <Stamp color={c.brick} style={s.passportStamp}>
          TRAYL{'\n'}PASSPORT
        </Stamp>
      </View>

      {profile?.bio ? (
        <P style={s.bio}>{profile.bio}</P>
      ) : (
        <P dim style={s.bio}>
          Add a bio so running partners know who they’re running with.
        </P>
      )}
      <Button title="Edit profile" kind="secondary" onPress={() => router.push('/profile-edit')} />

      {/* Totals */}
      <H>Totals</H>
      <View style={s.grid}>
        <Tile label="Runs" value={t.runs ? String(t.runs) : '—'} />
        <Tile label={unitLabel(units)} value={t.runs ? distNum(t.distanceM, units, 1) : '—'} />
      </View>
      <View style={s.grid}>
        <Tile label="Time" value={t.runs ? hm(t.movingS) : '—'} />
        <Tile label={`Pace ${paceUnit(units)}`} value={pace(t.avgPaceSPerM, units)} />
      </View>
      <View style={s.grid}>
        <Tile label="Longest" value={t.longestM ? `${distNum(t.longestM, units, 1)} ${unitLabel(units)}` : '—'} />
        <Tile label="Best streak" value={streak.best ? `${streak.best} wk` : '—'} note={streak.current ? `now ${streak.current}` : undefined} />
      </View>

      {/* Personal bests */}
      <View>
        <H>Personal bests</H>
        {Object.values(pbs).some((v) => v != null) ? (
          <MarginNote text="fastest stretches" arrow="down-left" angle={-5} style={{ position: 'absolute', right: 0, top: 0 }} />
        ) : null}
      </View>
      <View style={s.grid}>
        {PB_DISTANCES.map((d) => (
          <Tile key={d.label} label={d.label} value={pbs[d.label] != null ? clock(pbs[d.label]! / 1000) : '—'} />
        ))}
      </View>

      {/* The three layers */}
      <Panel>
        <H>Across the three layers</H>
        <Fact glyph="◌" label="Ghosts beaten" value={`${t.ghostsBeaten} of ${t.races} races`} />
        <Fact glyph="↺" label="Routes" value={`${routes.length} saved · ${routes.filter((r) => r.starred).length} starred`} />
        <Fact glyph="⌖" label="Pins dropped" value={`♪ ${pins.sound}  ▣ ${pins.photo}  ✎ ${pins.note}`} />
        <Fact glyph="✓" label="Pins found" value={String(pins.found)} />
        <Fact glyph="■" label="Runs together" value={String(t.together)} />
      </Panel>

      {/* Running partners */}
      <Panel>
        <H>Running partners</H>
        {friends.length === 0 ? (
          <P dim>Run Together with friends or a new partner. If you both want to run again, they show up here.</P>
        ) : (
          friends.map((f) => (
            <View key={f.id} style={s.partner}>
              <View style={s.palMark} />
              <View style={{ flex: 1 }}>
                <Text style={s.partnerName}>{f.name ?? 'Runner'}</Text>
                <Label>
                  {f.source === 'stranger_run' ? 'Met on a run' : 'From a room'} ·{' '}
                  {new Date(f.created_at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}
                </Label>
              </View>
            </View>
          ))
        )}
        <Button title="Run together" kind="ghost" onPress={() => router.push('/together')} />
      </Panel>
    </ScrollView>
  );
}

function Fact({ glyph, label, value }: { glyph: string; label: string; value: string }) {
  const s = useStyles();
  return (
    <View style={s.fact} accessible accessibilityLabel={`${label}: ${value}`}>
      <Text style={s.factGlyph}>{glyph}</Text>
      <Text style={s.factLabel}>{label}</Text>
      <Text style={s.factValue}>{value}</Text>
    </View>
  );
}

/** Fastest 1K / 5K / 10K / Half across recent runs (needs GPS points, so capped for speed). */
async function computePbs(runs: RunWithRoute[]) {
  const out: Record<string, number | null> = {};
  const candidates = [...runs].filter((r) => r.distance_m >= 1000).slice(0, 80);
  for (const d of PB_DISTANCES) out[d.label] = null;
  for (const r of candidates) {
    const pts = await getPoints(r.id);
    for (const d of PB_DISTANCES) {
      if (r.distance_m < d.m) continue;
      const ms = bestEffort(pts, d.m);
      if (ms != null && (out[d.label] == null || ms < out[d.label]!)) out[d.label] = ms;
    }
  }
  return out;
}

const useStyles = makeStyles((c) => ({
  screen: { flex: 1, backgroundColor: c.bg },
  content: { paddingHorizontal: 18, paddingBottom: 48, gap: 12 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 },
  gear: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: c.line,
    backgroundColor: c.panel,
  },
  gearGlyph: { color: c.accentInk, fontSize: 18 },
  gearText: { color: c.accentInk, fontFamily: F.monoBold, fontSize: 13 },
  identity: { flexDirection: 'row', gap: 18, alignItems: 'center', marginTop: 8 },
  who: { flex: 1, gap: 3 },
  name: { color: c.accentInk, fontFamily: F.head, fontSize: 28, lineHeight: 32, letterSpacing: -0.6 },
  nick: { color: c.brick, fontFamily: F.hand, fontSize: 22, lineHeight: 24 },
  passportStamp: { position: 'absolute', right: -6, top: -22, transform: [{ rotate: '9deg' }], opacity: 0.85, paddingHorizontal: 8 },
  bio: { marginTop: 4 },
  grid: { flexDirection: 'row', gap: 8 },
  fact: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 40, borderTopWidth: 1, borderTopColor: c.line },
  factGlyph: { color: c.brick, fontSize: 16, width: 18, textAlign: 'center' },
  factLabel: { color: c.text, fontFamily: F.body, fontSize: 16, flex: 1 },
  factValue: { color: c.text, fontFamily: F.monoBold, fontSize: 14 },
  partner: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
  palMark: { width: 14, height: 14, borderRadius: 2, backgroundColor: c.pal },
  partnerName: { color: c.text, fontFamily: F.head, fontSize: 18 },
}));
