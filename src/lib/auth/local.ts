import Storage from 'expo-sqlite/kv-store';

import type { AuthService, User } from './types';

/**
 * Local auth stub so the app is fully usable without a backend.
 * TODO(auth): this is NOT secure. Passwords are only hashed with a toy hash and accounts live on
 * this phone. Replace with Supabase Auth (already implemented in supabase-auth.ts) for real users.
 */
const USERS = 'auth.local.users';
const SESSION = 'auth.local.session';

type Stored = { id: string; email: string; name: string | null; hash: string };

const listeners = new Set<(u: User | null) => void>();

function users(): Record<string, Stored> {
  try {
    return JSON.parse(Storage.getItemSync(USERS) ?? '{}');
  } catch {
    return {};
  }
}

// TODO(auth): toy hash for the stub only.
function hash(s: string) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return String(h >>> 0);
}

const pub = (u: Stored): User => ({ id: u.id, email: u.email, name: u.name });

function setSession(u: User | null) {
  if (u) Storage.setItemSync(SESSION, JSON.stringify(u));
  else Storage.removeItemSync(SESSION);
  listeners.forEach((fn) => fn(u));
}

export const localAuth: AuthService = {
  kind: 'local',
  async signUp(email, password, name) {
    const key = email.trim().toLowerCase();
    const all = users();
    if (all[key]) throw new Error('An account with that email already exists on this phone.');
    if (password.length < 6) throw new Error('Use at least 6 characters.');
    const u: Stored = { id: `local-${Date.now().toString(36)}`, email: key, name: name.trim() || null, hash: hash(password) };
    Storage.setItemSync(USERS, JSON.stringify({ ...all, [key]: u }));
    setSession(pub(u));
    return { user: pub(u) };
  },
  async logIn(email, password) {
    const u = users()[email.trim().toLowerCase()];
    if (!u || u.hash !== hash(password)) throw new Error('Wrong email or password.');
    setSession(pub(u));
    return pub(u);
  },
  async logOut() {
    setSession(null);
  },
  async currentUser() {
    try {
      const s = Storage.getItemSync(SESSION);
      return s ? (JSON.parse(s) as User) : null;
    } catch {
      return null;
    }
  },
  onChange(cb) {
    listeners.add(cb);
    return () => {
      listeners.delete(cb);
    };
  },
};
