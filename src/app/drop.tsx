import { requireOptionalNativeModule } from 'expo';
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { Button, Chip, Label, P, Segmented, useInputStyle } from '@/components/kit';
import { Taped } from '@/components/scrapbook';
import type { PinType, Visibility } from '@/db/types';
import { assertSpeedOk, CATEGORIES, currentPlace, MAX_CLIP_S, NOTE_MAX, SpeedGateError, usePins } from '@/lib/pins';
import { useRunStore } from '@/store/run-store';
import { F, makeStyles, useTheme } from '@/theme';

type ImagePicker = typeof import('expo-image-picker');
/** expo-image-picker is native; dev builds made before it was added don't have it. */
function imagePicker(): ImagePicker | null {
  if (!requireOptionalNativeModule('ExponentImagePicker')) return null;
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- must stay lazy (see above)
  return require('expo-image-picker') as ImagePicker;
}

/**
 * Drop something here (brief §6): a sound (≤30 s), a photo or a short note, pinned to where you
 * are. Works mid-run (from the pause sheet) and from Home without starting a run.
 * Speed gate: blocked above 25 km/h; standing still is always fine.
 */
export default function DropScreen() {
  const s = useStyles();
  const c = useTheme();
  const input = useInputStyle();
  const params = useLocalSearchParams<{ type?: PinType }>();
  const running = useRunStore((st) => st.run != null);
  const [type, setType] = useState<PinType>(params.type ?? 'sound');
  const [category, setCategory] = useState<string | null>(null);
  const [visibility, setVisibility] = useState<Visibility>('private');
  const [note, setNote] = useState('');
  const [photo, setPhoto] = useState<string | null>(null);
  const [clip, setClip] = useState<{ uri: string; durationS: number } | null>(null);
  const [saving, setSaving] = useState(false);
  const [gate, setGate] = useState<string | null>(null);

  // Check the speed gate up front so the runner isn't asked to record something they can't drop.
  useEffect(() => {
    currentPlace()
      .then((p) => assertSpeedOk(p.speed))
      .catch((e) => e instanceof SpeedGateError && setGate(e.message));
  }, []);

  const ready = type === 'sound' ? !!clip : type === 'photo' ? !!photo : note.trim().length > 0;

  async function save() {
    setSaving(true);
    try {
      await usePins.getState().drop({
        type,
        fileUri: type === 'sound' ? clip?.uri : type === 'photo' ? photo : null,
        durationS: type === 'sound' ? clip?.durationS : null,
        text: type === 'note' ? note.trim() : null,
        category,
        visibility,
      });
      router.back();
    } catch (e) {
      if (e instanceof SpeedGateError) setGate(e.message);
      else Alert.alert('Could not drop it', e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  }

  if (gate) {
    return (
      <View style={[s.root, s.center]}>
        <Text style={s.gateBig}>Looks like you’re in a vehicle</Text>
        <P dim style={{ textAlign: 'center' }}>
          Dropping is paused above 25 km/h. Stop somewhere, then try again.
        </P>
        <Button title="Try again" kind="secondary" onPress={() => setGate(null)} />
        <Button title="Close" kind="ghost" onPress={() => router.back()} />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView style={s.root} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
        <P dim>
          Pinned to exactly where you are{running ? ', and to this run' : ''}. Others only find it when they’re here.
        </P>
        <Segmented<PinType>
          value={type}
          onChange={(t) => {
            setType(t);
            setCategory(null);
          }}
          options={[
            { value: 'sound', label: 'Sound' },
            { value: 'photo', label: 'Photo' },
            { value: 'note', label: 'Note' },
          ]}
        />

        {type === 'sound' && <SoundRecorder clip={clip} onClip={setClip} />}
        {type === 'photo' && <PhotoPicker uri={photo} onPick={setPhoto} />}
        {type === 'note' && (
          <View style={{ gap: 4 }}>
            <TextInput
              value={note}
              onChangeText={(t) => setNote(t.slice(0, NOTE_MAX))}
              placeholder="the view up here is unreal"
              placeholderTextColor={c.dim}
              multiline
              style={[input.input, { minHeight: 96, paddingTop: 12, textAlignVertical: 'top' }]}
              accessibilityLabel="Note"
              autoFocus
            />
            <Label style={{ textAlign: 'right' }}>
              {note.length}/{NOTE_MAX}
            </Label>
          </View>
        )}

        <Label>Category</Label>
        <View style={s.chips}>
          {CATEGORIES[type].map((cat) => (
            <Chip key={cat} label={cat} on={category === cat} onPress={() => setCategory(category === cat ? null : cat)} />
          ))}
        </View>

        <Label>Who can find it</Label>
        <Segmented<Visibility>
          value={visibility}
          onChange={setVisibility}
          options={[
            { value: 'public', label: 'Public' },
            { value: 'friends', label: 'Friends' },
            { value: 'private', label: 'Just me' },
          ]}
        />

        <Button title="Drop it here" onPress={save} busy={saving} disabled={!ready} style={{ minHeight: 64, marginTop: 6 }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function SoundRecorder({
  clip,
  onClip,
}: {
  clip: { uri: string; durationS: number } | null;
  onClip: (c: { uri: string; durationS: number } | null) => void;
}) {
  const s = useStyles();
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const state = useAudioRecorderState(recorder, 200);
  const [ready, setReady] = useState(false);
  const stopping = useRef(false);

  useEffect(() => {
    (async () => {
      const perm = await requestRecordingPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Microphone needed', 'Allow microphone access to record a sound.');
        return;
      }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true, interruptionMode: 'duckOthers' });
      setReady(true);
    })();
    return () => {
      setAudioModeAsync({ allowsRecording: false, interruptionMode: 'mixWithOthers' }).catch(() => {});
    };
  }, []);

  async function startRec() {
    onClip(null);
    usePins.getState().stopPlayback();
    await recorder.prepareToRecordAsync();
    recorder.record({ forDuration: MAX_CLIP_S });
  }

  async function stopRec() {
    if (stopping.current) return;
    stopping.current = true;
    try {
      const durationS = recorder.getStatus().durationMillis / 1000;
      await recorder.stop();
      if (recorder.uri && durationS >= 1) onClip({ uri: recorder.uri, durationS });
      else Alert.alert('Too short', 'Record at least a second.');
    } finally {
      stopping.current = false;
    }
  }

  // The recorder stops itself at the time limit.
  const was = useRef(false);
  useEffect(() => {
    if (was.current && !state.isRecording && !clip) stopRec();
    was.current = state.isRecording;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.isRecording]);

  const secs = state.isRecording ? state.durationMillis / 1000 : (clip?.durationS ?? 0);
  return (
    <View style={s.recBox}>
      <Text style={s.recTime}>
        {secs.toFixed(1)}
        <Text style={s.recOf}> / {MAX_CLIP_S}s</Text>
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={state.isRecording ? 'Stop recording' : clip ? 'Record again' : 'Start recording'}
        disabled={!ready}
        onPress={state.isRecording ? stopRec : startRec}
        style={({ pressed }) => [s.recRing, { opacity: !ready ? 0.4 : pressed ? 0.8 : 1 }]}>
        <View style={state.isRecording ? s.recStop : s.recDot} />
      </Pressable>
      <Label>{state.isRecording ? 'Tap to stop' : clip ? 'Recorded · tap to redo' : 'Tap to record'}</Label>
    </View>
  );
}

function PhotoPicker({ uri, onPick }: { uri: string | null; onPick: (u: string) => void }) {
  const s = useStyles();
  const picker = imagePicker();
  if (!picker) {
    return <P dim>Photos need a newer build of the app. Notes and sounds work now.</P>;
  }
  const ip = picker;

  async function take(fromCamera: boolean) {
    const perm = fromCamera ? await ip.requestCameraPermissionsAsync() : await ip.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permission needed', fromCamera ? 'Allow camera access to take a photo.' : 'Allow photo access.');
      return;
    }
    const opts = { mediaTypes: ['images' as const], quality: 0.7, allowsEditing: false };
    const r = fromCamera ? await ip.launchCameraAsync(opts) : await ip.launchImageLibraryAsync(opts);
    if (!r.canceled && r.assets[0]) onPick(r.assets[0].uri);
  }

  return (
    <View style={{ gap: 10 }}>
      {uri ? (
        <Taped style={{ marginTop: 6 }}>
          <Image source={{ uri }} style={s.photo} contentFit="cover" accessibilityLabel="Selected photo" />
        </Taped>
      ) : null}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button title={uri ? 'Retake' : 'Take a photo'} onPress={() => take(true)} style={{ flex: 1 }} />
        <Button title="Library" kind="secondary" onPress={() => take(false)} style={{ flex: 1 }} />
      </View>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.bg },
  content: { paddingVertical: 20, paddingHorizontal: 24, gap: 14, paddingBottom: 40 },
  center: { alignItems: 'center', justifyContent: 'center', padding: 28, gap: 14 },
  gateBig: { color: c.brick, fontFamily: F.displayBold, fontSize: 30, lineHeight: 36, textAlign: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  recBox: {
    alignItems: 'center',
    gap: 12,
    padding: 18,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: c.line,
    backgroundColor: c.panel,
  },
  recTime: { color: c.text, fontFamily: F.display, fontSize: 48, lineHeight: 56, fontVariant: ['tabular-nums'] },
  recOf: { color: c.dim, fontFamily: F.mono, fontSize: 15 },
  recRing: {
    width: 96,
    height: 96,
    borderRadius: 48,
    borderWidth: 3,
    borderColor: c.brick,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recDot: { width: 70, height: 70, borderRadius: 35, backgroundColor: c.brick },
  recStop: { width: 34, height: 34, borderRadius: 4, backgroundColor: c.brick },
  photo: { width: '100%', aspectRatio: 4 / 3, borderRadius: 8, backgroundColor: c.panelHi },
}));
