'use client';

import { createContext, useContext, useEffect, useState, useCallback, ReactNode } from 'react';
import { getSupabaseBrowserClientWithRetry } from '@/lib/supabase-browser';
import type { SupabaseClient, User, Session } from '@supabase/supabase-js';

interface UserProfile {
  id: string;
  username: string | null;
  display_name: string | null;
  phone: string | null;
  avatar_url: string | null;
  is_active: boolean;
  role_id: string | null;
  role_name: string | null;
  role_display_name: string | null;
  permissions: string[];
}

interface AuthContextType {
  user: User | null;
  profile: UserProfile | null;
  session: Session | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  supabase: SupabaseClient | null;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signUp: (email: string, password: string, username: string, fullName?: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  profile: null,
  session: null,
  isLoading: true,
  isAuthenticated: false,
  supabase: null,
  signIn: async () => ({ error: 'Not initialized' }),
  signUp: async () => ({ error: 'Not initialized' }),
  signOut: async () => {},
  refreshProfile: async () => {},
});

export function useAuth() {
  return useContext(AuthContext);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [supabase, setSupabase] = useState<SupabaseClient | null>(null);

  const fetchProfile = useCallback(async (userId: string, token: string) => {
    try {
      const res = await fetch('/api/profile', {
        headers: { 'x-session': token },
      });
      if (res.ok) {
        const data = await res.json();
        setProfile(data);
      }
    } catch (err) {
      console.error('Failed to fetch profile:', err);
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!supabase) return;
    const { data: { session: currentSession } } = await supabase.auth.getSession();
    if (currentSession?.access_token && currentSession.user) {
      await fetchProfile(currentSession.user.id, currentSession.access_token);
    }
  }, [supabase, fetchProfile]);

  useEffect(() => {
    let mounted = true;

    async function init() {
      try {
        const client = await getSupabaseBrowserClientWithRetry();
        if (!mounted) return;
        setSupabase(client);

        const { data: { session: currentSession } } = await client.auth.getSession();
        if (!mounted) return;

        setSession(currentSession);
        setUser(currentSession?.user ?? null);

        if (currentSession?.access_token && currentSession?.user) {
          await fetchProfile(currentSession.user.id, currentSession.access_token);
        }
      } catch (err) {
        console.error('Auth init error:', err);
      } finally {
        if (mounted) setIsLoading(false);
      }
    }

    init();

    let subscription: { unsubscribe: () => void } | null = null;

    getSupabaseBrowserClientWithRetry().then((client) => {
      const { data: { subscription: sub } } = client.auth.onAuthStateChange((_event, newSession) => {
        if (!mounted) return;
        setSession(newSession);
        setUser(newSession?.user ?? null);
        if (!newSession) {
          setProfile(null);
        }
      });
      subscription = sub;
    });

    return () => {
      mounted = false;
      subscription?.unsubscribe();
    };
  }, [fetchProfile]);

  const signIn = useCallback(async (email: string, password: string) => {
    if (!supabase) return { error: '客户端未初始化' };
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return { error: error.message };
    
    setSession(data.session);
    setUser(data.user);
    if (data.session?.access_token && data.user) {
      await fetchProfile(data.user.id, data.session.access_token);
    }
    return { error: null };
  }, [supabase, fetchProfile]);

  const signUp = useCallback(async (email: string, password: string, username: string, fullName?: string) => {
    if (!supabase) return { error: '客户端未初始化' };
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName || username },
      },
    });
    if (error) return { error: error.message };

    if (data.session?.access_token && data.user) {
      setSession(data.session);
      setUser(data.user);
      // Create profile for new user
      try {
        await fetch('/api/profile', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-session': data.session.access_token,
          },
          body: JSON.stringify({ username, display_name: fullName || username }),
        });
        await fetchProfile(data.user.id, data.session.access_token);
      } catch (err) {
        console.error('Failed to create profile:', err);
      }
    }
    return { error: null };
  }, [supabase, fetchProfile]);

  const signOut = useCallback(async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setSession(null);
    setUser(null);
    setProfile(null);
  }, [supabase]);

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        session,
        isLoading,
        isAuthenticated: !!user,
        supabase,
        signIn,
        signUp,
        signOut,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
