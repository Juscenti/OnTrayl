import type { SupabaseClient, User as SbUser } from '@supabase/supabase-js';

import type { AuthService, User } from './types';

const toUser = (u: SbUser): User => ({
  id: u.id,
  email: u.email ?? '',
  name: (u.user_metadata?.name as string | undefined) ?? null,
});

/** Supabase Auth. The session persists through the client's localStorage (expo-sqlite). */
export function supabaseAuth(sb: SupabaseClient): AuthService {
  return {
    kind: 'supabase',
    async signUp(email, password, name) {
      const { data, error } = await sb.auth.signUp({
        email: email.trim(),
        password,
        options: { data: { name: name.trim() || null } },
      });
      if (error) throw error;
      if (data.user && name.trim()) {
        // Best effort: mirror the display name into profiles.username.
        await sb.from('profiles').update({ username: name.trim() }).eq('id', data.user.id);
      }
      // With email confirmation on, there's a user but no session until they confirm.
      return { user: data.session && data.user ? toUser(data.user) : null };
    },
    async logIn(email, password) {
      const { data, error } = await sb.auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw error;
      return toUser(data.user);
    },
    async logOut() {
      await sb.auth.signOut();
    },
    async currentUser() {
      const { data } = await sb.auth.getSession();
      return data.session ? toUser(data.session.user) : null;
    },
    onChange(cb) {
      const { data } = sb.auth.onAuthStateChange((_e, session) => cb(session ? toUser(session.user) : null));
      return () => data.subscription.unsubscribe();
    },
  };
}
