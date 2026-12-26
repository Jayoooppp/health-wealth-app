import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import type { Session } from "@supabase/supabase-js";
import { api, ApiError } from "../api/client";
import { isSupabaseConfigured, supabase } from "../lib/supabase";
import { unregisterPushTokenOnSignOut } from "../services/notifications";
import type {
  MeResponse,
  OnboardingPayload,
  UpdateSettingsPayload,
} from "../types/api";

interface AuthContextValue {
  session: Session | null;
  me: MeResponse | null;
  initializing: boolean;
  loadingMe: boolean;
  meError: string | null;
  isConfigured: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string) => Promise<{ needsEmailConfirm: boolean }>;
  signOut: () => Promise<void>;
  refreshMe: () => Promise<void>;
  submitOnboarding: (payload: OnboardingPayload) => Promise<MeResponse>;
  saveSettings: (payload: UpdateSettingsPayload) => Promise<MeResponse>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [me, setMe] = useState<MeResponse | null>(null);
  const [initializing, setInitializing] = useState(true);
  const [loadingMe, setLoadingMe] = useState(false);
  const [meError, setMeError] = useState<string | null>(null);

  const loadMe = useCallback(async () => {
    setLoadingMe(true);
    setMeError(null);
    try {
      const data = await api.getMe();
      setMe(data);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setMe(null);
      }
      setMeError(
        err instanceof Error ? err.message : "Could not load your profile",
      );
    } finally {
      setLoadingMe(false);
    }
  }, []);

  useEffect(() => {
    let active = true;

    if (!isSupabaseConfigured) {
      setInitializing(false);
      return;
    }

    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setSession(data.session ?? null);
      setInitializing(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, nextSession) => {
        if (!active) return;
        setSession(nextSession ?? null);
        if (!nextSession) {
          setMe(null);
          setMeError(null);
        }
      },
    );

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (session?.access_token) {
      void loadMe();
    }
  }, [session?.access_token, loadMe]);

  const signIn = useCallback(async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) {
      throw new Error(error.message);
    }
  }, []);

  const signUp = useCallback(async (email: string, password: string) => {
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
    });
    if (error) {
      throw new Error(error.message);
    }
    return { needsEmailConfirm: !data.session };
  }, []);

  const signOut = useCallback(async () => {
    await unregisterPushTokenOnSignOut();
    await supabase.auth.signOut();
    setMe(null);
    setMeError(null);
  }, []);

  const submitOnboarding = useCallback(async (payload: OnboardingPayload) => {
    const updated = await api.completeOnboarding(payload);
    setMe(updated);
    setMeError(null);
    return updated;
  }, []);

  const saveSettings = useCallback(async (payload: UpdateSettingsPayload) => {
    const updated = await api.updateSettings(payload);
    setMe(updated);
    setMeError(null);
    return updated;
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      me,
      initializing,
      loadingMe,
      meError,
      isConfigured: isSupabaseConfigured,
      signIn,
      signUp,
      signOut,
      refreshMe: loadMe,
      submitOnboarding,
      saveSettings,
    }),
    [
      session,
      me,
      initializing,
      loadingMe,
      meError,
      signIn,
      signUp,
      signOut,
      loadMe,
      submitOnboarding,
      saveSettings,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
