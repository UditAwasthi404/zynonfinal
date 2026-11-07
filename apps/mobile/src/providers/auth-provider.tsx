import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import type { AuthResponse, SafeUser } from "@zynon/shared";
import { ApiError, api } from "@/lib/api";
import { tokenStorage } from "@/lib/storage";

type AuthContextValue = {
  user: SafeUser | null;
  loading: boolean;
  setSession: (auth: AuthResponse) => Promise<void>;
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
        await tokenStorage.hydrate();
        if (!tokenStorage.getAccess()) return;
        let me: SafeUser | null = null;
        for (let attempt = 0; attempt < 3 && !cancelled; attempt++) {
          try {
            me = await api.me();
            break;
          } catch (err) {
            const rejected =
              err instanceof ApiError && (err.status === 401 || err.status === 403);
            if (rejected) throw err;
            if (attempt < 2) {
              await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
            }
          }
        }
        if (!cancelled && me) setUser(me);
      } catch {
        await tokenStorage.clear();
        if (!cancelled) setUser(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const setSession = useCallback(async (auth: AuthResponse) => {
    await tokenStorage.set(auth);
    setUser(auth.user);
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } catch {
      // still clear local session
    }
    await tokenStorage.clear();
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
