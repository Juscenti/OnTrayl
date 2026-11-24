import { Camera, LocationPuck, MapView } from '@/components/mapbox';
import * as Location from 'expo-location';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, C, F, Label, P, Ticket, Title } from '@/components/kit';
import { MAP_STYLE, SoundmarkPins } from '@/components/map-layers';
import { useProximity } from '@/hooks/use-proximity';
import type { Soundmark } from '@/lib/db';
import { formatDate, formatDistance, haversine, type LatLng } from '@/lib/geo';
import { stateOf, UNLOCK_RADIUS_M, useSoundmarks } from '@/lib/soundmarks';

const STATE_LABEL = { locked: 'Locked', unlocked: 'Ready', heard: 'Heard' } as const;
const STATE_COLOR = { locked: C.locked, unlocked: C.mustardInk, heard: C.heard } as const;

/** A tiny postage-stamp swatch: hollow when locked, mustard when ready, green when heard. */
function StampDot({ state, size = 12 }: { state: keyof typeof STATE_LABEL; size?: number }) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: 2,
        borderWidth: 2,
        borderStyle: state === 'locked' ? 'dashed' : 'solid',
        borderColor: state === 'locked' ? C.locked : state === 'unlocked' ? C.brick : C.heard,
        backgroundColor: state === 'locked' ? 'transparent' : state === 'unlocked' ? C.unlocked : C.heard,
      }}
    />
  );
}

export default function SoundsScreen() {
  const insets = useSafeAreaInsets();
  const { items, playingId, play, stopPlayback, remove } = useSoundmarks();
  const [here, setHere] = useState<LatLng | null>(null);
  useProximity();

  useEffect(() => {
    let sub: Location.LocationSubscription | null = null;
    Location.getForegroundPermissionsAsync().then(async ({ status }) => {
      if (status !== 'granted') return;
      sub = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.Balanced, timeInterval: 5000, distanceInterval: 5 },
        (l) => setHere({ lat: l.coords.latitude, lng: l.coords.longitude }),
      );
    });
    return () => sub?.remove();
  }, []);

  const sorted = useMemo(() => {
    if (!here) return items;
    return [...items].sort((a, b) => haversine(here, a) - haversine(here, b));
  }, [items, here]);

  function onPin(id: number) {
    const s = items.find((x) => x.id === id);
    if (s) onItem(s);
  }

  function onItem(s: Soundmark) {
    if (!s.unlocked_at) {
      const d = here ? formatDistance(haversine(here, s)) : 'some distance';
      Alert.alert('Locked', `Go to this spot to unlock it. You're ${d} away; it opens within ${UNLOCK_RADIUS_M} m.`);
      return;
    }
    if (playingId === s.id) stopPlayback();
    else play(s);
  }

  function onLong(s: Soundmark) {
    Alert.alert('Delete this clip?', 'It will be removed from this phone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => remove(s) },
    ]);
  }

  const counts = items.reduce(
    (acc, s) => ({ ...acc, [stateOf(s)]: acc[stateOf(s)] + 1 }),
    { locked: 0, unlocked: 0, heard: 0 },
  );

  return (
    <View style={styles.container}>
      <View style={styles.map}>
        <MapView
          style={StyleSheet.absoluteFill}
          styleURL={MAP_STYLE}
          scaleBarEnabled={false}
          logoPosition={{ bottom: 6, right: 6 }}
          attributionPosition={{ bottom: 6, left: 6 }}>
          <Camera followUserLocation followZoomLevel={15} followPitch={0} />
          <LocationPuck />
          <SoundmarkPins items={items} onPress={onPin} />
        </MapView>
        <View style={[styles.legend, { top: insets.top + 8 }]}>
          {(['locked', 'unlocked', 'heard'] as const).map((k) => (
            <View key={k} style={styles.legendItem}>
              <StampDot state={k} />
              <Text style={styles.legendText}>
                {STATE_LABEL[k]} {counts[k]}
              </Text>
            </View>
          ))}
        </View>
      </View>

      <View style={styles.sheet}>
        <View style={styles.sheetHead}>
          <View style={{ flex: 1 }}>
            <Title eyebrow="Sounds near you">Soundmarks</Title>
          </View>
          <Button title="Drop here" onPress={() => router.push('/record')} />
        </View>
        <FlatList
          data={sorted}
          keyExtractor={(s) => String(s.id)}
          contentContainerStyle={{ gap: 8, paddingBottom: 16 }}
          ListEmptyComponent={
            <P dim>No clips yet. Drop one here, or tap Clip during a run. Clips unlock when you’re within {UNLOCK_RADIUS_M} m.</P>
          }
          renderItem={({ item }) => {
            const st = stateOf(item);
            return (
              <Pressable
                accessibilityRole="button"
                accessibilityHint="Long press to delete"
                onPress={() => onItem(item)}
                onLongPress={() => onLong(item)}
                style={({ pressed }) => pressed && { opacity: 0.7 }}>
                <Ticket serial={item.id} tint={playingId === item.id ? C.accentSoft : undefined}>
                  <View style={styles.row}>
                    <StampDot state={st} size={18} />
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={styles.rowTitle}>
                        {playingId === item.id ? 'Playing…' : `${Math.round(item.duration_s)}s soundmark`}
                      </Text>
                      <Label>
                        {formatDate(item.created_at)}
                        {here ? ` · ${formatDistance(haversine(here, item))} away` : ''}
                      </Label>
                    </View>
                    <Label color={STATE_COLOR[st]}>
                      {st === 'locked' ? 'Locked' : playingId === item.id ? 'Stop' : 'Play'}
                    </Label>
                  </View>
                </Ticket>
              </Pressable>
            );
          }}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg },
  map: { height: '45%', borderBottomWidth: 1, borderBottomColor: C.line },
  legend: {
    position: 'absolute',
    left: 12,
    flexDirection: 'row',
    gap: 12,
    backgroundColor: C.panel,
    borderWidth: 1,
    borderColor: C.line,
    borderRadius: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendText: { color: C.text, fontFamily: F.mono, fontSize: 12 },
  sheet: { flex: 1, padding: 16, gap: 12 },
  sheetHead: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 36 },
  rowTitle: { color: C.accent, fontFamily: F.serif, fontSize: 18 },
});
