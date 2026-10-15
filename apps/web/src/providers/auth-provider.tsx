"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { api } from "@/lib/api";
import { cacheInvalidateAll } from "@/lib/query-cache";
import {
  disconnectRealtimeSocket,
  syncRealtimeAuth,
} from "@/lib/socket";
import { tokenStorage } from "@/lib/storage";
import type { AuthResponse, SafeUser } from "@/lib/types";

type AuthContextValue = {
  user: SafeUser | null;
  loading: boolean;
  setSession: (auth: AuthResponse) => void;
  refreshUser: () => Promise<void>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SafeUser | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    if (!tokenStorage.getAccess()) {
      setUser(null);
      return;
    }
    const me = await api.me();
    setUser(me);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        if (!tokenStorage.getAccess()) return;
        const me = await api.me();
        if (!cancelled) {
          setUser(me);
          syncRealtimeAuth();
        }
      } catch {
        tokenStorage.clear();
        disconnectRealtimeSocket();
        if (!cancelled) setUser(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const setSession = useCallback((auth: AuthResponse) => {
    tokenStorage.set(auth);
    setUser(auth.user);
    syncRealtimeAuth({ forceReconnect: true });
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } catch {
      // still clear local session
    }
    tokenStorage.clear();
    cacheInvalidateAll();
    disconnectRealtimeSocket();
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, loading, setSession, refreshUser, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
