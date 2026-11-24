import { View } from 'react-native';

import { CircleLayer, FillLayer, LineLayer, rnm, setAccessToken, ShapeSource, usingMapbox } from './mapbox';

import type { PrivacyZone, Soundmark } from '@/lib/db';
import { lineFeature, type LatLng } from '@/lib/geo';
import { zoneCircle } from '@/lib/privacy';
import { soundmarkFeatures, stateOf } from '@/lib/soundmarks';

import { C } from './kit';

const token = process.env.EXPO_PUBLIC_MAPBOX_TOKEN;
setAccessToken(token ?? null);

// Outdoors: warm land colour and green parks, closest built-in style to the paper look.
export const MAP_STYLE = 'mapbox://styles/mapbox/outdoors-v12';
// Apple Maps in Expo Go needs no token.
export const hasMapToken = () => !usingMapbox || (!!token && !token.includes('REPLACE'));

const ll = (p: LatLng) => ({ latitude: p.lat, longitude: p.lng });

export function RouteLine({ id, points, color = C.accent, width = 5, opacity = 1, dashed = false }: {
  id: string;
  points: LatLng[];
  color?: string;
  width?: number;
  opacity?: number;
  /** Ghost lines are dashed so they differ by shape as well as colour. */
  dashed?: boolean;
}) {
  if (rnm) {
    const M = rnm;
    if (points.length < 2) return null;
    return (
      <M.Polyline
        coordinates={points.map(ll)}
        strokeColor={opacity < 1 ? withAlpha(color, opacity) : color}
        strokeWidth={width}
        lineCap={dashed ? 'butt' : 'round'}
        lineJoin="round"
        lineDashPattern={dashed ? [6, 6] : undefined}
      />
    );
  }
  if (points.length < 2) return null;
  return (
    <ShapeSource id={`${id}-src`} shape={lineFeature(points)}>
      {/* Paper-coloured casing under solid lines; hidden under dashed ghost lines. */}
      <LineLayer
        id={`${id}-casing`}
        style={{
          lineColor: C.panel,
          lineWidth: width + 4,
          lineOpacity: dashed ? 0 : opacity,
          lineCap: 'round',
          lineJoin: 'round',
        }}
      />
      <LineLayer
        id={`${id}-line`}
        style={{
          lineColor: color,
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

export function GhostDot({ pos }: { pos: LatLng | null }) {
  if (rnm) {
    const M = rnm;
    if (!pos) return null;
    return (
      <M.Marker coordinate={ll(pos)} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false}>
        <View style={{ width: 18, height: 18, borderRadius: 9, borderWidth: 3, borderColor: C.ghost, backgroundColor: 'rgba(248,243,231,0.6)' }} />
      </M.Marker>
    );
  }
  if (!pos) return null;
  return (
    <ShapeSource
      id="ghost-dot-src"
      shape={{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [pos.lng, pos.lat] } }}>
      <CircleLayer
        id="ghost-dot-halo"
        style={{ circleRadius: 15, circleColor: C.ghost, circleOpacity: 0.18 }}
      />
      {/* Hollow ring: the ghost marker is never solid. */}
      <CircleLayer
        id="ghost-dot"
        style={{ circleRadius: 8, circleColor: C.panel, circleOpacity: 0.6, circleStrokeColor: C.ghost, circleStrokeWidth: 3 }}
      />
    </ShapeSource>
  );
}

export function SoundmarkPins({ items, onPress }: { items: Soundmark[]; onPress?: (id: number) => void }) {
  if (rnm) {
    const M = rnm;
    return (
      <>
        {items.map((s) => {
          const st = stateOf(s);
          return (
            <M.Marker
              key={s.id}
              coordinate={ll(s)}
              anchor={{ x: 0.5, y: 0.5 }}
              tracksViewChanges={false}
              onPress={() => onPress?.(s.id)}>
              {/* Postage-stamp pin: hollow dashed when locked, mustard when ready, green when heard. */}
              <View
                style={{
                  width: 20,
                  height: 20,
                  borderRadius: 3,
                  borderWidth: 2.5,
                  borderStyle: st === 'locked' ? 'dashed' : 'solid',
                  borderColor: st === 'locked' ? C.locked : st === 'unlocked' ? C.brick : C.panel,
                  backgroundColor: st === 'locked' ? C.panel : st === 'unlocked' ? C.unlocked : C.heard,
                }}
              />
            </M.Marker>
          );
        })}
      </>
    );
  }
  if (!items.length) return null;
  return (
    <ShapeSource
      id="soundmarks-src"
      shape={soundmarkFeatures(items)}
      onPress={(e) => {
        const id = e.features[0]?.properties?.id;
        if (typeof id === 'number') onPress?.(id);
      }}>
      <CircleLayer
        id="soundmarks-ring"
        style={{
          circleRadius: 17,
          circleOpacity: ['match', ['get', 'state'], 'unlocked', 0.3, 0.14],
          circleColor: ['match', ['get', 'state'], 'locked', C.locked, 'unlocked', C.unlocked, C.heard],
        }}
      />
      {/* Locked pins are hollow; unlocked are mustard; heard are filled hunter green. */}
      <CircleLayer
        id="soundmarks-pin"
        style={{
          circleRadius: 8,
          circleStrokeWidth: 2.5,
          circleStrokeColor: ['match', ['get', 'state'], 'locked', C.locked, 'unlocked', C.brick, C.panel],
          circleColor: ['match', ['get', 'state'], 'locked', C.panel, 'unlocked', C.unlocked, C.heard],
        }}
      />
    </ShapeSource>
  );
}

export function PrivacyZones({ zones }: { zones: PrivacyZone[] }) {
  if (rnm) {
    const M = rnm;
    return (
      <>
        {zones.map((z) => (
          <M.Circle
            key={z.id}
            center={ll(z)}
            radius={z.radius_m}
            fillColor="rgba(181,69,43,0.1)"
            strokeColor="rgba(181,69,43,0.6)"
            strokeWidth={1.5}
            lineDashPattern={[4, 4]}
          />
        ))}
      </>
    );
  }
  if (!zones.length) return null;
  return (
    <ShapeSource id="zones-src" shape={{ type: 'FeatureCollection', features: zones.map((z) => zoneCircle(z)) }}>
      <FillLayer id="zones-fill" style={{ fillColor: C.zone, fillOpacity: 0.1 }} />
      <LineLayer id="zones-line" style={{ lineColor: C.zone, lineOpacity: 0.6, lineWidth: 1.5, lineDasharray: [2, 2] }} />
    </ShapeSource>
  );
}

/** '#RRGGBB' + opacity → 'rgba(...)' for react-native-maps, which has no separate opacity prop. */
function withAlpha(hex: string, a: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
