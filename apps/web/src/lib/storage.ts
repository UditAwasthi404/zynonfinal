const ACCESS = "zynon.accessToken";
const REFRESH = "zynon.refreshToken";
const SESSION = "zynon.sessionId";

export const tokenStorage = {
  getAccess(): string | null {
    if (typeof window === "undefined") return null;
    return localStorage.getItem(ACCESS);
  },
  getRefresh(): string | null {
    if (typeof window === "undefined") return null;
    return localStorage.getItem(REFRESH);
  },
  getSessionId(): string | null {
    if (typeof window === "undefined") return null;
    return localStorage.getItem(SESSION);
  },
  set(tokens: {
    accessToken: string;
    refreshToken: string;
    sessionId: string;
  }) {
    localStorage.setItem(ACCESS, tokens.accessToken);
    localStorage.setItem(REFRESH, tokens.refreshToken);
    localStorage.setItem(SESSION, tokens.sessionId);
  },
  clear() {
    localStorage.removeItem(ACCESS);
    localStorage.removeItem(REFRESH);
    localStorage.removeItem(SESSION);
  },
};
