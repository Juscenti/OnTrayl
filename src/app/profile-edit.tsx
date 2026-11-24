import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, TextInput, View } from 'react-native';

import { Polaroid } from '@/components/avatar';
import { Button, Label, P, Row, useInputStyle } from '@/components/kit';
import { pickPhoto } from '@/lib/image-picker';
import { useProfile } from '@/store/profile';
import { makeStyles, useTheme } from '@/theme';

const BIO_MAX = 160;
const NICK_MAX = 24;

/** Edit profile: photo, name, nickname and bio. */
export default function EditProfile() {
  const s = useStyles();
  const c = useTheme();
  const input = useInputStyle();
  const { profile, save, setAvatar } = useProfile();
  const [name, setName] = useState(profile?.display_name ?? '');
  const [nick, setNick] = useState(profile?.nickname ?? '');
  const [bio, setBio] = useState(profile?.bio ?? '');
  const [busy, setBusy] = useState(false);

  async function photo(fromCamera: boolean) {
    const r = await pickPhoto(fromCamera, true);
    if (r === 'unavailable') Alert.alert('Not in this build', 'Profile photos need a newer build of the app.');
    else if (r === 'denied') Alert.alert('Permission needed', fromCamera ? 'Allow camera access.' : 'Allow photo access.');
    else if (r) await setAvatar(r);
  }

  async function done() {
    setBusy(true);
    try {
      await save({ display_name: name.trim() || null, nickname: nick.trim() || null, bio: bio.trim() || null });
      router.back();
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
        <View style={s.photoRow}>
          <Polaroid uri={profile?.avatar_uri ?? null} name={name || profile?.display_name || null} size={112} />
          <View style={{ flex: 1, gap: 8 }}>
            <Button title="Take photo" kind="secondary" onPress={() => photo(true)} />
            <Button title="Library" kind="secondary" onPress={() => photo(false)} />
            {profile?.avatar_uri ? <Button title="Remove" kind="ghost" onPress={() => setAvatar(null)} /> : null}
          </View>
        </View>

        <Label>Name</Label>
        <TextInput value={name} onChangeText={setName} placeholder="Your name" placeholderTextColor={c.dim} style={input.input} autoComplete="name" accessibilityLabel="Name" />

        <Label>Nickname</Label>
        <TextInput
          value={nick}
          onChangeText={(t) => setNick(t.slice(0, NICK_MAX))}
          placeholder="What your running partners call you"
          placeholderTextColor={c.dim}
          style={input.input}
          accessibilityLabel="Nickname"
        />

        <Label>Bio</Label>
        <TextInput
          value={bio}
          onChangeText={(t) => setBio(t.slice(0, BIO_MAX))}
          placeholder="Early riser. Chasing a sub-25 5K. Will stop for dogs."
          placeholderTextColor={c.dim}
          multiline
          style={[input.input, { minHeight: 96, paddingTop: 12, textAlignVertical: 'top' }]}
          accessibilityLabel="Bio"
        />
        <Label style={{ textAlign: 'right' }}>
          {bio.length}/{BIO_MAX}
        </Label>
        <P dim>Your name, nickname, bio and photo are what running partners see. Never your location.</P>

        <Row>
          <Button title="Cancel" kind="secondary" onPress={() => router.back()} style={{ flex: 1 }} />
          <Button title="Save" onPress={done} busy={busy} style={{ flex: 1 }} />
        </Row>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const useStyles = makeStyles((c) => ({
  screen: { flex: 1, backgroundColor: c.bg },
  content: { paddingHorizontal: 24, paddingTop: 20, paddingBottom: 48, gap: 10 },
  photoRow: { flexDirection: 'row', alignItems: 'center', gap: 22, marginBottom: 10, marginTop: 6 },
}));
