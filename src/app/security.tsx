import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, TextInput } from 'react-native';

import { Button, H, Label, P, Panel, useInputStyle } from '@/components/kit';
import { clearAllData } from '@/db';
import { authService, useAuth } from '@/lib/auth';
import { makeStyles, useTheme } from '@/theme';

/** Security: change email, change password, and wipe this phone. */
export default function SecurityScreen() {
  const s = useStyles();
  const c = useTheme();
  const input = useInputStyle();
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
      <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
        <Panel>
          <H>Email</H>
          <Label>Now: {user?.email}</Label>
          <TextInput
            value={email}
            onChangeText={setEmail}
            placeholder="New email"
            placeholderTextColor={c.dim}
            autoCapitalize="none"
            keyboardType="email-address"
            autoComplete="email"
            style={input.input}
            accessibilityLabel="New email"
          />
          <Button title="Change email" kind="secondary" onPress={changeEmail} disabled={!validEmail} busy={busy === 'email'} />
        </Panel>

        <Panel>
          <H>Password</H>
          <TextInput
            value={current}
            onChangeText={setCurrent}
            placeholder="Current password"
            placeholderTextColor={c.dim}
            secureTextEntry
            autoComplete="current-password"
            style={input.input}
            accessibilityLabel="Current password"
          />
          <TextInput
            value={next}
            onChangeText={setNext}
            placeholder="New password (6+ characters)"
            placeholderTextColor={c.dim}
            secureTextEntry
            autoComplete="new-password"
            style={input.input}
            accessibilityLabel="New password"
          />
          <TextInput
            value={confirm}
            onChangeText={setConfirm}
            placeholder="New password again"
            placeholderTextColor={c.dim}
            secureTextEntry
            autoComplete="new-password"
            style={input.input}
            accessibilityLabel="Confirm new password"
          />
          <Button title="Change password" kind="secondary" onPress={changePassword} disabled={!validPw} busy={busy === 'password'} />
          {kind === 'local' ? (
            <Label>Offline account: the password only protects this phone’s login. {/* TODO(auth) */}</Label>
          ) : null}
        </Panel>

        <Panel>
          <H>Your data</H>
          <P dim>
            Your runs live on this phone first. {kind === 'supabase' ? 'Sync copies finished runs and sounds to your account; points inside privacy zones never leave the phone.' : 'Nothing leaves this phone with an offline account.'}
          </P>
          <Button title="Delete everything on this phone" kind="danger" onPress={wipe} />
          {/* TODO(account): delete the server-side account too (needs a Supabase edge function). */}
        </Panel>

        <Button title="Done" kind="ghost" onPress={() => router.back()} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const useStyles = makeStyles((c) => ({
  screen: { flex: 1, backgroundColor: c.bg },
  content: { paddingHorizontal: 18, paddingTop: 12, paddingBottom: 48, gap: 16 },
}));
