import { useState } from 'react';
import { Alert } from 'react-native';

import { seedSampleData } from '@/lib/seed';
import { useSettings } from '@/store/settings';

import { Button, H, P, Panel, SettingRow, Toggle } from './kit';

/** Developer tools; only rendered when __DEV__. */
export function DevPanel({ onClear }: { onClear: () => void }) {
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
    <Panel>
      <H>Developer</H>
      <P dim>Only visible in development builds.</P>
      <Button title="Seed sample runs" kind="secondary" onPress={seed} busy={busy} />
      <Button title="Clear all data" kind="danger" onPress={onClear} />
      <SettingRow label="Mock realtime" note="Simulated partner for Run Together">
        <Toggle label="Mock realtime" value={mock_realtime} onChange={(v) => set({ mock_realtime: v })} />
      </SettingRow>
      <SettingRow label="Local accounts" note="Use the offline auth stub instead of Supabase">
        <Toggle label="Local accounts" value={local_auth} onChange={(v) => set({ local_auth: v })} />
      </SettingRow>
    </Panel>
  );
}
