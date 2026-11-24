import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import * as Location from 'expo-location';
import { Directory, File, Paths } from 'expo-file-system';
import { create } from 'zustand';

import { addPin, deletePin, listPins, markPinHeard, markPinUnlocked } from '@/db/pins';
import type { Pin, PinType, Visibility } from '@/db/types';
import { useAuth } from '@/lib/auth';
import { useRunStore } from '@/store/run-store';

import { duck, unduck } from './cues';
import { haversine, type LatLng } from './geo';

export const UNLOCK_RADIUS_M = 30;
export const MAX_CLIP_S = 30;
export const NOTE_MAX = 140;
/** Speed gate (rule 9): above this, dropping is blocked. 25 km/h. */
export const SPEED_GATE_MPS = 25 / 3.6;

export const CATEGORIES: Record<PinType, string[]> = {
  sound: ['Tip', 'Motivation', 'Ambient', 'Story', 'Music'],
  photo: ['View', 'Landmark', 'Tip', 'Heads up'],
  note: ['Tip', 'View', 'Story', 'Heads up'],
};

export type PinState = 'locked' | 'unlocked' | 'heard';
/** Sounds unlock by proximity (rule 6). Photos and notes from you are always visible. */
export const stateOf = (p: Pin): PinState => (p.heard_at ? 'heard' : p.unlocked_at ? 'unlocked' : 'locked');

const pinsDir = () => {
  const dir = new Directory(Paths.document, 'pins');
  if (!dir.exists) dir.create({ intermediates: true });
  return dir;
};

/** The pin's file isn't on this phone any more (e.g. pins saved before the copy fix). */
export class MissingFileError extends Error {
  constructor() {
    super('This pin’s file is missing on this phone, so it can’t be played. You can delete it and drop it again.');
  }
}

export function fileExists(uri: string | null) {
  if (!uri) return false;
  try {
    return new File(uri).exists;
  } catch {
    return false;
  }
}

export class SpeedGateError extends Error {
  constructor() {
    super('Looks like you’re in a vehicle. Dropping is paused above 25 km/h.');
  }
}

/**
 * Where you are right now, plus your speed. Uses the run's latest fix when it's fresh,
 * otherwise asks for a new position.
 */
export async function currentPlace(): Promise<{ at: LatLng; speed: number | null; runId: number | null }> {
  const { run, lastFix } = useRunStore.getState();
  if (run && lastFix && Date.now() - lastFix.t < 10_000) {
    return { at: lastFix, speed: lastFix.speed, runId: run.id };
  }
  const { status } = await Location.requestForegroundPermissionsAsync();
  if (status !== 'granted') throw new Error('Location is needed to pin something to this spot.');
  const l = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
  return { at: { lat: l.coords.latitude, lng: l.coords.longitude }, speed: l.coords.speed, runId: run?.id ?? null };
}

/** Throws SpeedGateError above 25 km/h. Standing still (or unknown speed) is always allowed. */
export function assertSpeedOk(speed: number | null) {
  if (speed != null && speed > SPEED_GATE_MPS) throw new SpeedGateError();
}

type Store = {
  items: Pin[];
  playingId: number | null;
  refresh: () => Promise<void>;
  drop: (p: {
    type: PinType;
    fileUri?: string | null;
    durationS?: number | null;
    text?: string | null;
    category: string | null;
    visibility: Visibility;
  }) => Promise<number>;
  remove: (p: Pin) => Promise<void>;
  /** Unlock every sound within range of `pos`. Returns the pins that just unlocked. */
  checkProximity: (pos: LatLng) => Promise<Pin[]>;
  play: (p: Pin) => Promise<void>;
  stopPlayback: () => void;
};

let player: AudioPlayer | null = null;

export const usePins = create<Store>((set, get) => ({
  items: [],
  playingId: null,

  refresh: async () => set({ items: await listPins() }),

  drop: async (p) => {
    const place = await currentPlace();
    assertSpeedOk(place.speed);
    let fileUri: string | null = null;
    if (p.fileUri) {
      // Keep the file in the app's documents. TODO(sync): upload photos to Supabase Storage too.
      const src = new File(p.fileUri);
      const ext = p.fileUri.split('.').pop()?.split('?')[0] || (p.type === 'photo' ? 'jpg' : 'm4a');
      const dest = new File(pinsDir(), `${p.type}-${Date.now()}.${ext}`);
      // copy() is async in SDK 58: wait for it, and check the file really landed, before
      // touching the original. (Deleting first is what left earlier pins with missing files.)
      await src.copy(dest);
      if (!dest.exists) throw new Error('Could not save the file. Try again.');
      try {
        src.delete();
      } catch {
        // picker cache files may be read-only
      }
      fileUri = dest.uri;
    }
    const id = await addPin({
      type: p.type,
      lat: place.at.lat,
      lng: place.at.lng,
      runId: place.runId,
      fileUri,
      durationS: p.durationS ?? null,
      text: p.text ?? null,
      category: p.category,
      visibility: p.visibility,
      authorId: useAuth.getState().user?.id ?? null,
    });
    await get().refresh();
    return id;
  },

  remove: async (p) => {
    if (p.file_uri) {
      try {
        const f = new File(p.file_uri);
        if (f.exists) f.delete();
      } catch {
        // file already gone
      }
    }
    await deletePin(p.id);
    await get().refresh();
  },

  checkProximity: async (pos) => {
    const fresh = get().items.filter((p) => !p.unlocked_at && haversine(pos, p) <= UNLOCK_RADIUS_M);
    for (const p of fresh) await markPinUnlocked(p.id);
    if (fresh.length) await get().refresh();
    return fresh;
  },

  play: async (p) => {
    if (p.type !== 'sound' || !p.unlocked_at || !p.file_uri) return;
    if (!fileExists(p.file_uri)) throw new MissingFileError();
    get().stopPlayback();
    await duck(); // pins duck the runner's music, never stop it (rule 3)
    player = createAudioPlayer({ uri: p.file_uri });
    const sub = player.addListener('playbackStatusUpdate', (st) => {
      if (st.didJustFinish) {
        sub.remove();
        get().stopPlayback();
      }
    });
    player.play();
    set({ playingId: p.id });
    await markPinHeard(p.id);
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
      unduck();
    }
    set({ playingId: null });
  },
}));
