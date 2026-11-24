import { File } from 'expo-file-system';
import { create } from 'zustand';

import { getProfile, saveProfile } from '@/db/profile';
import type { Profile } from '@/db/types';
import { authService, useAuth } from '@/lib/auth';
import { keepFile } from '@/lib/image-picker';

type State = {
  profile: Profile | null;
  load: () => Promise<void>;
  save: (patch: { display_name?: string | null; nickname?: string | null; bio?: string | null }) => Promise<void>;
  setAvatar: (pickedUri: string | null) => Promise<void>;
};

/** The signed-in account's profile: name, nickname, bio, avatar, join date. */
export const useProfile = create<State>((set, get) => ({
  profile: null,
  load: async () => {
    const u = useAuth.getState().user;
    if (!u) return set({ profile: null });
    const p = await getProfile(u.id, u.createdAt);
    // Fall back to the account name until a display name is set.
    set({ profile: { ...p, display_name: p.display_name ?? u.name } });
  },
  save: async (patch) => {
    const u = useAuth.getState().user;
    if (!u) return;
    await saveProfile(u.id, patch);
    await authService()
      .updateProfile({ name: patch.display_name, nickname: patch.nickname, bio: patch.bio })
      .catch(() => {}); // offline is fine; the local profile is the source of truth
    await useAuth.getState().refresh();
    await get().load();
  },
  setAvatar: async (pickedUri) => {
    const u = useAuth.getState().user;
    if (!u) return;
    const old = get().profile?.avatar_uri;
    const uri = pickedUri ? await keepFile(pickedUri, 'avatars', `${u.id}-${Date.now()}`) : null;
    await saveProfile(u.id, { avatar_uri: uri });
    if (old) {
      try {
        new File(old).delete();
      } catch {
        // already gone
      }
    }
    await get().load();
  },
}));

// Reload when the account changes.
useAuth.subscribe((s, prev) => {
  if (s.user?.id !== prev.user?.id) useProfile.getState().load();
});
