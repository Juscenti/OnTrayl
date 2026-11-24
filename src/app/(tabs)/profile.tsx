import * as Location from 'expo-location';
import { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AccountPanel } from '@/components/account-panel';
import { DevPanel } from '@/components/dev-panel';
import { Button, H, Label, P, Panel, Segmented, SettingRow, Title, Toggle } from '@/components/kit';
import { clearAllData } from '@/db';
import type { GoalType, Theme, Units, WeekStart } from '@/db/types';
import { DEFAULT_ZONE_RADIUS_M, usePrivacyZones } from '@/lib/privacy';
import { hm, M_PER_MI } from '@/lib/units';
import { useSettings } from '@/store/settings';
import { F, makeStyles, useTheme } from '@/theme';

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

const TIME_STEP = 30 * 60; // 30 min
function Training() {
  const { goal_type, goal_value, units, week_start, auto_pause, set } = useSettings();
  const distStep = units === 'mi' ? M_PER_MI * 5 : 5000;
  const step = goal_type === 'time' ? TIME_STEP : distStep;
  const shown =
    goal_type === 'time'
      ? hm(goal_value)
      : `${Math.round(goal_value / (units === 'mi' ? M_PER_MI : 1000))} ${units === 'mi' ? 'mi' : 'km'}`;

  function setType(t: GoalType) {
    if (t === goal_type) return;
    // Sensible defaults when switching: 4 h, or 25 km / 15 mi.
    set({ goal_type: t, goal_value: t === 'time' ? 4 * 3600 : units === 'mi' ? 15 * M_PER_MI : 25000 });
  }

  return (
    <Panel>
      <H>Weekly goal</H>
      <Segmented<GoalType>
        value={goal_type}
        onChange={setType}
        options={[
          { value: 'time', label: 'Time' },
          { value: 'distance', label: 'Distance' },
        ]}
      />
      <Stepper
        value={shown}
        onMinus={() => set({ goal_value: Math.max(step, goal_value - step) })}
        onPlus={() => set({ goal_value: goal_value + step })}
      />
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

function Stepper({ value, onMinus, onPlus }: { value: string; onMinus: () => void; onPlus: () => void }) {
  const s = useStyles();
  return (
    <View style={s.stepper}>
      <Pressable accessibilityRole="button" accessibilityLabel="Decrease goal" onPress={onMinus} style={s.stepBtn}>
        <Text style={s.stepSign}>−</Text>
      </Pressable>
      <Text style={s.stepValue} accessibilityLiveRegion="polite">
        {value}
      </Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Increase goal" onPress={onPlus} style={s.stepBtn}>
        <Text style={s.stepSign}>+</Text>
      </Pressable>
    </View>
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
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  stepBtn: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 1.5,
    borderColor: c.accentInk,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepSign: { color: c.accentInk, fontFamily: F.display, fontSize: 26, lineHeight: 30 },
  stepValue: { color: c.text, fontFamily: F.displayBold, fontSize: 34, lineHeight: 42 },
}));
