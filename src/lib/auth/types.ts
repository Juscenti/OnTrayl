export type User = { id: string; email: string; name: string | null; createdAt?: number };

/** Swappable auth backend. Screens only talk to this (through useAuth). */
export interface AuthService {
  readonly kind: 'supabase' | 'local';
  /** Returns the user, or null when the account needs email confirmation first. */
  signUp(email: string, password: string, name: string): Promise<{ user: User | null }>;
  logIn(email: string, password: string): Promise<User>;
  logOut(): Promise<void>;
  /** The persisted session's user, if any. */
  currentUser(): Promise<User | null>;
  onChange(cb: (user: User | null) => void): () => void;
  /** Supabase sends a confirmation link to the new address. */
  updateEmail(email: string): Promise<{ needsConfirm: boolean }>;
  updatePassword(current: string, next: string): Promise<void>;
  /** Display name and other public profile fields (best effort). */
  updateProfile(meta: { name?: string | null; nickname?: string | null; bio?: string | null }): Promise<void>;
}
