import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ZineBackdrop } from '@/components/intro';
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
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.ticket, primary && styles.ticketPrimary, pressed && { opacity: 0.85 }]}>
      <View style={{ flex: 1 }}>
        <Text style={[styles.ticketLabel, primary && { color: c.onAccent }]}>{label.toUpperCase()}</Text>
        <Text style={[styles.ticketNote, primary && { color: c.onAccent }]}>{note}</Text>
      </View>
      <View style={[styles.stub, primary && { borderLeftColor: 'rgba(248,243,231,0.5)' }]}>
        <Text style={[styles.serial, primary && { color: c.onAccent }]}>{serial}</Text>
      </View>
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
  ticket: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 72,
    backgroundColor: '#F8F3E7',
    borderWidth: 1.5,
    borderColor: c.text,
    borderRadius: 6,
    paddingLeft: 18,
    transform: [{ rotate: '-0.6deg' }],
  },
  ticketPrimary: { backgroundColor: c.accent, borderColor: c.accent, transform: [{ rotate: '0.6deg' }] },
  ticketLabel: { fontFamily: F.zine, fontSize: 26, color: c.text, letterSpacing: 1 },
  ticketNote: { fontFamily: F.mono, fontSize: 12, color: c.dim },
  stub: {
    width: 40,
    alignSelf: 'stretch',
    borderLeftWidth: 1.5,
    borderLeftColor: c.line,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  serial: { fontFamily: F.mono, fontSize: 11, color: c.brick, width: 60, textAlign: 'center', transform: [{ rotate: '90deg' }] },
  dev: { fontFamily: F.mono, fontSize: 11, color: c.dim, textAlign: 'center', marginTop: 4 },
});
