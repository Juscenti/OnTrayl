import { isRunningInExpoGo } from 'expo';
import type * as RNMapbox from '@rnmapbox/maps';
import type * as RNMaps from 'react-native-maps';
import * as Location from 'expo-location';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';

/**
 * Two map engines behind one set of components:
 * - Dev/release builds use Mapbox (@rnmapbox/maps), which Expo Go doesn't ship.
 * - Expo Go uses react-native-maps (Apple Maps on iOS), which Expo Go does ship.
 * Each library is required lazily so the other environment never loads its native code.
 */
const expoGo = isRunningInExpoGo();
/* eslint-disable @typescript-eslint/no-require-imports -- must stay lazy (see above) */
const mb: typeof RNMapbox | null = expoGo ? null : require('@rnmapbox/maps');
/** react-native-maps, only in Expo Go. Map layers draw with it when Mapbox is missing. */
export const rnm: typeof RNMaps | null = expoGo ? require('react-native-maps') : null;
/* eslint-enable @typescript-eslint/no-require-imports */

export function setAccessToken(token: string | null) {
  mb?.default.setAccessToken(token);
}

// ---------- Expo Go adapters (react-native-maps) ----------

type Region = { latitude: number; longitude: number; latitudeDelta: number; longitudeDelta: number };
type Ctl = {
  follow: (zoom: number | null) => void;
  showUser: () => void;
  fit: (box: { ne: [number, number]; sw: [number, number] }, pad: number) => void;
};
const MapCtl = createContext<Ctl | null>(null);

const deltaForZoom = (zoom: number) => 360 / 2 ** zoom;

function GoMapView({ style, children }: { style?: StyleProp<ViewStyle>; children?: ReactNode }) {
  const ref = useRef<RNMaps.default>(null);
  const [showsUser, setShowsUser] = useState(false);
  const followZoom = useRef<number | null>(null);
  const pendingFit = useRef<{ box: { ne: [number, number]; sw: [number, number] }; pad: number } | null>(null);
  const ready = useRef(false);

  const doFit = useCallback((box: { ne: [number, number]; sw: [number, number] }, pad: number) => {
    ref.current?.fitToCoordinates(
      [
        { latitude: box.ne[1], longitude: box.ne[0] },
        { latitude: box.sw[1], longitude: box.sw[0] },
      ],
      { edgePadding: { top: pad, right: pad, bottom: pad, left: pad }, animated: false },
    );
  }, []);

  // Jump straight to your last known spot at the follow zoom, instead of opening zoomed out
  // over the whole region and waiting for the first GPS fix.
  const snapToMe = useCallback(async () => {
    const zoom = followZoom.current;
    if (zoom == null) return;
    const l = await Location.getLastKnownPositionAsync().catch(() => null);
    if (!l) return;
    const d = deltaForZoom(zoom);
    ref.current?.animateToRegion(
      { latitude: l.coords.latitude, longitude: l.coords.longitude, latitudeDelta: d, longitudeDelta: d },
      0,
    );
  }, []);

  const [ctl] = useState<Ctl>(() => ({
    follow: (zoom) => {
      followZoom.current = zoom;
      if (zoom != null) {
        setShowsUser(true);
        if (ready.current) snapToMe();
      }
    },
    showUser: () => setShowsUser(true),
    fit: (box, pad) => {
      if (ready.current) doFit(box, pad);
      else pendingFit.current = { box, pad };
    },
  }));

  const Map = rnm!.default;
  return (
    <MapCtl.Provider value={ctl}>
      <Map
        ref={ref}
        style={style}
        showsUserLocation={showsUser}
        showsCompass
        userInterfaceStyle="light"
        onMapReady={() => {
          ready.current = true;
          if (pendingFit.current) doFit(pendingFit.current.box, pendingFit.current.pad);
          else snapToMe();
        }}
        onUserLocationChange={(e) => {
          const c = e.nativeEvent.coordinate;
          if (followZoom.current == null || !c) return;
          const d = deltaForZoom(followZoom.current);
          const region: Region = { latitude: c.latitude, longitude: c.longitude, latitudeDelta: d, longitudeDelta: d };
          ref.current?.animateToRegion(region, 400);
        }}>
        {children}
      </Map>
    </MapCtl.Provider>
  );
}

function GoCamera(props: {
  followUserLocation?: boolean;
  followZoomLevel?: number;
  bounds?: { ne: [number, number]; sw: [number, number] };
  padding?: { paddingTop?: number };
}) {
  const ctl = useContext(MapCtl);
  const { followUserLocation, followZoomLevel, bounds, padding } = props;
  const boxKey = bounds ? bounds.ne.join() + bounds.sw.join() : '';
  useEffect(() => {
    if (!ctl) return;
    if (bounds) ctl.fit(bounds, padding?.paddingTop ?? 40);
    else ctl.follow(followUserLocation ? (followZoomLevel ?? 15) : null);
    // boxKey stands in for bounds so a new object with the same box doesn't refit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctl, followUserLocation, followZoomLevel, boxKey]);
  return null;
}

function GoLocationPuck() {
  const ctl = useContext(MapCtl);
  useEffect(() => ctl?.showUser(), [ctl]);
  return null;
}

// ---------- Exports: Mapbox when available, otherwise the adapters ----------

export const usingMapbox = mb != null;

export const MapView = (mb?.MapView ?? GoMapView) as unknown as typeof RNMapbox.MapView;
export const Camera = (mb?.Camera ?? GoCamera) as unknown as typeof RNMapbox.Camera;
export const LocationPuck = (mb?.LocationPuck ?? GoLocationPuck) as unknown as typeof RNMapbox.LocationPuck;
const Nothing = () => null;
export const ShapeSource = (mb?.ShapeSource ?? Nothing) as unknown as typeof RNMapbox.ShapeSource;
export const LineLayer = (mb?.LineLayer ?? Nothing) as unknown as typeof RNMapbox.LineLayer;
export const CircleLayer = (mb?.CircleLayer ?? Nothing) as unknown as typeof RNMapbox.CircleLayer;
export const FillLayer = (mb?.FillLayer ?? Nothing) as unknown as typeof RNMapbox.FillLayer;
