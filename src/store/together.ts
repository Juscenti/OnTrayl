import { create } from 'zustand';

import { addFriend } from '@/db/friends';
import { useAuth } from '@/lib/auth';
import { notifyFriend } from '@/lib/notify';
import { createMockRealtime } from '@/lib/realtime/mock';
import { createSupabaseRealtime } from '@/lib/realtime/supabase-realtime';
import type { MatchPrefs, Peer, Progress, RealtimeService, RoomState } from '@/lib/realtime/types';
import { supabase } from '@/lib/supabase';
import { useRunStore } from '@/store/run-store';
import { useSettings } from '@/store/settings';

/**
 * Run Together state machine:
 *   idle → lobby (friends room) ─┐
 *   idle → queue → matched ──────┴→ countdown → running → after (stranger: "Run again sometime?") → idle
 */
export type Phase = 'idle' | 'lobby' | 'queue' | 'matched' | 'countdown' | 'running' | 'after';

type State = {
  phase: Phase;
  room: RoomState | null;
  partner: Peer | null;
  partnerProgress: Progress | null;
  prefs: MatchPrefs | null;
  runId: number | null;
  again: null | 'waiting' | 'friends' | 'no';
  error: string | null;
  createRoom: () => Promise<void>;
  joinRoom: (code: string) => Promise<void>;
  startRoom: () => Promise<void>;
  findPartner: (prefs: MatchPrefs) => Promise<void>;
  ready: () => Promise<void>;
  skip: () => Promise<void>;
  reportBlock: () => Promise<void>;
  /** Called by the countdown at zero: starts GPS tracking for this run. */
  beginRun: () => Promise<void>;
  /** Called when the runner ends the run. */
  finished: (runId: number) => Promise<void>;
  answerAgain: (yes: boolean) => Promise<void>;
  reset: () => Promise<void>;
};

let svc: RealtimeService | null = null;
let svcKey = '';
let unsubs: (() => void)[] = [];
let sender: ReturnType<typeof setInterval> | null = null;

function me(): Peer {
  const u = useAuth.getState().user;
  return { id: u?.id ?? `anon-${Math.random().toString(36).slice(2, 8)}`, name: u?.name ?? u?.email?.split('@')[0] ?? 'Runner' };
}

/** Mock unless Supabase is configured and the dev "mock realtime" toggle is off. */
export function realtime(): RealtimeService {
  const useMock = useSettings.getState().mock_realtime || !supabase;
  const m = me();
  const key = `${useMock ? 'mock' : 'sb'}:${m.id}`;
  if (!svc || key !== svcKey) {
    unsubs.forEach((u) => u());
    unsubs = [];
    svc = useMock ? createMockRealtime(m) : createSupabaseRealtime(supabase!, m);
    svcKey = key;
    unsubs.push(
      svc.onRoom((room) => {
        const s = useTogether.getState();
        const partner = room.peers.find((p) => p.id !== m.id) ?? s.partner;
        const phase = room.startAt && (s.phase === 'lobby' || s.phase === 'matched') ? 'countdown' : s.phase;
        useTogether.setState({ room, partner, phase });
      }),
      svc.onMatch(({ room, partner }) => useTogether.setState({ phase: 'matched', room, partner })),
      svc.onProgress((id, p) => {
        if (id !== m.id) useTogether.setState({ partnerProgress: p });
      }),
    );
  }
  return svc;
}

function stopSender() {
  if (sender) clearInterval(sender);
  sender = null;
}

export const useTogether = create<State>((set, get) => ({
  phase: 'idle',
  room: null,
  partner: null,
  partnerProgress: null,
  prefs: null,
  runId: null,
  again: null,
  error: null,

  createRoom: async () => {
    try {
      const room = await realtime().createRoom();
      set({ phase: 'lobby', room, partner: null, partnerProgress: null, error: null });
    } catch (e) {
      set({ error: String(e) });
    }
  },
  joinRoom: async (code) => {
    try {
      const room = await realtime().joinRoom(code);
      set({ phase: 'lobby', room, partner: room.peers.find((p) => p.host) ?? null, partnerProgress: null, error: null });
    } catch (e) {
      set({ error: String(e) });
    }
  },
  startRoom: () => realtime().startRoom(),
  findPartner: async (prefs) => {
    set({ phase: 'queue', prefs, room: null, partner: null, partnerProgress: null, error: null });
    await realtime().queue(prefs);
  },
  ready: () => realtime().setReady(),
  skip: async () => {
    set({ phase: 'queue', room: null, partner: null });
    await realtime().skip();
  },
  reportBlock: async () => {
    const p = get().partner;
    set({ phase: 'queue', room: null, partner: null });
    if (p) await realtime().reportBlock(p.id);
  },

  beginRun: async () => {
    const { room, partner } = get();
    if (!room) return;
    await useRunStore.getState().start({
      type: room.kind === 'stranger' ? 'together_stranger' : 'together_friend',
      partnerId: partner?.id ?? null,
      partnerName: partner?.name ?? null,
    });
    set({ phase: 'running', runId: useRunStore.getState().run?.id ?? null });
    // Share progress every ~2 s: distance, pace, elapsed. Never coordinates.
    stopSender();
    sender = setInterval(() => {
      const rs = useRunStore.getState();
      if (!rs.run) return;
      const elapsed = rs.movingMs() / 1000;
      realtime().sendProgress({
        distance_m: rs.distance,
        pace: rs.distance > 10 ? elapsed / rs.distance : null,
        elapsed,
      });
    }, 2000);
  },

  finished: async (runId) => {
    stopSender();
    const { room } = get();
    set({ runId, phase: room?.kind === 'stranger' ? 'after' : 'idle', again: null });
    if (room?.kind !== 'stranger') {
      // Running together in a room connects you (source = room).
      for (const p of room?.peers ?? []) {
        if (p.id === me().id) continue;
        await addFriend({ userId: p.id, name: p.name, source: 'room', status: 'accepted' });
        await notifyFriend({ name: p.name, userId: p.id, source: 'room' });
      }
      await realtime().leave();
    }
  },

  answerAgain: async (yes) => {
    set({ again: 'waiting' });
    const mutual = await realtime().answerRunAgain(yes);
    const p = get().partner;
    if (mutual && p) {
      // Only when BOTH said yes does anything persist (source = stranger_run).
      await addFriend({ userId: p.id, name: p.name, source: 'stranger_run', status: 'accepted' });
      await notifyFriend({ name: p.name, userId: p.id, source: 'stranger_run' });
    }
    set({ again: mutual ? 'friends' : 'no' });
  },

  reset: async () => {
    stopSender();
    await realtime().leave();
    set({ phase: 'idle', room: null, partner: null, partnerProgress: null, prefs: null, runId: null, again: null, error: null });
  },
}));
