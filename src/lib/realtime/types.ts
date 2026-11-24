/** A runner in a room or match. Never carries a location. */
export type Peer = {
  id: string;
  name: string;
  host?: boolean;
  ready?: boolean;
  /** Typical pace, seconds per metre (shown in the match card). */
  paceSPerM?: number | null;
};

/** What each phone sends every ~2 s during a run. NEVER coordinates. */
export type Progress = { distance_m: number; pace: number | null; elapsed: number };

export type RoomState = {
  code: string;
  peers: Peer[];
  /** Epoch ms when everyone's run starts (synced 3-2-1), or null before the host starts. */
  startAt: number | null;
  /** Stranger runs have a target distance; friend rooms are open-ended. */
  targetM: number | null;
  kind: 'friends' | 'stranger';
};

export type MatchPrefs = { distanceM: number; paceMin: number; paceMax: number };

export type Match = { room: RoomState; partner: Peer };

/**
 * Swappable realtime backend. Screens and the together store only talk to this interface;
 * see mock.ts (simulated partner) and supabase-realtime.ts.
 */
export interface RealtimeService {
  readonly kind: 'mock' | 'supabase';
  // Friend rooms
  createRoom(): Promise<RoomState>;
  joinRoom(code: string): Promise<RoomState>;
  /** Host only: everyone counts down 3-2-1 to the same moment. */
  startRoom(): Promise<void>;
  // Stranger matchups
  queue(prefs: MatchPrefs): Promise<void>;
  cancelQueue(): Promise<void>;
  setReady(): Promise<void>;
  skip(): Promise<void>;
  reportBlock(peerId: string): Promise<void>;
  // During and after a run
  sendProgress(p: Progress): void;
  /** Resolves true only if BOTH runners said yes. */
  answerRunAgain(yes: boolean): Promise<boolean>;
  leave(): Promise<void>;
  // Events
  onRoom(cb: (r: RoomState) => void): () => void;
  onMatch(cb: (m: Match) => void): () => void;
  onProgress(cb: (peerId: string, p: Progress) => void): () => void;
}

export function roomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O or 1/I
  return Array.from({ length: 6 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
}

/** A tiny event hub used by both implementations. */
export function emitter<T extends unknown[]>() {
  const subs = new Set<(...a: T) => void>();
  return {
    on(fn: (...a: T) => void) {
      subs.add(fn);
      return () => {
        subs.delete(fn);
      };
    },
    emit(...a: T) {
      subs.forEach((fn) => fn(...a));
    },
  };
}
