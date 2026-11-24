import * as Location from 'expo-location';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Alert, FlatList, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Chip, Label, P } from '@/components/kit';
import { MAP_STYLE, PinMarkers } from '@/components/map-layers';
import { Camera, LocationPuck, MapView } from '@/components/mapbox';
import { PinRow } from '@/components/pin-row';
import type { PinType } from '@/db/types';
import { useProximity } from '@/hooks/use-proximity';
import { useTabBarSpace } from '@/hooks/use-tab-bar-space';
import { haversine, type LatLng } from '@/lib/geo';
import { stateOf, UNLOCK_RADIUS_M, usePins } from '@/lib/pins';
import { shortDist } from '@/lib/units';
import { useSettings } from '@/store/settings';
import { F, makeStyles } from '@/theme';

type Filter = 'all' | PinType;

/** Map of pins (research p.4): sounds, photos and notes, three states, filters, nearest first. */
export default function PinsScreen() {
  const insets = useSafeAreaInsets();
  const tabSpace = useTabBarSpace();
  const s = useStyles();
  const units = useSettings((st) => st.units);
  const { items, play } = usePins();
  const [here, setHere] = useState<LatLng | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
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

  const shown = useMemo(() => {
    const f = filter === 'all' ? items : items.filter((p) => p.type === filter);
    return here ? [...f].sort((a, b) => haversine(here, a) - haversine(here, b)) : f;
  }, [items, filter, here]);
  const counts = items.reduce(
    (acc, p) => ({ ...acc, [stateOf(p)]: acc[stateOf(p)] + 1 }),
    { locked: 0, unlocked: 0, heard: 0 },
  );

  return (
    <View style={s.root}>
      <View style={s.map}>
        <MapView
          style={{ flex: 1 }}
          styleURL={MAP_STYLE}
          scaleBarEnabled={false}
          logoPosition={{ bottom: 6, right: 6 }}
          attributionPosition={{ bottom: 6, left: 6 }}>
          <Camera followUserLocation followZoomLevel={17} followPitch={0} defaultSettings={{ zoomLevel: 17 }} />
          <LocationPuck />
          <PinMarkers
            items={shown}
            onPress={(id) => {
              const p = items.find((x) => x.id === id);
              if (!p || !p.unlocked_at) return;
              if (p.type === 'photo') router.push({ pathname: '/photo/[id]', params: { id: String(p.id) } });
              else if (p.type === 'sound')
                play(p).catch((e) => Alert.alert('Could not play it', e instanceof Error ? e.message : String(e)));
            }}
          />
        </MapView>
        <View style={[s.legend, { top: insets.top + 8 }]}>
          <Text style={s.legendText}>◌ locked {counts.locked}</Text>
          <Text style={s.legendText}>■ ready {counts.unlocked}</Text>
          <Text style={s.legendText}>✓ heard {counts.heard}</Text>
        </View>
      </View>

      <View style={s.sheet}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips}>
          {(['all', 'sound', 'photo', 'note'] as const).map((f) => (
            <Chip
              key={f}
              label={f === 'all' ? 'All' : f === 'sound' ? 'Sounds' : f === 'photo' ? 'Photos' : 'Notes'}
              on={filter === f}
              onPress={() => setFilter(f)}
            />
          ))}
        </ScrollView>
        <FlatList
          data={shown}
          keyExtractor={(p) => String(p.id)}
          contentContainerStyle={{ gap: 8, paddingBottom: tabSpace }}
          ListHeaderComponent={
            <View style={s.head}>
              <Label>Nearest first</Label>
              <Button title="Drop here" kind="secondary" onPress={() => router.push('/drop')} style={{ minHeight: 40 }} />
            </View>
          }
          ListEmptyComponent={
            // Never an empty map (rule 7): invite the first drop.
            <P dim>
              Be the first here. Drop a sound, photo or note; sounds unlock for others within {UNLOCK_RADIUS_M} m.
            </P>
          }
          renderItem={({ item }) => (
            <PinRow pin={item} away={here ? shortDist(haversine(here, item), units) : undefined} />
          )}
        />
      </View>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.bg },
  map: { height: '42%', borderBottomWidth: 1, borderBottomColor: c.line },
  legend: {
    position: 'absolute',
    left: 12,
    flexDirection: 'row',
    gap: 12,
    backgroundColor: c.panel,
    borderWidth: 1,
    borderColor: c.line,
    borderRadius: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  legendText: { color: c.text, fontFamily: F.mono, fontSize: 12 },
  sheet: { flex: 1, padding: 16, gap: 10 },
  chips: { gap: 8 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
}));
