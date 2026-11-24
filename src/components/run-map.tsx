import * as Location from 'expo-location';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { processFinishedRun } from '@/lib/finish';
import { gap, ghostPrints } from '@/lib/ghost';
import { usePrivacyZones } from '@/lib/privacy';
import { usePins } from '@/lib/pins';
import { clock, distNum, gapSeconds, pace, paceUnit, shortDist, unitLabel } from '@/lib/units';
import { useTabBarSpace } from '@/hooks/use-tab-bar-space';
import { metresToRoute, useRunStore } from '@/store/run-store';
import { useSettings } from '@/store/settings';
import { useTogether } from '@/store/together';
import { F, makeStyles, useTheme } from '@/theme';

import { Button, HoldButton, Label, P, Stamp, Stat } from './kit';
import { GhostDot, GhostTrail, hasMapToken, MAP_STYLE, PinMarkers, PrivacyZones, RouteLine } from './map-layers';
import { Camera, LocationPuck, MapView } from './mapbox';
import { SharedTrack } from './shared-track';
import { Splotch } from './splotch';

function useTick(active: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [active]);
  return now;
}

/**
 * In-run screen (research p.3 + V2 race screen): what you're racing, the gap as the biggest
 * number, the shared track, stats, map, then Drop clip and Hold to pause (rule 5).
 * Pausing opens the pause sheet (Resume, pins, End run).
 */
export function RunMap() {
  const insets = useSafeAreaInsets();
  const s = useStyles();
  const c = useTheme();
  const units = useSettings((st) => st.units);
  const [permission, setPermission] = useState<'pending' | 'granted' | 'denied'>('pending');
  const [ending, setEnding] = useState(false);

  const { run, points, distance, ghost, route, lastFix, pause, resume, stop, movingMs, race } = useRunStore();
  const pins = usePins((st) => st.items);
  const zones = usePrivacyZones((st) => st.zones);
  const now = useTick(run != null);
  const tg = useTogether();
  const together = tg.phase === 'running' ? tg : null;

  useEffect(() => {
    Location.requestForegroundPermissionsAsync().then(({ status }) =>
      setPermission(status === 'granted' ? 'granted' : 'denied'),
    );
    usePrivacyZones.getState().refresh();
  }, []);

  const moving = run ? movingMs(now) : 0;
  const r = race(now);
  const ghostGap = useMemo(() => (ghost && r.started ? gap(ghost, r.ms, r.m) : null), [ghost, r.started, r.ms, r.m]);
  const toRoute = ghost && !r.started ? metresToRoute(ghost, lastFix) : null;
  const tabSpace = useTabBarSpace();
  const { height: screenH } = useWindowDimensions();
  const raceNote =
    run?.ghost_run_id == null
      ? null
      : run.race_dir === 'reverse'
        ? run.race_from_m > 0
          ? 'backwards, from part-way'
          : 'backwards'
        : run.race_from_m > 0
          ? 'from part-way'
          : null;
  const paused = !!run?.paused_at;

  // Live partner: gap in metres, and roughly in seconds at my current pace (+ = I'm ahead).
  const palM = together?.partnerProgress?.distance_m ?? null;
  const myPace = distance > 10 ? moving / 1000 / distance : null;
  const palGapM = palM != null ? distance - palM : null;
  const palGapS = palGapM != null && myPace ? palGapM * myPace : null;
  const palTotal = together?.room?.targetM ?? Math.max(1000, (Math.max(distance, palM ?? 0) * 1.25) | 0);

  async function end() {
    if (!run || ending) return;
    setEnding(true);
    try {
      const id = await stop();
      if (!id) return;
      const out = await processFinishedRun(id);
      if (together) {
        await together.finished(id);
        if (useTogether.getState().phase === 'after') {
          router.push('/together/after');
          return;
        }
      }
      router.push({ pathname: '/run/[id]', params: { id: String(id), how: out.how ?? '' } });
    } catch (e) {
      Alert.alert('Could not save the run', String(e));
    } finally {
      setEnding(false);
    }
  }

  const drop = (type: 'sound' | 'photo' | 'note') => router.push({ pathname: '/drop', params: { type } });

  return (
    <View style={[s.screen, { paddingTop: insets.top + 6 }]}>
      {/* What you're racing */}
      <View style={s.head}>
        <Label>
          {together ? 'Running with' : route ? (ghost ? 'Racing on' : 'Running on') : 'Solo run'}
          {raceNote ? ` · ${raceNote}` : ''}
        </Label>
        {together ? (
          <Text style={s.routeName}>
            {together.partner?.name ?? 'your partner'} <Text style={{ color: c.pal }}>■</Text>
          </Text>
        ) : route ? (
          <Text style={s.routeName}>{route.name}</Text>
        ) : null}
      </View>

      {ghost && !r.started ? (
        <View style={s.lineBanner}>
          <Text style={s.lineBig}>Ghost ready</Text>
          <Label>
            {toRoute != null && toRoute > 25
              ? `Join the route anywhere, either way · ${shortDist(toRoute, units)} away`
              : 'On the route · start running and your ghost goes with you'}
          </Label>
        </View>
      ) : ghostGap ? (
        <View style={s.gapBox} accessible accessibilityLiveRegion="polite">
          <Label>vs your ghost</Label>
          <Text
            style={[s.gapBig, { color: ghostGap.metres >= 0 ? c.ahead : c.behind }]}
            numberOfLines={1}
            adjustsFontSizeToFit>
            {ghostGap.ghost.finished && ghostGap.metres < 0
              ? 'Ghost home'
              : ghostGap.seconds != null
                ? gapSeconds(ghostGap.seconds)
                : shortDist(ghostGap.metres, units)}
          </Text>
          <Text style={[s.gapSub, { color: ghostGap.metres >= 0 ? c.ahead : c.behind }]}>
            {shortDist(ghostGap.metres, units)} {ghostGap.metres >= 0 ? 'ahead' : 'behind'}
          </Text>
        </View>
      ) : together ? (
        <View style={s.gapBox} accessible accessibilityLiveRegion="polite">
          <Label>vs {together.partner?.name ?? 'partner'} · live</Label>
          <Text
            style={[s.gapBig, { color: palGapM == null ? c.dim : palGapM >= 0 ? c.ahead : c.behind }]}
            numberOfLines={1}
            adjustsFontSizeToFit>
            {palGapM == null ? '—' : palGapS != null ? gapSeconds(palGapS) : shortDist(palGapM, units)}
          </Text>
          <Text style={[s.gapSub, { color: c.pal }]}>
            {palGapM == null
              ? 'Waiting for their first update…'
              : `${together.partner?.name ?? 'They'} is ${shortDist(palGapM, units)} ${palGapM >= 0 ? 'behind' : 'ahead'}`}
          </Text>
        </View>
      ) : (
        <Text style={s.soloTime} accessibilityLabel={`Moving time ${clock(moving / 1000)}`}>
          {clock(moving / 1000)}
        </Text>
      )}

      {ghost && r.started ? (
        <SharedTrack totalM={ghost.totalM} youM={r.m} ghostM={ghostGap?.ghost.distance ?? 0} units={units} />
      ) : together ? (
        <SharedTrack totalM={palTotal} youM={distance} palM={palM} palName={together.partner?.name} units={units} />
      ) : null}

      <View style={s.stats}>
        <Stat label={unitLabel(units)} value={distNum(distance, units)} />
        <Stat label={`pace ${paceUnit(units)}`} value={pace(distance > 10 ? moving / 1000 / distance : null, units)} />
        <Stat label="time" value={clock(moving / 1000)} />
      </View>

      {points.length === 0 && !paused ? (
        <Label color={c.mustardInk} style={{ textAlign: 'center' }}>
          {lastFix?.accuracy != null
            ? `Waiting for a sharper GPS fix (±${Math.round(lastFix.accuracy)} m). Step outside.`
            : 'Waiting for GPS…'}
        </Label>
      ) : null}

      {/* Capped so the stats and big buttons always fit above the tab bar. */}
      <View style={[s.mapBox, { maxHeight: Math.round(screenH * 0.3) }]}>
        {hasMapToken() ? (
          <MapView
            style={{ flex: 1 }}
            styleURL={MAP_STYLE}
            scaleBarEnabled={false}
            compassEnabled
            compassPosition={{ top: 8, right: 8 }}
            attributionPosition={{ bottom: 8, left: 96 }}
            logoPosition={{ bottom: 8, left: 8 }}>
            {permission === 'granted' && (
              <>
                <Camera followUserLocation followZoomLevel={18} followPitch={0} animationMode="flyTo" defaultSettings={{ zoomLevel: 18 }} />
                <LocationPuck puckBearingEnabled puckBearing="heading" pulsing={{ isEnabled: true, color: c.accent }} />
              </>
            )}
            <PrivacyZones zones={zones} />
            {ghost && <RouteLine id="ghost-route" points={ghost.points} color={c.ghost} width={4} opacity={0.8} dashed />}
            <RouteLine id="live-route" points={points} color={c.accent} />
            <PinMarkers items={pins} />
            {ghostGap && ghost && <GhostTrail prints={ghostPrints(ghost, ghostGap.ghost.distance)} />}
            {ghostGap && <GhostDot pos={ghostGap.ghost.pos} />}
          </MapView>
        ) : (
          <View style={s.center}>
            <P dim>Set EXPO_PUBLIC_MAPBOX_TOKEN in .env.local, then restart the dev server.</P>
          </View>
        )}
        {permission === 'denied' && (
          <View style={s.banner}>
            <P>Location is off. Enable it in Settings to record runs.</P>
          </View>
        )}
      </View>

      <View style={[s.bottom, { paddingBottom: tabSpace }]}>
        <Button title="Drop clip" kind="ghost" onPress={() => drop('sound')} style={s.bigBtn} />
        <HoldButton title="Pause" onComplete={pause} kind="primary" style={[s.bigBtn, { flex: 1.4 }]} holdMs={700} />
      </View>

      {paused && (
        <PauseSheet
          auto={run?.paused_by === 'auto'}
          onResume={resume}
          onDrop={drop}
          onEnd={end}
          ending={ending}
          bottomInset={tabSpace}
        />
      )}
    </View>
  );
}

/** Pause sheet (brief §7): Resume · Drop a sound · Take a photo · Add a note · End run (hold). */
function PauseSheet({
  auto,
  onResume,
  onDrop,
  onEnd,
  ending,
  bottomInset,
}: {
  auto: boolean;
  onResume: () => void;
  onDrop: (t: 'sound' | 'photo' | 'note') => void;
  onEnd: () => void;
  ending: boolean;
  bottomInset: number;
}) {
  const s = useStyles();
  const c = useTheme();
  return (
    <View style={s.scrim} accessibilityViewIsModal>
      <View style={[s.sheet, { paddingBottom: bottomInset + 6 }]}>
        <Stamp color={c.mustardInk}>{auto ? 'AUTO PAUSED' : 'PAUSED'}</Stamp>
        <Label style={{ textAlign: 'center' }}>
          {auto ? 'Resumes by itself when you move' : 'Moving time is stopped'}
        </Label>
        <Button title="Resume" onPress={onResume} style={{ minHeight: 72 }} />
        <View style={s.pinRow}>
          <PinButton label="Drop a sound" glyph="◉" onPress={() => onDrop('sound')} />
          <PinButton label="Take a photo" glyph="▣" onPress={() => onDrop('photo')} />
          <PinButton label="Add a note" glyph="✎" onPress={() => onDrop('note')} />
        </View>
        {ending ? (
          <Button title="Saving…" kind="danger" busy />
        ) : (
          <HoldButton title="End run" kind="danger" onComplete={onEnd} style={{ minHeight: 64 }} />
        )}
      </View>
    </View>
  );
}

function PinButton({ label, glyph, onPress }: { label: string; glyph: string; onPress: () => void }) {
  const s = useStyles();
  const c = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [s.pinOuter, pressed && { opacity: 0.75, transform: [{ scale: 0.97 }] }]}>
      <Splotch color={c.line} seed={`pin:${label}`} style={{ flexGrow: 1 }} bodyStyle={s.pinBtn}>
        <Text style={s.pinGlyph}>{glyph}</Text>
        <Text style={s.pinLabel} numberOfLines={2}>
          {label}
        </Text>
      </Splotch>
    </Pressable>
  );
}

const useStyles = makeStyles((c) => ({
  screen: { flex: 1, backgroundColor: c.bg, paddingHorizontal: 14, gap: 8 },
  head: { gap: 0 },
  routeName: { color: c.accentInk, fontFamily: F.serif, fontSize: 22, lineHeight: 26 },
  lineBanner: {
    backgroundColor: c.accentSoft,
    borderRadius: 8,
    padding: 12,
    gap: 4,
    borderWidth: 1.5,
    borderColor: c.accentInk,
    borderStyle: 'dashed',
  },
  lineBig: { color: c.accentInk, fontFamily: F.displayBold, fontSize: 34, lineHeight: 40 },
  gapBox: { alignItems: 'center' },
  gapBig: { fontFamily: F.displayBold, fontSize: 88, lineHeight: 98, fontVariant: ['tabular-nums'] },
  gapSub: { fontFamily: F.monoBold, fontSize: 15, marginTop: -6 },
  soloTime: {
    color: c.accentInk,
    fontFamily: F.displayBold,
    fontSize: 72,
    lineHeight: 82,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  stats: { flexDirection: 'row' },
  mapBox: {
    flex: 1,
    minHeight: 110,
    borderRadius: 10,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: c.line,
    backgroundColor: c.panelHi,
  },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  banner: {
    position: 'absolute',
    left: 10,
    right: 10,
    top: 10,
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: c.line,
    backgroundColor: c.panel,
  },
  bottom: { flexDirection: 'row', gap: 10 },
  bigBtn: { flex: 1, minHeight: 76 },
  scrim: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(20,16,10,0.45)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: c.bg,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    padding: 18,
    gap: 14,
    borderTopWidth: 1,
    borderColor: c.line,
  },
  pinRow: { flexDirection: 'row', gap: 10 },
  pinOuter: { flex: 1, minHeight: 84, margin: 3 },
  pinBtn: {
    minHeight: 84,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    padding: 6,
  },
  pinGlyph: { color: c.brick, fontSize: 24 },
  pinLabel: { color: c.text, fontFamily: F.mono, fontSize: 12, textAlign: 'center' },
}));
