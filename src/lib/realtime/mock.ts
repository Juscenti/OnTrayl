import { emitter, roomCode, type Match, type MatchPrefs, type Peer, type Progress, type RealtimeService, type RoomState } from './types';

/**
 * Mock realtime: a simulated partner so the whole Run Together flow works on one phone.
 * The partner joins rooms, accepts matches, runs at a configurable pace with random variation,
 * and answers "Run again sometime?" (yes about 70% of the time).
 */
export const MOCK = {
  joinDelayMs: 2000,
  matchDelayMs: 2500,
  readyDelayMs: 1500,
  /** Partner pace: your band's middle by default, else 5:30/km. Seconds per metre. */
  defaultPace: 0.33,
  variation: 0.06, // ±6% pace wobble
  yesChance: 0.7,
};

const NAMES = ['Maya', 'Tomás', 'Kemi', 'Ana', 'Rin', 'Jordan', 'Priya', 'Lucas'];
const pickName = () => NAMES[Math.floor(Math.random() * NAMES.length)];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function createMockRealtime(me: Peer): RealtimeService {
  const roomEv = emitter<[RoomState]>();
  const matchEv = emitter<[Match]>();
  const progEv = emitter<[string, Progress]>();
  let room: RoomState | null = null;
  let partner: Peer | null = null;
  let partnerPace = MOCK.defaultPace;
  let timers: ReturnType<typeof setTimeout>[] = [];
  let ticker: ReturnType<typeof setInterval> | null = null;
  let queued: MatchPrefs | null = null;

  const later = (ms: number, fn: () => void) => timers.push(setTimeout(fn, ms));
  const push = () => room && roomEv.emit({ ...room, peers: [...room.peers] });
  const clear = () => {
    timers.forEach(clearTimeout);
    timers = [];
    if (ticker) clearInterval(ticker);
    ticker = null;
  };

  /** Simulate the partner's progress every 2 s once the run starts. */
  function runPartner() {
    if (!room?.startAt || !partner || ticker) return;
    let distance = 0;
    let last = room.startAt;
    const p = partner;
    ticker = setInterval(() => {
      const now = Date.now();
      if (!room?.startAt || now < room.startAt) return;
      const pace = partnerPace * (1 + (Math.random() * 2 - 1) * MOCK.variation);
      distance += Math.max(0, now - Math.max(last, room.startAt)) / 1000 / pace;
      last = now;
      if (room.targetM) distance = Math.min(distance, room.targetM);
      progEv.emit(p.id, { distance_m: distance, pace, elapsed: (now - room.startAt) / 1000 });
    }, 2000);
  }

  function startCountdown() {
    if (!room) return;
    room.startAt = Date.now() + 4000;
    push();
    runPartner();
  }

  return {
    kind: 'mock',
    async createRoom() {
      clear();
      partner = null;
      room = { code: roomCode(), peers: [{ ...me, host: true }], startAt: null, targetM: null, kind: 'friends' };
      later(MOCK.joinDelayMs, () => {
        if (!room) return;
        partner = { id: `mock-${Date.now()}`, name: pickName() };
        room.peers.push(partner);
        push();
      });
      return { ...room };
    },
    async joinRoom(code) {
      clear();
      partner = { id: `mock-host-${code}`, name: pickName(), host: true };
      room = { code: code.toUpperCase(), peers: [partner, me], startAt: null, targetM: null, kind: 'friends' };
      // The simulated host starts a few seconds after you join.
      later(3500, startCountdown);
      return { ...room };
    },
    async startRoom() {
      startCountdown();
    },
    async queue(prefs) {
      clear();
      queued = prefs;
      partnerPace = (prefs.paceMin + prefs.paceMax) / 2;
      later(MOCK.matchDelayMs, () => {
        if (!queued) return;
        partner = { id: `mock-${Date.now()}`, name: pickName(), paceSPerM: partnerPace };
        room = { code: roomCode(), peers: [me, partner], startAt: null, targetM: prefs.distanceM, kind: 'stranger' };
        matchEv.emit({ room: { ...room }, partner });
        later(MOCK.readyDelayMs, () => {
          if (!room || !partner) return;
          partner.ready = true;
          push();
          if (room.peers.every((p) => p.ready)) startCountdown();
        });
      });
    },
    async cancelQueue() {
      queued = null;
      clear();
    },
    async setReady() {
      if (!room) return;
      const mine = room.peers.find((p) => p.id === me.id);
      if (mine) mine.ready = true;
      push();
      if (room.peers.every((p) => p.ready)) startCountdown();
    },
    async skip() {
      const prefs = queued;
      room = null;
      partner = null;
      clear();
      if (prefs) await this.queue(prefs);
    },
    async reportBlock(_peerId) {
      // TODO(safety): send the report to the backend for review.
      await this.skip();
    },
    sendProgress() {
      // The mock partner doesn't need your progress.
    },
    async answerRunAgain(yes) {
      await sleep(1200);
      return yes && Math.random() < MOCK.yesChance;
    },
    async leave() {
      clear();
      queued = null;
      room = null;
      partner = null;
    },
    onRoom: roomEv.on,
    onMatch: matchEv.on,
    onProgress: progEv.on,
  };
}
