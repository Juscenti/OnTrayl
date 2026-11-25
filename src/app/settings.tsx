import Constants from 'expo-constants';
import * as Location from 'expo-location';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GoalEditor } from '@/components/goal-editor';
import { Button, Label, P } from '@/components/kit';
import { MarginNote } from '@/components/scrapbook';
import { Choice, NavRow, Row, Section, ToggleRow } from '@/components/settings-ui';
import { clearAllData } from '@/db';
import type { Theme, Units, Visibility, WeekStart } from '@/db/types';
import { authService, useAuth } from '@/lib/auth';
import { cuesAvailable, say } from '@/lib/cues';
import { tap } from '@/lib/haptics';
import { DEFAULT_ZONE_RADIUS_M, usePrivacyZones } from '@/lib/privacy';
import { seedSampleData } from '@/lib/seed';
import { syncAll } from '@/lib/sync';
import { useSettings } from '@/store/settings';
import { F, makeStyles, useTheme } from '@/theme';

/** Settings, reached from the gear on the passport. Each section is a ticket. */
export default function SettingsScreen() {
  const s = useStyles();
  const insets = useSafeAreaInsets();
  return (
    <ScrollView style={s.screen} contentContainerStyle={[s.content, { paddingTop: insets.top + 6 }]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Back to passport" onPress={() => router.back()} hitSlop={10} style={s.back}>
        <Text style={s.backText}>← Passport</Text>
      </Pressable>
      <View>
        <Text style={s.title} accessibilityRole="header">
          Settings
        </Text>
        <View style={s.rule} />
        <MarginNote text="make it yours" arrow="down-left" angle={-6} style={{ position: 'absolute', right: 4, top: 6 }} />
      </View>

      <Display />
      <Training />
      <AudioHaptics />
      <Notifications />
      <Privacy />
      <Account />
      <Section n={7} title="Safety">
        {/* TODO(safety): share a live-location link with up to 3 contacts when a run starts (rule 10). */}
        <Row first label="Safety contact" note="A live link for someone you trust · coming soon, always free" />
        <Row label="Report and block" note="In every new-partner lobby" />
      </Section>
      <Section n={8} title="About">
        <Row first label="Version" note={`${Constants.expoConfig?.version ?? '1.0.0'} · Trayl (working name)`} />
        <Row label="Weather" note="Open-Meteo · position rounded to ~10 km" />
        <Row label="Maps" note="Mapbox · © OpenStreetMap contributors" />
      </Section>
      {__DEV__ ? <Developer /> : null}
    </ScrollView>
  );
}

function Display() {
  const { theme, units, set } = useSettings();
  return (
    <Section n={1} title="Display">
      <Choice<Theme>
        label="Appearance"
        value={theme}
        onChange={(v) => set({ theme: v })}
        options={[
          { value: 'system', label: 'System' },
          { value: 'light', label: 'Paper' },
          { value: 'dark', label: 'Night' },
        ]}
      />
      <Choice<Units>
        label="Units"
        value={units}
        onChange={(v) => set({ units: v })}
        options={[
          { value: 'km', label: 'Kilometres' },
          { value: 'mi', label: 'Miles' },
        ]}
      />
    </Section>
  );
}

function Training() {
  const { week_start, auto_pause, set } = useSettings();
  return (
    <Section n={2} title="Training">
      <Label style={{ marginTop: 8 }}>Weekly goal</Label>
      <View style={{ paddingVertical: 6 }}>
        <GoalEditor />
      </View>
      <Choice<WeekStart>
        label="Week starts on"
        value={week_start}
        onChange={(v) => set({ week_start: v })}
        options={[
          { value: 'mon', label: 'Monday' },
          { value: 'sun', label: 'Sunday' },
        ]}
      />
      <ToggleRow label="Auto-pause" note="After ~5 s standing still" value={auto_pause} onChange={(v) => set({ auto_pause: v })} />
    </Section>
  );
}

function AudioHaptics() {
  const { voice_cues, haptics, set } = useSettings();
  return (
    <Section n={3} title="Audio & haptics">
      <ToggleRow
        first
        label="Voice cues"
        note={cuesAvailable() ? 'Every km/mi and lead changes · ducks your music' : 'Needs a newer build'}
        value={voice_cues}
        onChange={(v) => {
          set({ voice_cues: v });
          if (v) say('Voice cues on.');
        }}
      />
      <ToggleRow
        label="Haptics"
        note="Taps for cues, lead changes, countdown"
        value={haptics}
        onChange={(v) => {
          set({ haptics: v });
          if (v) tap();
        }}
      />
    </Section>
  );
}

function Notifications() {
  const { notify_goal, notify_streak, notify_partners, set } = useSettings();
  return (
    <Section n={4} title="Notifications">
      <ToggleRow first label="Weekly goal hit" value={notify_goal} onChange={(v) => set({ notify_goal: v })} />
      <ToggleRow label="Streak about to end" note="On the last day of your week" value={notify_streak} onChange={(v) => set({ notify_streak: v })} />
      <ToggleRow label="New running partners" value={notify_partners} onChange={(v) => set({ notify_partners: v })} />
      <Label style={{ paddingVertical: 8 }}>In-app for now · push is coming</Label>
    </Section>
  );
}

function Privacy() {
  const c = useTheme();
  const s = useStyles();
  const { default_visibility, set } = useSettings();
  const { zones, refresh, add, remove } = usePrivacyZones();
  const [radius, setRadius] = useState(String(DEFAULT_ZONE_RADIUS_M));
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    refresh();
  }, [refresh]);

  async function addHere() {
    setBusy(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') return;
      const l = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      await add({
        name: zones.length === 0 ? 'Home' : zones.length === 1 ? 'Work' : `Zone ${zones.length + 1}`,
        lat: l.coords.latitude,
        lng: l.coords.longitude,
        radius_m: Number(radius),
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Section n={5} title="Privacy" note={<MarginNote text="never your location" angle={-4} color={c.accentInk} />}>
      <Choice<Visibility>
        label="New pins are visible to"
        value={default_visibility}
        onChange={(v) => set({ default_visibility: v })}
        options={[
          { value: 'public', label: 'Everyone' },
          { value: 'friends', label: 'Partners' },
          { value: 'private', label: 'Just me' },
        ]}
      />
      <Row label="Privacy zones" note="Runs are trimmed here before anything is shared" />
      {zones.length === 0 ? <P dim style={s.indent}>None yet. Add home and work.</P> : null}
      {zones.map((z) => (
        <View key={z.id} style={s.zone}>
          <View style={s.zoneDot} />
          <Text style={s.zoneName}>{z.name}</Text>
          <Label>{Math.round(z.radius_m)} m</Label>
          <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${z.name}`} onPress={() => remove(z.id)} hitSlop={10}>
            <Label color={c.brick}>remove</Label>
          </Pressable>
        </View>
      ))}
      <Choice
        label="Zone size"
        value={radius}
        onChange={setRadius}
        options={[100, 200, 400].map((r) => ({ value: String(r), label: `${r} m` }))}
      />
      <Button title="Add a zone where I am" kind="secondary" onPress={addHere} busy={busy} style={{ marginBottom: 10 }} />
    </Section>
  );
}

function Account() {
  const { user, logOut } = useAuth();
  const [busy, setBusy] = useState(false);
  const kind = authService().kind;

  async function sync() {
    setBusy(true);
    try {
      const r = await syncAll();
      Alert.alert('Synced', `${r.runs} runs and ${r.clips} sounds uploaded.` + (r.skippedClips ? ` ${r.skippedClips} sounds inside privacy zones stayed on this phone.` : ''));
    } catch (e) {
      Alert.alert('Sync failed', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Section n={6} title="Account">
      <Row first label="Email" note={user?.email} />
      <Row label={kind === 'supabase' ? 'Synced account' : 'Offline account'} note={kind === 'supabase' ? 'Backed up to Trayl' : 'Lives on this phone only'} />
      <NavRow label="Security" note="Email · password · your data" onPress={() => router.push('/security')} />
      <View style={{ gap: 10, paddingVertical: 10 }}>
        {kind === 'supabase' ? <Button title="Sync now" kind="secondary" onPress={sync} busy={busy} /> : null}
        <Button
          title="Log out"
          kind="danger"
          onPress={() =>
            Alert.alert('Log out?', 'Your runs stay on this phone.', [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Log out', style: 'destructive', onPress: () => logOut() },
            ])
          }
        />
      </View>
    </Section>
  );
}

function Developer() {
  const { mock_realtime, local_auth, set } = useSettings();
  const [busy, setBusy] = useState(false);
  async function seed() {
    setBusy(true);
    try {
      const n = await seedSampleData();
      Alert.alert('Seeded', `${n} sample runs over 8 weeks, a starred loop route and 3 notifications.`);
    } catch (e) {
      Alert.alert('Seeding failed', String(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Section n={9} title="Developer">
      <ToggleRow first label="Mock realtime" note="Simulated partner for Run Together" value={mock_realtime} onChange={(v) => set({ mock_realtime: v })} />
      <ToggleRow label="Local accounts" note="Offline auth stub instead of Supabase" value={local_auth} onChange={(v) => set({ local_auth: v })} />
      <View style={{ gap: 10, paddingVertical: 10 }}>
        <Button title="Seed sample runs" kind="secondary" onPress={seed} busy={busy} />
        <Button
          title="Clear all data"
          kind="danger"
          onPress={() =>
            Alert.alert('Clear all data?', 'Deletes every run, route, pin and notification on this phone.', [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Clear', style: 'destructive', onPress: () => clearAllData() },
            ])
          }
        />
      </View>
    </Section>
  );
}

const useStyles = makeStyles((c) => ({
  screen: { flex: 1, backgroundColor: c.bg },
  content: { paddingHorizontal: 18, paddingBottom: 56, gap: 18 },
  back: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  backText: { color: c.accentInk, fontFamily: F.monoBold, fontSize: 14 },
  title: { color: c.accentInk, fontFamily: F.head, fontSize: 40, lineHeight: 46, letterSpacing: -0.8 },
  rule: { width: 28, height: 2, backgroundColor: c.brick, marginTop: 6 },
  indent: { paddingBottom: 6 },
  zone: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 40 },
  zoneDot: { width: 12, height: 12, borderRadius: 6, borderWidth: 2, borderColor: c.zone, borderStyle: 'dashed' },
  zoneName: { color: c.text, fontFamily: F.body, fontSize: 16, flex: 1 },
}));
