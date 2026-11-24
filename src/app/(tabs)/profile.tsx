import * as Location from 'expo-location';
import { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AccountPanel } from '@/components/account-panel';
import { DevPanel } from '@/components/dev-panel';
import { GoalEditor } from '@/components/goal-editor';
import { Button, H, Label, P, Panel, Segmented, SettingRow, Title, Toggle } from '@/components/kit';
import { clearAllData } from '@/db';
import type { Theme, Units, WeekStart } from '@/db/types';
import { DEFAULT_ZONE_RADIUS_M, usePrivacyZones } from '@/lib/privacy';
import { useSettings } from '@/store/settings';
import { makeStyles, useTheme } from '@/theme';

/** You tab: settings live here and only here. */
export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const s = useStyles();
  return (
    <ScrollView style={s.screen} contentContainerStyle={[s.content, { paddingTop: insets.top + 12 }]}>
      <Title eyebrow="Settings">You</Title>
      <AccountPanel />
      <Appearance />
      <Training />
      <Zones />
      <Panel>
        <H>Safety contact</H>
        {/* TODO(safety): share a live-location link with up to 3 contacts when a run starts (rule 10). */}
        <P dim>Share a live link with someone you trust when you start a run. Coming soon, and always free.</P>
      </Panel>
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

function Appearance() {
  const { theme, units, set } = useSettings();
  return (
    <Panel>
      <H>Appearance</H>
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
      <H>Weekly goal</H>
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

const RADII = [100, 200, 400];
function Zones() {
  const c = useTheme();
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
      <H>Privacy zones</H>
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
    </Panel>
  );
}

const useStyles = makeStyles((c) => ({
  screen: { flex: 1, backgroundColor: c.bg },
  content: { paddingHorizontal: 16, paddingBottom: 40, gap: 16 },
}));
