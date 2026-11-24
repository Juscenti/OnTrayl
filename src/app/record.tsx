import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import * as Location from 'expo-location';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { Button, C, F, Label, P } from '@/components/kit';
import { MAX_CLIP_S, UNLOCK_RADIUS_M, useSoundmarks } from '@/lib/soundmarks';
import { useRunStore } from '@/store/run-store';

export default function RecordClip() {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const state = useAudioRecorderState(recorder, 250);
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const stopping = useRef(false);

  useEffect(() => {
    (async () => {
      const perm = await requestRecordingPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Microphone needed', 'Allow microphone access to record a clip.');
        router.back();
        return;
      }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      setReady(true);
    })();
    return () => {
      setAudioModeAsync({ allowsRecording: false }).catch(() => {});
    };
  }, []);

  const seconds = state.durationMillis / 1000;

  async function startRec() {
    useSoundmarks.getState().stopPlayback();
    await recorder.prepareToRecordAsync();
    recorder.record({ forDuration: MAX_CLIP_S });
  }

  async function finish() {
    if (stopping.current) return;
    stopping.current = true;
    setSaving(true);
    try {
      const duration = recorder.getStatus().durationMillis / 1000;
      await recorder.stop();
      const uri = recorder.uri;
      if (!uri || duration < 1) {
        Alert.alert('Too short', 'Record at least a second.');
        return;
      }
      const run = useRunStore.getState();
      let at = run.lastFix ?? run.points[run.points.length - 1] ?? null;
      if (!at) {
        const l = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
        at = { lat: l.coords.latitude, lng: l.coords.longitude } as typeof at;
      }
      await useSoundmarks.getState().save(uri, duration, at!, run.run?.id ?? null);
      router.back();
    } catch (e) {
      Alert.alert('Could not save the clip', String(e));
    } finally {
      stopping.current = false;
      setSaving(false);
    }
  }

  // The recorder stops itself at the time limit; save when that happens.
  const wasRecording = useRef(false);
  useEffect(() => {
    if (wasRecording.current && !state.isRecording && seconds > 0) finish();
    wasRecording.current = state.isRecording;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.isRecording]);

  return (
    <View style={styles.container}>
      <P dim>
        Your clip is pinned to where you’re standing. Others will only hear it within {UNLOCK_RADIUS_M} m of this
        spot.
      </P>
      <View style={styles.meter}>
        <Label color={state.isRecording ? C.brick : C.dim}>{state.isRecording ? '● Recording' : 'Ready'}</Label>
        <Text style={styles.time}>
          {seconds.toFixed(1)}
          <Text style={styles.of}> / {MAX_CLIP_S}s</Text>
        </Text>
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${Math.min(100, (seconds / MAX_CLIP_S) * 100)}%` }]} />
        </View>
        {/* The big record button from the designs: brick circle, tap to start, tap again to save. */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={state.isRecording ? 'Stop and save' : 'Start recording'}
          disabled={!ready || saving}
          onPress={state.isRecording ? finish : startRec}
          style={({ pressed }) => [styles.recRing, { opacity: !ready || saving ? 0.4 : pressed ? 0.8 : 1 }]}>
          <View style={state.isRecording ? styles.recStop : styles.recDot} />
        </Pressable>
        <Label>{state.isRecording ? 'Tap to stop and pin it here' : 'Tap to record'}</Label>
      </View>
      <Button title="Cancel" kind="secondary" onPress={() => router.back()} disabled={saving} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg, padding: 20, gap: 20 },
  meter: {
    backgroundColor: C.panel,
    borderWidth: 1,
    borderColor: C.line,
    borderRadius: 10,
    padding: 20,
    gap: 14,
    alignItems: 'center',
  },
  time: { color: C.text, fontFamily: F.display, fontSize: 56, lineHeight: 66, fontVariant: ['tabular-nums'] },
  of: { color: C.dim, fontFamily: F.mono, fontSize: 16 },
  track: { alignSelf: 'stretch', height: 6, borderRadius: 3, backgroundColor: C.panelHi, overflow: 'hidden' },
  fill: { height: 6, backgroundColor: C.brick },
  recRing: {
    width: 104,
    height: 104,
    borderRadius: 52,
    borderWidth: 3,
    borderColor: C.brick,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  recDot: { width: 76, height: 76, borderRadius: 38, backgroundColor: C.brick },
  recStop: { width: 38, height: 38, borderRadius: 4, backgroundColor: C.brick },
});
