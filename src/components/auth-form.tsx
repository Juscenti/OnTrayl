import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Splotch } from '@/components/splotch';
import { authService, useAuth } from '@/lib/auth';
import { F, light as c } from '@/theme';

/** Shared V1-style form for Log in and Sign up. */
export function AuthForm({ mode }: { mode: 'login' | 'signup' }) {
  const insets = useSafeAreaInsets();
  const { logIn, signUp } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const signup = mode === 'signup';
  const valid = /\S+@\S+\.\S+/.test(email) && password.length >= 6 && (!signup || name.trim().length > 0);

  async function submit() {
    setBusy(true);
    try {
      if (signup) {
        const { needsConfirm } = await signUp(email, password, name);
        if (needsConfirm) {
          Alert.alert('Check your email', 'Confirm your address, then log in.', [
            { text: 'OK', onPress: () => router.replace('/login') },
          ]);
        }
      } else {
        await logIn(email, password);
      }
      // On success the root layout's guard swaps to the app.
    } catch (e) {
      Alert.alert(signup ? 'Sign up failed' : 'Log in failed', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={[styles.root, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 24 }]}
        keyboardShouldPersistTaps="handled">
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.back()} hitSlop={12} style={styles.back}>
          <Text style={styles.backText}>← back</Text>
        </Pressable>
        <View style={styles.redBlock} />
        <Text style={styles.title} accessibilityRole="header">
          {signup ? 'JOIN THE\nRUN' : 'WELCOME\nBACK'}
        </Text>
        <Text style={styles.sub}>{signup ? 'every run writes a longer story' : 'your ghosts missed you'}</Text>

        <View style={styles.form}>
          {signup && <Field label="Name" value={name} onChange={setName} autoComplete="name" />}
          <Field label="Email" value={email} onChange={setEmail} keyboard="email-address" autoComplete="email" />
          <Field
            label="Password"
            value={password}
            onChange={setPassword}
            secure
            autoComplete={signup ? 'new-password' : 'current-password'}
            onSubmit={valid ? submit : undefined}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: !valid || busy }}
            disabled={!valid || busy}
            onPress={submit}
            style={({ pressed }) => [styles.stampOuter, (!valid || busy) && { opacity: 0.45 }, pressed && { opacity: 0.8 }]}>
            <Splotch color={c.brick} seed={`auth:${mode}`} style={{ flexGrow: 1 }} bodyStyle={styles.stamp}>
              <Text style={styles.stampText}>{busy ? '…' : signup ? 'SIGN UP' : 'LOG IN'}</Text>
            </Splotch>
          </Pressable>
          <Pressable accessibilityRole="link" onPress={() => router.replace(signup ? '/login' : '/signup')} hitSlop={8}>
            <Text style={styles.switch}>{signup ? 'Already have an account? Log in' : 'New here? Sign up'}</Text>
          </Pressable>
          {authService().kind === 'local' ? (
            <Text style={styles.note}>
              Offline account: it lives on this phone only.{/* TODO(auth): remove once Supabase is the only path */}
            </Text>
          ) : null}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Field({
  label,
  value,
  onChange,
  secure,
  keyboard,
  autoComplete,
  onSubmit,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  secure?: boolean;
  keyboard?: 'email-address';
  autoComplete?: 'name' | 'email' | 'new-password' | 'current-password';
  onSubmit?: () => void;
}) {
  return (
    <View style={{ gap: 4 }}>
      <Text style={styles.label}>{label.toUpperCase()}</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        secureTextEntry={secure}
        keyboardType={keyboard}
        autoComplete={autoComplete}
        autoCapitalize={label === 'Name' ? 'words' : 'none'}
        autoCorrect={false}
        accessibilityLabel={label}
        onSubmitEditing={onSubmit}
        returnKeyType={onSubmit ? 'go' : 'next'}
        style={styles.input}
        placeholderTextColor={c.dim}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexGrow: 1, paddingHorizontal: 24, backgroundColor: c.bg },
  back: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' },
  backText: { fontFamily: F.mono, fontSize: 14, color: c.text },
  redBlock: {
    position: 'absolute',
    right: -50,
    top: 40,
    width: 180,
    height: 140,
    backgroundColor: c.brick,
    borderBottomLeftRadius: 120,
    transform: [{ rotate: '12deg' }],
  },
  title: { fontFamily: F.zine, fontSize: 48, lineHeight: 52, color: c.accent, marginTop: 36 },
  sub: { fontFamily: F.serifItalic, fontSize: 20, color: c.brick, marginTop: 6 },
  form: { gap: 18, marginTop: 36 },
  label: { fontFamily: F.mono, fontSize: 11, letterSpacing: 1.2, color: c.dim },
  input: {
    fontFamily: F.mono,
    fontSize: 17,
    color: c.text,
    minHeight: 48,
    borderBottomWidth: 1.5,
    borderBottomColor: c.text,
    paddingHorizontal: 2,
  },
  stampOuter: { marginTop: 8, minHeight: 64, marginHorizontal: 6 },
  stamp: { minHeight: 64, alignItems: 'center', justifyContent: 'center' },
  stampText: { fontFamily: F.zine, fontSize: 28, color: c.onAccent, letterSpacing: 2 },
  switch: { fontFamily: F.mono, fontSize: 13, color: c.accent, textAlign: 'center', textDecorationLine: 'underline' },
  note: { fontFamily: F.mono, fontSize: 11, color: c.dim, textAlign: 'center' },
});
