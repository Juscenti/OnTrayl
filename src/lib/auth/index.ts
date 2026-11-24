import { create } from 'zustand';

import { supabase } from '@/lib/supabase';
import { useSettings } from '@/store/settings';

import { localAuth } from './local';
import { supabaseAuth } from './supabase-auth';
import type { AuthService, User } from './types';

export type { AuthService, User } from './types';

/** Supabase when configured (and not overridden in dev settings), otherwise the local stub. */
export function authService(): AuthService {
  return supabase && !useSettings.getState().local_auth ? supabaseAuth(supabase) : localAuth;
}

type AuthState = {
  ready: boolean;
  user: User | null;
  init: () => Promise<void>;
  signUp: (email: string, password: string, name: string) => Promise<{ needsConfirm: boolean }>;
  logIn: (email: string, password: string) => Promise<void>;
  logOut: () => Promise<void>;
  /** Re-read the current user (after email or name changes). */
  refresh: () => Promise<void>;
};

let unsubscribe: (() => void) | null = null;

export const useAuth = create<AuthState>((set) => ({
  ready: false,
  user: null,
  init: async () => {
    const svc = authService();
    unsubscribe?.();
    unsubscribe = svc.onChange((user) => set({ user }));
    try {
      set({ user: await svc.currentUser(), ready: true });
    } catch {
      set({ user: null, ready: true });
    }
  },
  signUp: async (email, password, name) => {
    const r = await authService().signUp(email, password, name);
    if (r.user) set({ user: r.user });
    return { needsConfirm: !r.user };
  },
  logIn: async (email, password) => {
    set({ user: await authService().logIn(email, password) });
  },
  logOut: async () => {
    await authService().logOut();
    set({ user: null });
  },
  refresh: async () => {
    set({ user: await authService().currentUser() });
  },
}));

// Switching between Supabase and the local stub (dev setting) re-reads the session.
useSettings.subscribe((s, prev) => {
  if (s.local_auth !== prev.local_auth) useAuth.getState().init();
});
