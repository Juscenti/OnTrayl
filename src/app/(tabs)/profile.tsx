import type { Session } from '@supabase/supabase-js';
import * as Location from 'expo-location';
import { useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, C, F, H, inputStyle, Label, P, Panel, Row, Segmented, Title } from '@/components/kit';
import { DEFAULT_ZONE_RADIUS_M, usePrivacyZones } from '@/lib/privacy';
import { supabase } from '@/lib/supabase';
import { syncAll } from '@/lib/sync';

export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: 40, gap: 16 }}>
      <Title eyebrow="Your running passport">You</Title>
      <Account />
      <Zones />
    </ScrollView>
  );
}

function Account() {
  const [session, setSession] = useState<Session | null>(null);
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!supabase || !session) return;
    supabase
      .from('profiles')
      .select('username')
      .eq('id', session.user.id)
      .single()
      .then(({ data }) => setUsername(data?.username ?? ''));
  }, [session]);

  if (!supabase) {
    return (
      <Panel>
        <H>Account</H>
        <P dim>
          Accounts and sync turn on once the Supabase backend exists. Add EXPO_PUBLIC_SUPABASE_URL and
          EXPO_PUBLIC_SUPABASE_KEY to .env.local. Until then everything is saved on this phone only.
        </P>
      </Panel>
    );
  }
  const sb = supabase;

  async function submit() {
    setBusy(true);
    const { error } =
      mode === 'in'
        ? await sb.auth.signInWithPassword({ email: email.trim(), password })
        : await sb.auth.signUp({ email: email.trim(), password });
    setBusy(false);
    if (error) Alert.alert(mode === 'in' ? 'Sign in failed' : 'Sign up failed', error.message);
    else if (mode === 'up') Alert.alert('Check your email', 'Confirm your address, then sign in.');
  }

  async function saveUsername() {
    if (!session) return;
    const { error } = await sb.from('profiles').update({ username: username.trim() || null }).eq('id', session.user.id);
    Alert.alert(error ? 'Could not save' : 'Saved', error?.message);
  }

  async function sync() {
    setBusy(true);
    try {
      const r = await syncAll();
      Alert.alert(
        'Synced',
        `${r.runs} runs and ${r.clips} clips uploaded.` +
          (r.skippedClips ? ` ${r.skippedClips} clips inside privacy zones stayed on this phone.` : ''),
      );
    } catch (e) {
      Alert.alert('Sync failed', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  if (session) {
    return (
      <Panel>
        <H>Account</H>
        <Label>{session.user.email}</Label>
        <TextInput
          value={username}
          onChangeText={setUsername}
          placeholder="Username"
          placeholderTextColor={C.dim}
          autoCapitalize="none"
          style={styles.input}
          accessibilityLabel="Username"
        />
        <Row>
          <Button title="Save name" kind="secondary" onPress={saveUsername} style={{ flex: 1 }} />
          <Button title="Sync now" onPress={sync} busy={busy} style={{ flex: 1 }} />
        </Row>
        <Button title="Sign out" kind="secondary" onPress={() => sb.auth.signOut()} />
      </Panel>
    );
  }

  return (
    <Panel>
      <H>Account</H>
      <Segmented
        value={mode}
        onChange={setMode}
        options={[
          { value: 'in', label: 'Sign in' },
          { value: 'up', label: 'Create account' },
        ]}
      />
      <TextInput
        value={email}
        onChangeText={setEmail}
        placeholder="Email"
        placeholderTextColor={C.dim}
        autoCapitalize="none"
        keyboardType="email-address"
        autoComplete="email"
        style={styles.input}
        accessibilityLabel="Email"
      />
      <TextInput
        value={password}
        onChangeText={setPassword}
        placeholder="Password"
        placeholderTextColor={C.dim}
        secureTextEntry
        autoComplete={mode === 'in' ? 'current-password' : 'new-password'}
        style={styles.input}
        accessibilityLabel="Password"
      />
      <Button
        title={mode === 'in' ? 'Sign in' : 'Create account'}
        onPress={submit}
        busy={busy}
        disabled={!email || password.length < 6}
      />
    </Panel>
  );
}

const RADII = [100, 200, 400];

function Zones() {
  const { zones, refresh, add, remove } = usePrivacyZones();
  const [radius, setRadius] = useState(String(DEFAULT_ZONE_RADIUS_M));
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    refresh();
  }, [refresh]);

  async function addHere() {
    setBusy(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') return;
      const l = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      await add({
        name: zones.length === 0 ? 'Home' : `Zone ${zones.length + 1}`,
        lat: l.coords.latitude,
        lng: l.coords.longitude,
        radius_m: Number(radius),
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel>
      <H>Privacy zones</H>
      <P dim>
        Parts of a run inside a zone never leave your phone, and clips recorded there aren’t shared. Add one
        while standing at home or work.
      </P>
      {zones.map((z) => (
        <View key={z.id} style={styles.zone}>
          <View style={{ flex: 1 }}>
            <Text style={styles.zoneName}>{z.name}</Text>
            <Label>{Math.round(z.radius_m)} m radius · trimmed from shares</Label>
          </View>
          <Button title="Remove" kind="secondary" onPress={() => remove(z.id)} />
        </View>
      ))}
      <Segmented
        value={radius}
        onChange={setRadius}
        options={RADII.map((r) => ({ value: String(r), label: `${r} m` }))}
      />
      <Button title="Add a zone where I am" onPress={addHere} busy={busy} />
    </Panel>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg, paddingHorizontal: 16 },
  input: inputStyle,
  zone: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: C.line,
    paddingTop: 12,
  },
  zoneName: { color: C.accent, fontFamily: F.serif, fontSize: 18 },
});
