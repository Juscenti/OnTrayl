import { Caveat_600SemiBold } from '@expo-google-fonts/caveat';
import { IBMPlexMono_400Regular, IBMPlexMono_600SemiBold } from '@expo-google-fonts/ibm-plex-mono';
import {
  BricolageGrotesque_400Regular,
  BricolageGrotesque_500Medium,
  BricolageGrotesque_600SemiBold,
} from '@expo-google-fonts/bricolage-grotesque';
import { Oswald_600SemiBold, Oswald_700Bold } from '@expo-google-fonts/oswald';
import { SpecialElite_400Regular } from '@expo-google-fonts/special-elite';
import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { Intro } from '@/components/intro';
import { useAuth } from '@/lib/auth';
import { F, useNativeAppearanceSync, useTheme } from '@/theme';
// Defines the background location task at startup so Android can deliver updates to it.
import '@/lib/tracking';

SplashScreen.preventAutoHideAsync();

/**
 * Launch → (native splash while fonts and the session load) → V1 intro over the app →
 * logged out ? Welcome : Home. The session persists across restarts (see src/lib/auth).
 */
export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Oswald_600SemiBold,
    Oswald_700Bold,
    BricolageGrotesque_400Regular,
    BricolageGrotesque_500Medium,
    BricolageGrotesque_600SemiBold,
    IBMPlexMono_400Regular,
    IBMPlexMono_600SemiBold,
    SpecialElite_400Regular,
    Caveat_600SemiBold,
  });
  const { ready, user, init } = useAuth();
  const c = useTheme();
  useNativeAppearanceSync();

  useEffect(() => {
    init();
  }, [init]);

  if ((!fontsLoaded && !fontError) || !ready) return null;

  const base = c.dark ? DarkTheme : DefaultTheme;
  const navTheme = {
    ...base,
    colors: {
      ...base.colors,
      background: c.bg,
      card: c.bg,
      primary: c.accentInk,
      text: c.text,
      border: c.line,
      notification: c.brick,
    },
  };

  return (
    <ThemeProvider value={navTheme}>
      <StatusBar style={user && c.dark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: c.bg },
          headerTintColor: c.accentInk,
          headerTitleStyle: { fontFamily: F.head, fontSize: 20, color: c.accentInk },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: c.bg },
        }}>
        <Stack.Protected guard={!!user}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="run/[id]" options={{ title: 'Run' }} />
          <Stack.Screen
            name="goal"
            options={{ title: 'Weekly goal', headerShown: false, presentation: 'formSheet', sheetAllowedDetents: [0.6, 0.9], sheetGrabberVisible: true, sheetCornerRadius: 22 }}
          />
          <Stack.Screen name="notifications" options={{ title: 'Notifications' }} />
          <Stack.Screen name="settings" options={{ title: 'Settings', headerShown: false }} />
          <Stack.Screen name="security" options={{ title: 'Security', headerShown: false }} />
          <Stack.Screen name="profile-edit" options={{ title: 'Edit profile', presentation: 'modal' }} />
          <Stack.Screen name="photo/[id]" options={{ title: 'Photo', headerShown: false, presentation: 'fullScreenModal' }} />
          <Stack.Screen
            name="run-solo"
            options={{ title: 'Run solo', headerShown: false, presentation: 'formSheet', sheetAllowedDetents: [0.8, 1], sheetGrabberVisible: true, sheetCornerRadius: 22 }}
          />
          <Stack.Screen name="together" options={{ title: 'Run together', headerShown: false }} />
          <Stack.Screen name="drop" options={{ title: 'Drop something here', presentation: 'modal' }} />
        </Stack.Protected>
        <Stack.Protected guard={!user}>
          <Stack.Screen name="(auth)" options={{ headerShown: false }} />
        </Stack.Protected>
      </Stack>
      <Intro />
    </ThemeProvider>
  );
}
