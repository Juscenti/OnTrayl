import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ZineBackdrop } from '@/components/intro';
import { Splotch } from '@/components/splotch';
import { supabase } from '@/lib/supabase';
import { useSettings } from '@/store/settings';
import { F, light as c } from '@/theme';

/** V1 welcome: the zine cover with two stamped tickets, Sign up and Log in. */
export default function Welcome() {
  const insets = useSafeAreaInsets();
  const { local_auth, set } = useSettings();
  return (
    <View style={[styles.root, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 }]}>
      <ZineBackdrop />
      <View style={styles.cover}>
        <Text style={styles.word} accessibilityRole="header">
          TRAYL
        </Text>
        <Text style={styles.tag}>a running zine{'\n'}you carry in your ear</Text>
        <Text style={styles.blurb}>Race your past self. Leave sounds where you run. Run with someone anywhere.</Text>
      </View>

      <View style={styles.actions}>
        <Ticket label="Sign up" note="new here" serial="00001" primary onPress={() => router.push('/signup')} />
        <Ticket label="Log in" note="welcome back" serial="00002" onPress={() => router.push('/login')} />
        {__DEV__ && supabase ? (
          <Pressable accessibilityRole="switch" accessibilityState={{ checked: local_auth }} onPress={() => set({ local_auth: !local_auth })} hitSlop={8}>
            <Text style={styles.dev}>
              DEV · accounts: {local_auth ? 'local stub (offline)' : 'Supabase'} · tap to switch
            </Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

/** A paint-splotch button (V1 spirit: physical, hand-made) carrying a ticket serial. */
function Ticket({
  label,
  note,
  serial,
  primary,
  onPress,
}: {
  label: string;
  note: string;
  serial: string;
  primary?: boolean;
  onPress: () => void;
}) {
  const ink = primary ? c.onAccent : c.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.ticketOuter, pressed && { opacity: 0.85, transform: [{ scale: 0.98 }] }]}>
      <Splotch color={primary ? c.accent : '#E3D6BC'} seed={`welcome:${label}`} style={{ flexGrow: 1 }} bodyStyle={styles.ticket}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.ticketLabel, { color: ink }]}>{label.toUpperCase()}</Text>
          <Text style={[styles.ticketNote, { color: primary ? c.onAccent : c.dim }]}>{note}</Text>
        </View>
        <Text style={[styles.serial, { color: primary ? c.onAccent : c.brick }]}>{serial}</Text>
      </Splotch>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: c.bg, paddingHorizontal: 24, justifyContent: 'space-between' },
  cover: { marginTop: '28%', alignItems: 'center' },
  word: { fontFamily: F.zine, fontSize: 80, color: c.accent, letterSpacing: 4, transform: [{ rotate: '-3deg' }] },
  tag: { fontFamily: F.serifItalic, fontSize: 24, lineHeight: 28, color: c.brick, textAlign: 'center', marginTop: 6 },
  blurb: { fontFamily: F.mono, fontSize: 13, lineHeight: 19, color: c.text, textAlign: 'center', marginTop: 18, maxWidth: 300 },
  actions: { gap: 12 },
  ticketOuter: { minHeight: 76, marginHorizontal: 6 },
  ticket: { flexDirection: 'row', alignItems: 'center', minHeight: 76, paddingLeft: 22, paddingRight: 10 },
  ticketLabel: { fontFamily: F.zine, fontSize: 26, letterSpacing: 1 },
  ticketNote: { fontFamily: F.mono, fontSize: 12 },
  serial: { fontFamily: F.mono, fontSize: 11, width: 60, textAlign: 'center', transform: [{ rotate: '90deg' }] },
  dev: { fontFamily: F.mono, fontSize: 11, color: c.dim, textAlign: 'center', marginTop: 4 },
});
