import type { SupabaseClient, User as SbUser } from '@supabase/supabase-js';

import type { AuthService, User } from './types';

const toUser = (u: SbUser): User => ({
  id: u.id,
  email: u.email ?? '',
  name: (u.user_metadata?.name as string | undefined) ?? null,
  createdAt: u.created_at ? Date.parse(u.created_at) : undefined,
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
    async updateEmail(email) {
      const { error } = await sb.auth.updateUser({ email: email.trim() });
      if (error) throw error;
      return { needsConfirm: true };
    },
    async updatePassword(current, next) {
      // Re-check the current password before changing it.
      const { data } = await sb.auth.getUser();
      const email = data.user?.email;
      if (!email) throw new Error('Not logged in.');
      const check = await sb.auth.signInWithPassword({ email, password: current });
      if (check.error) throw new Error('Your current password is wrong.');
      const { error } = await sb.auth.updateUser({ password: next });
      if (error) throw error;
    },
    async updateProfile(meta) {
      // Stored in auth user metadata (no schema change needed); username mirrors the name.
      // TODO(sync): upload the avatar to Storage and add bio/nickname columns to profiles.
      const { data, error } = await sb.auth.updateUser({ data: meta });
      if (error) throw error;
      if (meta.name !== undefined && data.user) {
        await sb.from('profiles').update({ username: meta.name }).eq('id', data.user.id);
      }
    },
    onChange(cb) {
      const { data } = sb.auth.onAuthStateChange((_e, session) => cb(session ? toUser(session.user) : null));
      return () => data.subscription.unsubscribe();
    },
  };
}
