import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { Directory, File, Paths } from 'expo-file-system';
import { create } from 'zustand';

import {
  addSoundmark,
  deleteSoundmark,
  listSoundmarks,
  markHeard,
  markUnlocked,
  type Soundmark,
} from './db';
import { haversine, type LatLng } from './geo';

export const UNLOCK_RADIUS_M = 30;
export const MAX_CLIP_S = 30;

export type SoundmarkState = 'locked' | 'unlocked' | 'heard';
export const stateOf = (s: Soundmark): SoundmarkState =>
  s.heard_at ? 'heard' : s.unlocked_at ? 'unlocked' : 'locked';

const clipsDir = () => {
  const dir = new Directory(Paths.document, 'soundmarks');
  if (!dir.exists) dir.create({ intermediates: true });
  return dir;
};

type Store = {
  items: Soundmark[];
  playingId: number | null;
  refresh: () => Promise<void>;
  save: (recordingUri: string, durationS: number, at: LatLng, runId: number | null) => Promise<void>;
  remove: (s: Soundmark) => Promise<void>;
  /** Unlock every clip within range of `pos`. Returns the clips that just unlocked. */
  checkProximity: (pos: LatLng) => Promise<Soundmark[]>;
  play: (s: Soundmark) => Promise<void>;
  stopPlayback: () => void;
};

let player: AudioPlayer | null = null;

export const useSoundmarks = create<Store>((set, get) => ({
  items: [],
  playingId: null,

  refresh: async () => set({ items: await listSoundmarks() }),

  save: async (recordingUri, durationS, at, runId) => {
    const created = Date.now();
    const src = new File(recordingUri);
    const ext = recordingUri.split('.').pop() || 'm4a';
    const dest = new File(clipsDir(), `clip-${created}.${ext}`);
    await src.move(dest);
    await addSoundmark({
      lat: at.lat,
      lng: at.lng,
      uri: dest.uri,
      duration_s: durationS,
      created_at: created,
      run_id: runId,
    });
    // You're standing on it, so your own clip starts unlocked.
    await get().refresh();
    const mine = get().items.find((s) => s.created_at === created);
    if (mine) await markUnlocked(mine.id);
    await get().refresh();
  },

  remove: async (s) => {
    try {
      const f = new File(s.uri);
      if (f.exists) f.delete();
    } catch {
      // file already gone
    }
    await deleteSoundmark(s.id);
    await get().refresh();
  },

  checkProximity: async (pos) => {
    const fresh = get().items.filter((s) => !s.unlocked_at && haversine(pos, s) <= UNLOCK_RADIUS_M);
    for (const s of fresh) await markUnlocked(s.id);
    if (fresh.length) await get().refresh();
    return fresh;
  },

  play: async (s) => {
    if (!s.unlocked_at) return;
    get().stopPlayback();
    await setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: true });
    player = createAudioPlayer({ uri: s.uri });
    const sub = player.addListener('playbackStatusUpdate', (st) => {
      if (st.didJustFinish) {
        sub.remove();
        get().stopPlayback();
      }
    });
    player.play();
    set({ playingId: s.id });
    await markHeard(s.id);
    await get().refresh();
  },

  stopPlayback: () => {
    if (player) {
      try {
        player.pause();
        player.remove();
      } catch {
        // already released
      }
      player = null;
    }
    set({ playingId: null });
  },
}));

export function soundmarkFeatures(items: Soundmark[]): GeoJSON.FeatureCollection<GeoJSON.Point> {
  return {
    type: 'FeatureCollection',
    features: items.map((s) => ({
      type: 'Feature',
      id: s.id,
      properties: { id: s.id, state: stateOf(s) },
      geometry: { type: 'Point', coordinates: [s.lng, s.lat] },
    })),
  };
}
