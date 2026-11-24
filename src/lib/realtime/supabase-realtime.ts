import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';

import { emitter, roomCode, type Match, type MatchPrefs, type Peer, type Progress, type RealtimeService, type RoomState } from './types';

type PresenceMeta = Peer & { pace_min?: number; pace_max?: number; joined?: number };

/**
 * Supabase Realtime implementation.
 * - Rooms: channel `room:<CODE>`; presence = who's in (and ready); broadcast = start, progress,
 *   run-again answers.
 * - Stranger queue: channel `queue:<distance>`; presence lists waiting runners. The runner with
 *   the lower id pairs with the oldest compatible runner and broadcasts the match.
 * Only distance, pace and elapsed time are ever sent; never coordinates.
 * TODO(realtime): server-authoritative clock for the countdown (currently device clocks), and
 * moderation for report/block.
 */
export function createSupabaseRealtime(sb: SupabaseClient, me: Peer): RealtimeService {
  const roomEv = emitter<[RoomState]>();
  const matchEv = emitter<[Match]>();
  const progEv = emitter<[string, Progress]>();
  let room: RoomState | null = null;
  let roomCh: RealtimeChannel | null = null;
  let queueCh: RealtimeChannel | null = null;
  let prefs: MatchPrefs | null = null;
  const skipped = new Set<string>();
  let againResolve: ((v: boolean) => void) | null = null;
  let myAgain: boolean | null = null;
  let theirAgain: boolean | null = null;
  let ready = false;

  const push = () => room && roomEv.emit({ ...room, peers: [...room.peers] });

  async function joinChannel(code: string, kind: RoomState['kind'], targetM: number | null, host: boolean) {
    await roomCh?.unsubscribe();
    room = { code, peers: [], startAt: null, targetM, kind };
    ready = false;
    const ch = sb.channel(`room:${code}`, { config: { presence: { key: me.id }, broadcast: { self: false } } });
    ch.on('presence', { event: 'sync' }, () => {
      if (!room) return;
      const state = ch.presenceState<PresenceMeta>();
      room.peers = Object.values(state).map((metas) => metas[metas.length - 1]);
      push();
      // Stranger runs start once both runners are ready; the lower id announces the start.
      if (room.kind === 'stranger' && !room.startAt && room.peers.length === 2 && room.peers.every((p) => p.ready)) {
        const leader = [...room.peers].sort((a, b) => a.id.localeCompare(b.id))[0];
        if (leader.id === me.id) broadcastStart();
      }
    });
    ch.on('broadcast', { event: 'start' }, ({ payload }) => {
      if (!room) return;
      room.startAt = payload.startAt as number;
      push();
    });
    ch.on('broadcast', { event: 'progress' }, ({ payload }) => {
      progEv.emit(payload.id as string, payload.p as Progress);
    });
    ch.on('broadcast', { event: 'again' }, ({ payload }) => {
      theirAgain = !!payload.yes;
      settleAgain();
    });
    await new Promise<void>((resolve, reject) =>
      ch.subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          await ch.track({ ...me, host, ready: false });
          resolve();
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') reject(new Error(`Realtime: ${status}`));
      }),
    );
    roomCh = ch;
    return { ...room };
  }

  function broadcastStart() {
    if (!room || !roomCh) return;
    room.startAt = Date.now() + 4000;
    roomCh.send({ type: 'broadcast', event: 'start', payload: { startAt: room.startAt } });
    push();
  }

  function settleAgain() {
    if (myAgain == null || theirAgain == null || !againResolve) return;
    againResolve(myAgain && theirAgain);
    againResolve = null;
  }

  async function joinQueue(p: MatchPrefs) {
    await queueCh?.unsubscribe();
    const ch = sb.channel(`queue:${p.distanceM}`, { config: { presence: { key: me.id }, broadcast: { self: true } } });
    ch.on('presence', { event: 'sync' }, () => {
      const waiting = Object.values(ch.presenceState<PresenceMeta>())
        .map((m) => m[m.length - 1])
        .filter((x) => x.id !== me.id && !skipped.has(x.id))
        .filter((x) => (x.pace_max ?? 9) >= p.paceMin && (x.pace_min ?? 0) <= p.paceMax)
        .sort((a, b) => (a.joined ?? 0) - (b.joined ?? 0));
      const other = waiting[0];
      if (other && me.id < other.id) {
        ch.send({ type: 'broadcast', event: 'match', payload: { a: me, b: other, code: roomCode() } });
      }
    });
    ch.on('broadcast', { event: 'match' }, async ({ payload }) => {
      const { a, b, code } = payload as { a: Peer; b: Peer; code: string };
      if (a.id !== me.id && b.id !== me.id) return;
      const partner = a.id === me.id ? b : a;
      await ch.unsubscribe();
      queueCh = null;
      const r = await joinChannel(code, 'stranger', p.distanceM, false);
      matchEv.emit({ room: r, partner });
    });
    ch.subscribe(async (status) => {
      if (status === 'SUBSCRIBED') {
        await ch.track({ ...me, pace_min: p.paceMin, pace_max: p.paceMax, joined: Date.now() });
      }
    });
    queueCh = ch;
  }

  return {
    kind: 'supabase',
    createRoom: () => joinChannel(roomCode(), 'friends', null, true),
    joinRoom: (code) => joinChannel(code.toUpperCase(), 'friends', null, false),
    async startRoom() {
      broadcastStart();
    },
    async queue(p) {
      prefs = p;
      await joinQueue(p);
    },
    async cancelQueue() {
      prefs = null;
      await queueCh?.unsubscribe();
      queueCh = null;
    },
    async setReady() {
      ready = true;
      await roomCh?.track({ ...me, ready });
    },
    async skip() {
      room?.peers.filter((x) => x.id !== me.id).forEach((x) => skipped.add(x.id));
      await roomCh?.unsubscribe();
      roomCh = null;
      room = null;
      if (prefs) await joinQueue(prefs);
    },
    async reportBlock(peerId) {
      skipped.add(peerId);
      // TODO(safety): persist the report server-side for moderation and block them for good.
      await this.skip();
    },
    sendProgress(p) {
      roomCh?.send({ type: 'broadcast', event: 'progress', payload: { id: me.id, p } });
    },
    answerRunAgain(yes) {
      myAgain = yes;
      theirAgain = null;
      roomCh?.send({ type: 'broadcast', event: 'again', payload: { yes } });
      return new Promise<boolean>((resolve) => {
        againResolve = resolve;
        settleAgain();
        // If the partner never answers, nothing is shared.
        setTimeout(() => {
          if (againResolve === resolve) {
            againResolve = null;
            resolve(false);
          }
        }, 60_000);
      });
    },
    async leave() {
      await roomCh?.unsubscribe();
      await queueCh?.unsubscribe();
      roomCh = queueCh = null;
      room = null;
      prefs = null;
    },
    onRoom: roomEv.on,
    onMatch: matchEv.on,
    onProgress: progEv.on,
  };
}
