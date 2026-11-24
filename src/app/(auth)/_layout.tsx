import { Stack } from 'expo-router';

import { light } from '@/theme';

/** Logged-out screens: V1 zine look, always on paper. */
export const unstable_settings = { initialRouteName: 'welcome' };

export default function AuthLayout() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: light.bg } }} />;
}
