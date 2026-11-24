import { Stack } from 'expo-router';

import { F, useTheme } from '@/theme';

export default function TogetherLayout() {
  const c = useTheme();
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: c.bg },
        headerTintColor: c.accentInk,
        headerTitleStyle: { fontFamily: F.serif, fontSize: 20, color: c.accentInk },
        headerShadowVisible: false,
        contentStyle: { backgroundColor: c.bg },
      }}>
      <Stack.Screen name="index" options={{ title: 'Run together' }} />
      <Stack.Screen name="lobby" options={{ title: 'Room' }} />
      <Stack.Screen name="match" options={{ title: 'New running partner' }} />
      <Stack.Screen name="after" options={{ title: 'Nice run', headerBackVisible: false, gestureEnabled: false }} />
    </Stack>
  );
}
