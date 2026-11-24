import * as Location from 'expo-location';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { listRoutes } from '@/lib/db';
import { formatDuration, formatPace } from '@/lib/geo';
import { gap } from '@/lib/ghost';
import { usePrivacyZones } from '@/lib/privacy';
import { useSoundmarks } from '@/lib/soundmarks';
import { useRunStore } from '@/store/run-store';

import { Button, C, F, Label, P, Row, Stamp, Stat, Ticket } from './kit';
import { GhostDot, hasMapToken, MAP_STYLE, PrivacyZones, RouteLine, SoundmarkPins } from './map-layers';
import { Camera, LocationPuck, MapView } from './mapbox';

function useTick(active: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [active]);
  return now;
}

/** The in-run screen: gap header (V2 race screen), map, then stats and big buttons. */
export function RunMap() {
  const insets = useSafeAreaInsets();
  const [permission, setPermission] = useState<'pending' | 'granted' | 'denied'>('pending');
  const [routeName, setRouteName] = useState<string | null>(null);

  const { run, points, distance, ghost, lastFix, togglePause, stop, elapsedMs } = useRunStore();
  const soundmarks = useSoundmarks((s) => s.items);
  const zones = usePrivacyZones((s) => s.zones);
  const now = useTick(run != null);

  useEffect(() => {
    Location.requestForegroundPermissionsAsync().then(({ status }) =>
      setPermission(status === 'granted' ? 'granted' : 'denied'),
    );
    usePrivacyZones.getState().refresh();
  }, []);

  const routeId = run?.route_id ?? null;
  useEffect(() => {
    if (routeId == null) return;
    listRoutes().then((rs) => setRouteName(rs.find((r) => r.id === routeId)?.name ?? null));
  }, [routeId]);

  const elapsed = run ? elapsedMs(now) : 0;
  const ghostGap = useMemo(
    () => (ghost && run ? gap(ghost, elapsed, distance) : null),
    [ghost, run, elapsed, distance],
  );

  function finish() {
    Alert.alert('Finish run?', 'Your run will be saved.', [
      { text: 'Keep running', style: 'cancel' },
      {
        text: 'Finish',
        style: 'destructive',
        onPress: async () => {
          const id = await stop();
          if (id) router.push({ pathname: '/run/[id]', params: { id: String(id) } });
        },
      },
    ]);
  }

  const paused = !!run?.paused_at;

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <Label>{routeName ? `Racing on ${routeName}` : ghost ? 'Ghost race' : 'Solo run'}</Label>
        {points.length === 0 && (
          <Label color={C.mustardInk}>
            {lastFix?.accuracy != null
              ? `Waiting for a sharper GPS fix (±${Math.round(lastFix.accuracy)} m, need ±30 m). Step outside.`
              : 'Waiting for GPS…'}
          </Label>
        )}
        {ghostGap ? (
          <GapTicket
            metres={ghostGap.metres}
            seconds={ghostGap.seconds}
            ghostDone={ghostGap.ghost.finished && ghostGap.metres < 0}
          />
        ) : (
          <Text style={styles.soloTime}>{formatDuration(elapsed)}</Text>
        )}
      </View>

      <View style={styles.mapBox}>
        {hasMapToken() ? (
          <MapView
            style={StyleSheet.absoluteFill}
            styleURL={MAP_STYLE}
            scaleBarEnabled={false}
            compassEnabled
            compassPosition={{ top: 8, right: 8 }}
            attributionPosition={{ bottom: 8, left: 96 }}
            logoPosition={{ bottom: 8, left: 8 }}>
            {permission === 'granted' && (
              <>
                <Camera followUserLocation followZoomLevel={16} followPitch={0} animationMode="flyTo" />
                <LocationPuck puckBearingEnabled puckBearing="heading" pulsing={{ isEnabled: true, color: C.accent }} />
              </>
            )}
            <PrivacyZones zones={zones} />
            {ghost && (
              <RouteLine id="ghost-route" points={ghost.points} color={C.ghost} width={4} opacity={0.8} dashed />
            )}
            <RouteLine id="live-route" points={points} />
            <SoundmarkPins items={soundmarks} />
            {ghostGap && <GhostDot pos={ghostGap.ghost.pos} />}
          </MapView>
        ) : (
          <View style={[StyleSheet.absoluteFill, styles.center]}>
            <P dim>Set EXPO_PUBLIC_MAPBOX_TOKEN in .env.local, then restart the dev server.</P>
          </View>
        )}
        {permission === 'denied' && (
          <View style={styles.banner}>
            <P>Location is off. Enable it in Settings to see yourself and record runs.</P>
          </View>
        )}
        {paused && (
          <View style={styles.pausedStamp} pointerEvents="none">
            <Stamp color={C.mustardInk}>PAUSED</Stamp>
          </View>
        )}
      </View>

      <View style={styles.bottom}>
        <Row>
          <Stat label="Km" value={(distance / 1000).toFixed(2)} />
          <Stat label="Pace /km" value={formatPace(elapsed, distance)} />
          <Stat label="Time" value={formatDuration(elapsed)} />
        </Row>
        <Row>
          <Button title={paused ? 'Resume' : 'Pause'} kind="secondary" onPress={togglePause} style={styles.bigBtn} />
          <Button title="Drop clip" kind="ghost" onPress={() => router.push('/record')} style={styles.bigBtn} />
          <Button title="Finish" kind="danger" onPress={finish} style={styles.bigBtn} />
        </Row>
      </View>
    </View>
  );
}

/** The race gap: the biggest thing on screen, seconds first, metres underneath (UI rule 1). */
function GapTicket({ metres, seconds, ghostDone }: { metres: number; seconds: number | null; ghostDone: boolean }) {
  const ahead = metres >= 0;
  const color = ahead ? C.ahead : C.behind;
  const s = seconds == null ? null : Math.abs(seconds);
  const big = ghostDone
    ? 'Ghost home'
    : s != null
      ? `${ahead ? '+' : '−'}${s < 10 ? s.toFixed(1) : Math.round(s)}s`
      : `${Math.abs(Math.round(metres))} m`;
  return (
    <Ticket serial="GHOST" tint={ahead ? C.accentSoft : '#F3DDD3'}>
      <Label>{ahead ? 'Ahead of your PB ghost' : 'Behind your PB ghost'}</Label>
      <Text style={[styles.gapBig, { color }]} numberOfLines={1} adjustsFontSizeToFit>
        {big}
      </Text>
      <Label color={color}>
        {ghostDone ? 'Keep going, finish strong' : `${Math.abs(Math.round(metres))} m ${ahead ? 'ahead' : 'behind'}`}
      </Label>
    </Ticket>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg },
  center: { alignItems: 'center', justifyContent: 'center', padding: 24 },
  header: { paddingHorizontal: 14, paddingBottom: 10, gap: 6 },
  soloTime: { color: C.accent, fontFamily: F.displayBold, fontSize: 64, lineHeight: 74, fontVariant: ['tabular-nums'] },
  mapBox: {
    flex: 1,
    marginHorizontal: 14,
    borderRadius: 10,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: C.line,
    backgroundColor: C.panelHi,
  },
  banner: {
    position: 'absolute',
    left: 10,
    right: 10,
    top: 10,
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: C.line,
    backgroundColor: C.panel,
  },
  pausedStamp: { position: 'absolute', left: 0, right: 0, top: '40%', alignItems: 'center' },
  bottom: { padding: 14, gap: 12 },
  bigBtn: { flex: 1, minHeight: 72 },
  gapBig: { fontFamily: F.displayBold, fontSize: 72, lineHeight: 82, fontVariant: ['tabular-nums'] },
});
