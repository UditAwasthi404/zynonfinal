import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { api, ApiError } from "@/lib/api";
import {
  disconnectRealtimeSocket,
  syncRealtimeAuth,
} from "@/lib/socket";
import { tokenStorage } from "@/lib/storage";
import type { AuthResponse, SafeUser } from "@/lib/types";

type AuthContextValue = {
  user: SafeUser | null;
  loading: boolean;
  setSession: (res: AuthResponse) => Promise<void>;
  refreshUser: () => Promise<void>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SafeUser | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    const access = await tokenStorage.getAccess();
    if (!access) {
      setUser(null);
      return;
    }
    try {
      setUser(await api.me());
      void syncRealtimeAuth();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        await tokenStorage.clear();
        disconnectRealtimeSocket();
        setUser(null);
      }
    }
  }, []);

  useEffect(() => {
    void (async () => {
      try {
        await refreshUser();
      } finally {
        setLoading(false);
      }
    })();
  }, [refreshUser]);

  useEffect(() => {
    if (!user) return;
    void import("@/lib/push")
      .then((m) => m.registerForPushNotifications())
      .catch(() => undefined);
  }, [user?.id]);

  const setSession = useCallback(async (res: AuthResponse) => {
    await tokenStorage.set(res);
    setUser(res.user);
    void syncRealtimeAuth({ forceReconnect: true });
    void import("@/lib/push")
      .then((m) => m.registerForPushNotifications())
      .catch(() => undefined);
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } catch {
      /* ignore */
    }
    disconnectRealtimeSocket();
    await tokenStorage.clear();
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({ user, loading, setSession, refreshUser, logout }),
    [user, loading, setSession, refreshUser, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth requires AuthProvider");
  return ctx;
}
