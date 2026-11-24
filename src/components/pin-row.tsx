import { Image } from 'expo-image';
import { Alert, Pressable, Text, View } from 'react-native';

import type { Pin } from '@/db/types';
import { stateOf, UNLOCK_RADIUS_M, usePins } from '@/lib/pins';
import { relativeTime } from '@/lib/time';
import { F, makeStyles, useTheme } from '@/theme';

import { Label } from './kit';

const TYPE_LABEL = { sound: 'Sound', photo: 'Photo', note: 'Note' } as const;

/**
 * One pin. Sounds play when unlocked; locked ones tease (length, category, author) but never
 * spoil the content (rule 6). Long-press deletes your own.
 */
export function PinRow({ pin, away }: { pin: Pin; away?: string }) {
  const s = useStyles();
  const c = useTheme();
  const { playingId, play, stopPlayback, remove } = usePins();
  const st = stateOf(pin);
  const playing = playingId === pin.id;

  function onPress() {
    if (pin.type !== 'sound') return;
    if (st === 'locked') {
      Alert.alert('Locked', `Go to this spot to unlock it. It opens within ${UNLOCK_RADIUS_M} m${away ? `; you're ${away} away` : ''}.`);
      return;
    }
    if (playing) stopPlayback();
    else play(pin);
  }

  function onLong() {
    Alert.alert('Delete this pin?', 'It will be removed from this phone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => remove(pin) },
    ]);
  }

  const title =
    pin.type === 'note'
      ? st === 'locked'
        ? 'A note'
        : `“${pin.text ?? ''}”`
      : pin.type === 'sound'
        ? playing
          ? 'Playing…'
          : `${Math.round(pin.duration_s ?? 0)}s sound`
        : 'A photo';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${TYPE_LABEL[pin.type]}, ${st}. ${title}`}
      accessibilityHint="Long press to delete"
      onPress={onPress}
      onLongPress={onLong}
      style={({ pressed }) => [s.row, playing && s.playing, pressed && { opacity: 0.75 }]}>
      <View style={[s.stamp, st === 'locked' ? s.locked : st === 'unlocked' ? s.ready : s.heard]}>
        <Text style={[s.glyph, st === 'heard' && { color: c.onAccent }]}>
          {st === 'locked' ? '·' : pin.type === 'sound' ? '♪' : pin.type === 'photo' ? '▣' : '✎'}
        </Text>
      </View>
      {pin.type === 'photo' && pin.file_uri && st !== 'locked' ? (
        <Image source={{ uri: pin.file_uri }} style={s.thumb} contentFit="cover" accessibilityIgnoresInvertColors />
      ) : null}
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={s.title} numberOfLines={2}>
          {title}
        </Text>
        <Label numberOfLines={1}>
          {[pin.category, pin.visibility, relativeTime(pin.created_at), away].filter(Boolean).join(' · ')}
        </Label>
      </View>
      {pin.type === 'sound' ? (
        <Label color={st === 'locked' ? c.dim : c.accentInk}>{st === 'locked' ? 'Locked' : playing ? 'Stop' : 'Play'}</Label>
      ) : null}
    </Pressable>
  );
}

const useStyles = makeStyles((c) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 60,
    padding: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: c.line,
    backgroundColor: c.panel,
  },
  playing: { backgroundColor: c.accentSoft },
  stamp: { width: 26, height: 26, borderRadius: 3, borderWidth: 2.5, alignItems: 'center', justifyContent: 'center' },
  locked: { borderColor: c.locked, borderStyle: 'dashed', backgroundColor: c.panel },
  ready: { borderColor: c.brick, backgroundColor: c.unlocked },
  heard: { borderColor: c.panel, backgroundColor: c.heard },
  glyph: { color: c.text, fontSize: 13 },
  thumb: { width: 48, height: 48, borderRadius: 4 },
  title: { color: c.text, fontFamily: F.body, fontSize: 16 },
}));
