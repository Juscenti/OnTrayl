import { IBMPlexMono_400Regular, IBMPlexMono_600SemiBold } from '@expo-google-fonts/ibm-plex-mono';
import {
  Newsreader_400Regular,
  Newsreader_400Regular_Italic,
  Newsreader_500Medium,
} from '@expo-google-fonts/newsreader';
import { Oswald_600SemiBold, Oswald_700Bold } from '@expo-google-fonts/oswald';
import { SpecialElite_400Regular } from '@expo-google-fonts/special-elite';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import { F, useNativeAppearanceSync, useTheme } from '@/theme';
// Defines the background location task at startup so Android can deliver updates to it.
import '@/lib/tracking';

SplashScreen.preventAutoHideAsync();


export default function RootLayout() {
  const [loaded, error] = useFonts({
    Oswald_600SemiBold,
    Oswald_700Bold,
    Newsreader_400Regular,
    Newsreader_400Regular_Italic,
    Newsreader_500Medium,
    IBMPlexMono_400Regular,
    IBMPlexMono_600SemiBold,
    SpecialElite_400Regular,
  });
  const c = useTheme();
  useNativeAppearanceSync();
  const base = c.dark ? DarkTheme : DefaultTheme;
  const navTheme = {
    ...base,
    colors: { ...base.colors, background: c.bg, card: c.bg, primary: c.accentInk, text: c.text, border: c.line, notification: c.brick },
  };
  // Keep the splash up until the fonts are ready; fall back to system fonts if they fail.
  if (!loaded && !error) return null;

  return (
    <ThemeProvider value={navTheme}>
      <StatusBar style={c.dark ? 'light' : 'dark'} />
      <AnimatedSplashOverlay />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: c.bg },
          headerTintColor: c.accentInk,
          headerTitleStyle: { fontFamily: F.serif, fontSize: 20, color: c.accentInk },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: c.bg },
        }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="run/[id]" options={{ title: 'Run' }} />
        <Stack.Screen name="record" options={{ title: 'New soundmark', presentation: 'modal' }} />
      </Stack>
    </ThemeProvider>
  );
}
