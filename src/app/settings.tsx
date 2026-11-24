import Constants from 'expo-constants';
import * as Location from 'expo-location';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, Text } from 'react-native';

import { DevPanel } from '@/components/dev-panel';
import { GoalEditor } from '@/components/goal-editor';
import { Button, H, Label, P, Panel, Segmented, SettingRow, Toggle } from '@/components/kit';
import { clearAllData } from '@/db';
import type { Theme, Units, Visibility, WeekStart } from '@/db/types';
import { authService, useAuth } from '@/lib/auth';
import { cuesAvailable, say } from '@/lib/cues';
import { tap } from '@/lib/haptics';
import { DEFAULT_ZONE_RADIUS_M, usePrivacyZones } from '@/lib/privacy';
import { syncAll } from '@/lib/sync';
import { useSettings } from '@/store/settings';
import { F, makeStyles, useTheme } from '@/theme';

/** Settings, reached from the gear on the profile. Grouped like a phone's own settings. */
export default function SettingsScreen() {
  const s = useStyles();
  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      <Display />
      <Training />
      <AudioHaptics />
      <Notifications />
      <Privacy />
      <Account />
      <Panel>
        <H>Safety</H>
        {/* TODO(safety): share a live-location link with up to 3 contacts when a run starts (rule 10). */}
        <SettingRow label="Safety contact" note="A live link for someone you trust. Coming soon, always free." />
        <SettingRow label="Report and block" note="Available in every new-partner lobby" />
      </Panel>
      <About />
      {__DEV__ ? <DevPanel onClear={confirmClear} /> : null}
    </ScrollView>
  );
}

function confirmClear() {
  Alert.alert('Clear all data?', 'Deletes every run, route, pin and notification on this phone.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Clear', style: 'destructive', onPress: () => clearAllData() },
  ]);
}

function Display() {
  const { theme, units, set } = useSettings();
  return (
    <Panel>
      <H>Display</H>
      <Label>Appearance</Label>
      <Segmented<Theme>
        value={theme}
        onChange={(v) => set({ theme: v })}
        options={[
          { value: 'system', label: 'System' },
          { value: 'light', label: 'Light' },
          { value: 'dark', label: 'Dark' },
        ]}
      />
      <Label>Units</Label>
      <Segmented<Units>
        value={units}
        onChange={(v) => set({ units: v })}
        options={[
          { value: 'km', label: 'Kilometres' },
          { value: 'mi', label: 'Miles' },
        ]}
      />
    </Panel>
  );
}

function Training() {
  const { week_start, auto_pause, set } = useSettings();
  return (
    <Panel>
      <H>Training</H>
      <Label>Weekly goal</Label>
      <GoalEditor />
      <Label>Week starts on</Label>
      <Segmented<WeekStart>
        value={week_start}
        onChange={(v) => set({ week_start: v })}
        options={[
          { value: 'mon', label: 'Monday' },
          { value: 'sun', label: 'Sunday' },
        ]}
      />
      <SettingRow label="Auto-pause" note="Pauses after ~5 s standing still">
        <Toggle label="Auto-pause" value={auto_pause} onChange={(v) => set({ auto_pause: v })} />
      </SettingRow>
    </Panel>
  );
}

function AudioHaptics() {
  const { voice_cues, haptics, set } = useSettings();
  return (
    <Panel>
      <H>Audio & haptics</H>
      <SettingRow label="Voice cues" note={cuesAvailable() ? 'Each km/mi and lead changes; ducks your music' : 'Needs a newer build of the app'}>
        <Toggle
          label="Voice cues"
          value={voice_cues}
          onChange={(v) => {
            set({ voice_cues: v });
            if (v) say('Voice cues on.');
          }}
        />
      </SettingRow>
      <SettingRow label="Haptics" note="Taps for cues, lead changes and the countdown">
        <Toggle
          label="Haptics"
          value={haptics}
          onChange={(v) => {
            set({ haptics: v });
            if (v) tap();
          }}
        />
      </SettingRow>
    </Panel>
  );
}

function Notifications() {
  const { notify_goal, notify_streak, notify_partners, set } = useSettings();
  return (
    <Panel>
      <H>Notifications</H>
      <SettingRow label="Weekly goal hit">
        <Toggle label="Weekly goal hit" value={notify_goal} onChange={(v) => set({ notify_goal: v })} />
      </SettingRow>
      <SettingRow label="Streak about to end" note="On the last day of your week">
        <Toggle label="Streak about to end" value={notify_streak} onChange={(v) => set({ notify_streak: v })} />
      </SettingRow>
      <SettingRow label="New running partners">
        <Toggle label="New running partners" value={notify_partners} onChange={(v) => set({ notify_partners: v })} />
      </SettingRow>
      <Label>In-app for now. Push notifications are coming.</Label>
    </Panel>
  );
}

const RADII = [100, 200, 400];
function Privacy() {
  const c = useTheme();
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
    <Panel>
      <H>Privacy</H>
      <Label>New pins are visible to</Label>
      <Segmented<Visibility>
        value={default_visibility}
        onChange={(v) => set({ default_visibility: v })}
        options={[
          { value: 'public', label: 'Public' },
          { value: 'friends', label: 'Friends' },
          { value: 'private', label: 'Just me' },
        ]}
      />
      <Label style={{ marginTop: 6 }}>Privacy zones</Label>
      <P dim>Runs starting or ending inside a zone are trimmed before anything is shared. Add home and work.</P>
      {zones.map((z) => (
        <SettingRow key={z.id} label={z.name} note={`${Math.round(z.radius_m)} m radius`}>
          <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${z.name}`} onPress={() => remove(z.id)} hitSlop={8}>
            <Label color={c.brick}>Remove</Label>
          </Pressable>
        </SettingRow>
      ))}
      <Segmented value={radius} onChange={setRadius} options={RADII.map((r) => ({ value: String(r), label: `${r} m` }))} />
      <Button title="Add a zone where I am" kind="secondary" onPress={addHere} busy={busy} />
      <Label>Partners only ever see your distance and pace, never your location.</Label>
    </Panel>
  );
}

function Account() {
  const s = useStyles();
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
    <Panel>
      <H>Account & security</H>
      <SettingRow label="Email" note={user?.email} />
      <SettingRow label={kind === 'supabase' ? 'Synced account' : 'Offline account'} note={kind === 'supabase' ? 'Backed up to Trayl' : 'Lives on this phone only'} />
      <Pressable accessibilityRole="button" onPress={() => router.push('/security')} style={s.navRow}>
        <Text style={s.navText}>Security</Text>
        <Label>email · password · data</Label>
        <Text style={s.chev}>›</Text>
      </Pressable>
      {kind === 'supabase' ? <Button title="Sync now" kind="secondary" onPress={sync} busy={busy} /> : null}
      <Button
        title="Log out"
        kind="secondary"
        onPress={() =>
          Alert.alert('Log out?', 'Your runs stay on this phone.', [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Log out', style: 'destructive', onPress: () => logOut() },
          ])
        }
      />
    </Panel>
  );
}

function About() {
  return (
    <Panel>
      <H>About</H>
      <SettingRow label="Version" note={`${Constants.expoConfig?.version ?? '1.0.0'} · Trayl (working name)`} />
      <SettingRow label="Weather" note="Open-Meteo, from a position rounded to ~10 km" />
      <SettingRow label="Maps" note="Mapbox © OpenStreetMap contributors" />
    </Panel>
  );
}

const useStyles = makeStyles((c) => ({
  screen: { flex: 1, backgroundColor: c.bg },
  content: { paddingHorizontal: 18, paddingTop: 12, paddingBottom: 48, gap: 16 },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 52,
    borderTopWidth: 1,
    borderTopColor: c.line,
  },
  navText: { color: c.text, fontFamily: F.body, fontSize: 17, flex: 1 },
  chev: { color: c.dim, fontSize: 24 },
}));
