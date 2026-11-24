import { NativeTabs } from 'expo-router/native-tabs';

import { useTheme } from '@/theme';

export default function AppTabs() {
  const c = useTheme();
  return (
    <NativeTabs
      backgroundColor={c.panel}
      indicatorColor={c.accentSoft}
      iconColor={{ default: c.dim, selected: c.accentInk }}
      labelStyle={{ default: { color: c.dim }, selected: { color: c.accentInk } }}>
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Label>Run</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="figure.run" md="directions_run" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="history">
        <NativeTabs.Trigger.Label>History</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="clock" md="history" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="sounds">
        <NativeTabs.Trigger.Label>Sounds</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="waveform" md="graphic_eq" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="profile">
        <NativeTabs.Trigger.Label>You</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="person.crop.circle" md="account_circle" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
