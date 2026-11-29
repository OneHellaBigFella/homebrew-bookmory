import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase, type Profile } from './supabase';

interface AuthCtx {
  ready: boolean;
  session: Session | null;
  profile: Profile | null;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const Ctx = createContext<AuthCtx>(null!);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(!supabase);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);

  const loadProfile = async (s: Session | null) => {
    if (!supabase || !s) { setProfile(null); return; }
    // Creates the Stacks profile on first sign-in (from the Google name/photo).
    const { data, error } = await supabase.rpc('stacks_ensure_profile');
    if (error) console.error('Could not load profile', error);
    setProfile((data as Profile | null) ?? null);
  };

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true); void loadProfile(data.session); });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => { setSession(s); void loadProfile(s); });
    return () => sub.subscription.unsubscribe();
  }, []);

  const value: AuthCtx = {
    ready, session, profile,
    async signInWithGoogle() {
      if (!supabase) return;
      await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: `${location.origin}/me` } });
    },
    async signOut() { await supabase?.auth.signOut(); },
    refreshProfile: () => loadProfile(session),
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
