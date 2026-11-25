import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Label, P } from '@/components/kit';
import { MarginNote } from '@/components/scrapbook';
import { Row, Section } from '@/components/settings-ui';
import { clearAllData } from '@/db';
import { authService, useAuth } from '@/lib/auth';
import { F, makeStyles, useTheme } from '@/theme';

/** Security: change email, change password, and wipe this phone. */
export default function SecurityScreen() {
  const s = useStyles();
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const { user, refresh, logOut } = useAuth();
  const kind = authService().kind;
  const [email, setEmail] = useState('');
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState<null | 'email' | 'password'>(null);

  async function changeEmail() {
    setBusy('email');
    try {
      const { needsConfirm } = await authService().updateEmail(email);
      await refresh();
      setEmail('');
      Alert.alert(
        needsConfirm ? 'Check your inbox' : 'Email changed',
        needsConfirm ? 'Confirm the change from the link we sent to the new address.' : `You now log in with ${email.trim()}.`,
      );
    } catch (e) {
      Alert.alert('Could not change email', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }

  async function changePassword() {
    if (next !== confirm) {
      Alert.alert('Passwords don’t match', 'Type the new password the same way twice.');
      return;
    }
    setBusy('password');
    try {
      await authService().updatePassword(current, next);
      setCurrent('');
      setNext('');
      setConfirm('');
      Alert.alert('Password changed');
    } catch (e) {
      Alert.alert('Could not change password', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }

  function wipe() {
    Alert.alert(
      'Delete everything on this phone?',
      'Runs, routes, pins, notifications and your profile are deleted from this phone and you’re logged out. Anything already synced stays in your account.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete and log out',
          style: 'destructive',
          onPress: async () => {
            clearAllData();
            await logOut();
          },
        },
      ],
    );
  }

  const validEmail = /\S+@\S+\.\S+/.test(email) && email.trim().toLowerCase() !== user?.email;
  const validPw = current.length >= 6 && next.length >= 6 && confirm.length >= 6;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView style={s.screen} contentContainerStyle={[s.content, { paddingTop: insets.top + 6 }]} keyboardShouldPersistTaps="handled">
        <Pressable accessibilityRole="button" accessibilityLabel="Back to settings" onPress={() => router.back()} hitSlop={10} style={s.back}>
          <Text style={s.backText}>← Settings</Text>
        </Pressable>
        <View>
          <Text style={s.title} accessibilityRole="header">
            Security
          </Text>
          <View style={s.rule} />
        </View>

        <Section n={1} title="Email">
          <Row first label="Now" note={user?.email} />
          <Field label="New email" value={email} onChange={setEmail} keyboard="email-address" autoComplete="email" />
          <Button title="Change email" kind="secondary" onPress={changeEmail} disabled={!validEmail} busy={busy === 'email'} style={s.btn} />
        </Section>

        <Section n={2} title="Password">
          <Field label="Current password" value={current} onChange={setCurrent} secure autoComplete="current-password" />
          <Field label="New password · 6+ characters" value={next} onChange={setNext} secure autoComplete="new-password" />
          <Field label="New password again" value={confirm} onChange={setConfirm} secure autoComplete="new-password" />
          <Button title="Change password" kind="secondary" onPress={changePassword} disabled={!validPw} busy={busy === 'password'} style={s.btn} />
          {kind === 'local' ? (
            <Label style={{ paddingBottom: 8 }}>Offline account: this only protects this phone’s login.{/* TODO(auth) */}</Label>
          ) : null}
        </Section>

        <Section n={3} title="Your data" note={<MarginNote text="careful" angle={-5} color={c.brick} />}>
          <P dim style={{ paddingTop: 8 }}>
            Your runs live on this phone first.{' '}
            {kind === 'supabase'
              ? 'Sync copies finished runs and sounds to your account; points inside privacy zones never leave the phone.'
              : 'Nothing leaves this phone with an offline account.'}
          </P>
          <Button title="Delete everything on this phone" kind="danger" onPress={wipe} style={s.btn} />
          {/* TODO(account): delete the server-side account too (needs a Supabase edge function). */}
        </Section>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/** Typewriter field: caps label over an underlined line, like the login form. */
function Field({
  label,
  value,
  onChange,
  secure,
  keyboard,
  autoComplete,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  secure?: boolean;
  keyboard?: 'email-address';
  autoComplete?: 'email' | 'current-password' | 'new-password';
}) {
  const s = useStyles();
  const c = useTheme();
  return (
    <View style={s.field}>
      <Label>{label}</Label>
      <TextInput
        value={value}
        onChangeText={onChange}
        secureTextEntry={secure}
        keyboardType={keyboard}
        autoComplete={autoComplete}
        autoCapitalize="none"
        autoCorrect={false}
        placeholderTextColor={c.dim}
        style={s.input}
        accessibilityLabel={label}
      />
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  screen: { flex: 1, backgroundColor: c.bg },
  content: { paddingHorizontal: 18, paddingBottom: 56, gap: 18 },
  back: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  backText: { color: c.accentInk, fontFamily: F.monoBold, fontSize: 14 },
  title: { color: c.accentInk, fontFamily: F.head, fontSize: 40, lineHeight: 46, letterSpacing: -0.8 },
  rule: { width: 28, height: 2, backgroundColor: c.brick, marginTop: 6 },
  field: { gap: 2, paddingTop: 12 },
  input: {
    color: c.text,
    fontFamily: F.mono,
    fontSize: 17,
    minHeight: 44,
    borderBottomWidth: 1.5,
    borderBottomColor: c.text,
    paddingHorizontal: 2,
  },
  btn: { marginVertical: 12 },
}));
