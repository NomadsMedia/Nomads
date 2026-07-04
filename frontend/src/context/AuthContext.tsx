import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import { storage } from "@/src/utils/storage";
import { apiFetch, TOKEN_KEY } from "@/src/api/client";

export type User = {
  user_id: string;
  name: string | null;
  email: string;
  picture: string | null;
  provider: string;
  wallet_balance: number;
  first_call_used: boolean;
  referral_code: string | null;
  referral_count: number;
  referral_earnings: number;
  referred_by: string | null;
};

type AuthState = {
  user: User | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (name: string, email: string, password: string, referralCode?: string) => Promise<void>;
  googleSignIn: (sessionId: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshUser: () => Promise<void>;
};

const AuthContext = createContext<AuthState | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const persistToken = async (token: string) => {
    await storage.secureSet(TOKEN_KEY, token);
  };

  const bootstrap = useCallback(async () => {
    try {
      const token = await storage.secureGet<string>(TOKEN_KEY, "");
      if (!token) {
        setUser(null);
        return;
      }
      const data = await apiFetch<{ user: User }>("/auth/me");
      setUser(data.user);
    } catch {
      await storage.secureRemove(TOKEN_KEY);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    bootstrap();
  }, [bootstrap]);

  const signIn = async (email: string, password: string) => {
    const data = await apiFetch<{ access_token: string; user: User }>("/auth/login", {
      method: "POST",
      auth: false,
      body: { email, password },
    });
    await persistToken(data.access_token);
    setUser(data.user);
  };

  const signUp = async (name: string, email: string, password: string, referralCode?: string) => {
    const data = await apiFetch<{ access_token: string; user: User }>("/auth/register", {
      method: "POST",
      auth: false,
      body: { name, email, password, referral_code: referralCode || null },
    });
    await persistToken(data.access_token);
    setUser(data.user);
  };

  const googleSignIn = async (sessionId: string) => {
    const data = await apiFetch<{ access_token: string; user: User }>("/auth/google", {
      method: "POST",
      auth: false,
      body: { session_id: sessionId },
    });
    await persistToken(data.access_token);
    setUser(data.user);
  };

  const signOut = async () => {
    try {
      await apiFetch("/auth/logout", { method: "POST" });
    } catch {}
    await storage.secureRemove(TOKEN_KEY);
    setUser(null);
  };

  const refreshUser = async () => {
    try {
      const data = await apiFetch<{ user: User }>("/auth/me");
      setUser(data.user);
    } catch {}
  };

  return (
    <AuthContext.Provider value={{ user, loading, signIn, signUp, googleSignIn, signOut, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
