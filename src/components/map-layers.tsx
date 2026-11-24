import { Text, View } from 'react-native';

import type { Pin, PrivacyZone } from '@/db/types';
import { segments, type LatLng } from '@/lib/geo';
import type { GhostPrint } from '@/lib/ghost';
import { stateOf } from '@/lib/pins';
import { zoneCircle } from '@/lib/privacy';
import { useTheme } from '@/theme';

import { CircleLayer, FillLayer, LineLayer, rnm, setAccessToken, ShapeSource, usingMapbox } from './mapbox';

const token = process.env.EXPO_PUBLIC_MAPBOX_TOKEN;
setAccessToken(token ?? null);

// Outdoors: warm land colour and green parks, closest built-in style to the paper look.
export const MAP_STYLE = 'mapbox://styles/mapbox/outdoors-v12';
// Apple Maps in Expo Go needs no token.
export const hasMapToken = () => !usingMapbox || (!!token && !token.includes('REPLACE'));

const ll = (p: LatLng) => ({ latitude: p.lat, longitude: p.lng });

/** Multi-line feature: one line per segment, so pauses leave a gap instead of a jump. */
function segmentsFeature(points: (LatLng & { seg?: number })[]): GeoJSON.Feature<GeoJSON.MultiLineString> {
  return {
    type: 'Feature',
    properties: {},
    geometry: {
      type: 'MultiLineString',
      coordinates: segments(points)
        .filter((s) => s.length > 1)
        .map((s) => s.map((p) => [p.lng, p.lat])),
    },
  };
}

export function RouteLine({
  id,
  points,
  color,
  width = 5,
  opacity = 1,
  dashed = false,
}: {
  id: string;
  points: (LatLng & { seg?: number })[];
  color?: string;
  width?: number;
  opacity?: number;
  /** Ghost lines are dashed so they differ by shape as well as colour. */
  dashed?: boolean;
}) {
  const c = useTheme();
  const col = color ?? c.accent;
  if (points.length < 2) return null;
  if (rnm) {
    const M = rnm;
    return (
      <>
        {segments(points)
          .filter((seg) => seg.length > 1)
          .map((seg, i) => (
            <M.Polyline
              key={`${id}-${i}`}
              coordinates={seg.map(ll)}
              strokeColor={opacity < 1 ? withAlpha(col, opacity) : col}
              strokeWidth={width}
              lineCap={dashed ? 'butt' : 'round'}
              lineJoin="round"
              lineDashPattern={dashed ? [6, 6] : undefined}
            />
          ))}
      </>
    );
  }
  return (
    <ShapeSource id={`${id}-src`} shape={segmentsFeature(points)}>
      {/* Paper-coloured casing under solid lines; hidden under dashed ghost lines. */}
      <LineLayer
        id={`${id}-casing`}
        style={{ lineColor: c.panel, lineWidth: width + 4, lineOpacity: dashed ? 0 : opacity, lineCap: 'round', lineJoin: 'round' }}
      />
      <LineLayer
        id={`${id}-line`}
        style={{
          lineColor: col,
          lineWidth: width,
          lineOpacity: opacity,
          lineCap: dashed ? 'butt' : 'round',
          lineJoin: 'round',
          ...(dashed ? { lineDasharray: [1.5, 1.5] } : null),
        }}
      />
    </ShapeSource>
  );
}

/** The ghost: a hollow ring, never solid (marker legend, research p.2). */
export function GhostDot({ pos }: { pos: LatLng | null }) {
  const c = useTheme();
  if (!pos) return null;
  if (rnm) {
    const M = rnm;
    return (
      <M.Marker coordinate={ll(pos)} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false}>
        <View
          style={{ width: 18, height: 18, borderRadius: 9, borderWidth: 3, borderStyle: 'dashed', borderColor: c.ghost, backgroundColor: 'transparent' }}
        />
      </M.Marker>
    );
  }
  return (
    <ShapeSource
      id="ghost-dot-src"
      shape={{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [pos.lng, pos.lat] } }}>
      <CircleLayer id="ghost-dot-halo" style={{ circleRadius: 15, circleColor: c.ghost, circleOpacity: 0.18 }} />
      <CircleLayer
        id="ghost-dot"
        style={{ circleRadius: 8, circleColor: c.panel, circleOpacity: 0.4, circleStrokeColor: c.ghost, circleStrokeWidth: 3 }}
      />
    </ShapeSource>
  );
}

/** Offset a point by metres forward/sideways along a bearing (degrees from north). */
function offset(p: LatLng, bearing: number, fwd: number, side: number): [number, number] {
  const b = (bearing * Math.PI) / 180;
  const dn = fwd * Math.cos(b) - side * Math.sin(b);
  const de = fwd * Math.sin(b) + side * Math.cos(b);
  return [p.lng + de / (111_320 * Math.cos((p.lat * Math.PI) / 180)), p.lat + dn / 111_320];
}

/**
 * The ghost's footprints: pale prints behind the ghost, fading with age, so you can see it
 * running instead of a dot. Apple Maps (Expo Go) gets drawn feet; Mapbox gets heel + sole marks.
 */
export function GhostTrail({ prints }: { prints: GhostPrint[] }) {
  const c = useTheme();
  if (!prints.length) return null;
  if (rnm) {
    const M = rnm;
    return (
      <>
        {prints.map((p, i) => (
          <M.Marker
            key={`gp${i}-${p.pos.lat.toFixed(6)}`}
            coordinate={ll(p.pos)}
            anchor={{ x: 0.5, y: 0.5 }}
            flat
            tracksViewChanges={false}>
            <View
              style={{
                width: 10,
                height: 16,
                alignItems: 'center',
                opacity: 0.25 + 0.6 * p.fade,
                transform: [{ rotate: `${p.bearing}deg` }, { scaleX: p.left ? -1 : 1 }, { translateX: p.left ? -2 : 2 }],
              }}>
              <View style={{ flexDirection: 'row', gap: 1 }}>
                {[0, 1, 2].map((t) => (
                  <View key={t} style={{ width: 2, height: 2, borderRadius: 1, backgroundColor: c.ghost }} />
                ))}
              </View>
              <View style={{ width: 5, height: 7, borderRadius: 3, backgroundColor: c.ghost, marginTop: 0.5 }} />
              <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: c.ghost, marginTop: 0.5 }} />
            </View>
          </M.Marker>
        ))}
      </>
    );
  }
  const features: GeoJSON.Feature<GeoJSON.Point>[] = prints.flatMap((p) => {
    const side = p.left ? -0.35 : 0.35;
    return [
      { type: 'Feature', properties: { k: 'sole', o: p.fade }, geometry: { type: 'Point', coordinates: offset(p.pos, p.bearing, 0.5, side) } },
      { type: 'Feature', properties: { k: 'heel', o: p.fade }, geometry: { type: 'Point', coordinates: offset(p.pos, p.bearing, -0.6, side) } },
    ];
  });
  return (
    <ShapeSource id="ghost-trail-src" shape={{ type: 'FeatureCollection', features }}>
      <CircleLayer
        id="ghost-trail"
        style={{
          circleColor: c.ghost,
          circleRadius: ['match', ['get', 'k'], 'sole', 3.4, 2.4],
          circleOpacity: ['+', 0.2, ['*', 0.6, ['get', 'o']]],
        }}
      />
    </ShapeSource>
  );
}

const GLYPH = { sound: '♪', photo: '▣', note: '✎' } as const;

/** Pins as postage stamps: hollow dashed when locked, mustard when ready, green when heard. */
export function PinMarkers({ items, onPress }: { items: Pin[]; onPress?: (id: number) => void }) {
  const c = useTheme();
  if (!items.length) return null;
  if (rnm) {
    const M = rnm;
    return (
      <>
        {items.map((p) => {
          const st = stateOf(p);
          return (
            <M.Marker
              key={p.id}
              coordinate={ll(p)}
              anchor={{ x: 0.5, y: 0.5 }}
              tracksViewChanges={false}
              onPress={() => onPress?.(p.id)}>
              <View
                style={{
                  width: 26,
                  height: 26,
                  borderRadius: 3,
                  borderWidth: 2.5,
                  borderStyle: st === 'locked' ? 'dashed' : 'solid',
                  borderColor: st === 'locked' ? c.locked : st === 'unlocked' ? c.brick : c.panel,
                  backgroundColor: st === 'locked' ? c.panel : st === 'unlocked' ? c.unlocked : c.heard,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                <Text style={{ fontSize: 12, color: st === 'heard' ? c.onAccent : c.text }}>
                  {st === 'locked' ? '·' : GLYPH[p.type]}
                </Text>
              </View>
            </M.Marker>
          );
        })}
      </>
    );
  }
  const shape: GeoJSON.FeatureCollection<GeoJSON.Point> = {
    type: 'FeatureCollection',
    features: items.map((p) => ({
      type: 'Feature',
      id: p.id,
      properties: { id: p.id, state: stateOf(p) },
      geometry: { type: 'Point', coordinates: [p.lng, p.lat] },
    })),
  };
  return (
    <ShapeSource
      id="pins-src"
      shape={shape}
      onPress={(e) => {
        const id = e.features[0]?.properties?.id;
        if (typeof id === 'number') onPress?.(id);
      }}>
      <CircleLayer
        id="pins-ring"
        style={{
          circleRadius: 17,
          circleOpacity: ['match', ['get', 'state'], 'unlocked', 0.3, 0.14],
          circleColor: ['match', ['get', 'state'], 'locked', c.locked, 'unlocked', c.unlocked, c.heard],
        }}
      />
      <CircleLayer
        id="pins-pin"
        style={{
          circleRadius: 8,
          circleStrokeWidth: 2.5,
          circleStrokeColor: ['match', ['get', 'state'], 'locked', c.locked, 'unlocked', c.brick, c.panel],
          circleColor: ['match', ['get', 'state'], 'locked', c.panel, 'unlocked', c.unlocked, c.heard],
        }}
      />
    </ShapeSource>
  );
}

export function PrivacyZones({ zones }: { zones: PrivacyZone[] }) {
  const c = useTheme();
  if (!zones.length) return null;
  if (rnm) {
    const M = rnm;
    return (
      <>
        {zones.map((z) => (
          <M.Circle
            key={z.id}
            center={ll(z)}
            radius={z.radius_m}
            fillColor={withAlpha(c.zone, 0.1)}
            strokeColor={withAlpha(c.zone, 0.6)}
            strokeWidth={1.5}
            lineDashPattern={[4, 4]}
          />
        ))}
      </>
    );
  }
  return (
    <ShapeSource id="zones-src" shape={{ type: 'FeatureCollection', features: zones.map((z) => zoneCircle(z)) }}>
      <FillLayer id="zones-fill" style={{ fillColor: c.zone, fillOpacity: 0.1 }} />
      <LineLayer id="zones-line" style={{ lineColor: c.zone, lineOpacity: 0.6, lineWidth: 1.5, lineDasharray: [2, 2] }} />
    </ShapeSource>
  );
}

/** '#RRGGBB' + opacity → 'rgba(...)' for react-native-maps, which has no separate opacity prop. */
function withAlpha(hex: string, a: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
