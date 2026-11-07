import * as SecureStore from "expo-secure-store";
import AsyncStorage from "@react-native-async-storage/async-storage";

const ACCESS = "zynon.accessToken";
const REFRESH = "zynon.refreshToken";
const SESSION = "zynon.sessionId";
const AUTH_NOTICE = "zynon.authNotice";

async function getSecure(key: string) {
  try {
    return await SecureStore.getItemAsync(key);
  } catch {
    return AsyncStorage.getItem(key);
  }
}

async function setSecure(key: string, value: string) {
  try {
    await SecureStore.setItemAsync(key, value);
  } catch {
    await AsyncStorage.setItem(key, value);
  }
}

async function deleteSecure(key: string) {
  try {
    await SecureStore.deleteItemAsync(key);
  } catch {
    await AsyncStorage.removeItem(key);
  }
}

/** In-memory cache so sync getters work after hydrate (matches web localStorage feel). */
let cache = {
  accessToken: null as string | null,
  refreshToken: null as string | null,
  sessionId: null as string | null,
};

export const tokenStorage = {
  async hydrate() {
    const [accessToken, refreshToken, sessionId] = await Promise.all([
      getSecure(ACCESS),
      getSecure(REFRESH),
      getSecure(SESSION),
    ]);
    cache = { accessToken, refreshToken, sessionId };
  },
  getAccess(): string | null {
    return cache.accessToken;
  },
  getRefresh(): string | null {
    return cache.refreshToken;
  },
  getSessionId(): string | null {
    return cache.sessionId;
  },
  async set(tokens: {
    accessToken: string;
    refreshToken: string;
    sessionId: string;
  }) {
    cache = {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      sessionId: tokens.sessionId,
    };
    await Promise.all([
      setSecure(ACCESS, tokens.accessToken),
      setSecure(REFRESH, tokens.refreshToken),
      setSecure(SESSION, tokens.sessionId),
    ]);
  },
  async clear() {
    cache = { accessToken: null, refreshToken: null, sessionId: null };
    await Promise.all([
      deleteSecure(ACCESS),
      deleteSecure(REFRESH),
      deleteSecure(SESSION),
    ]);
  },
};

export const authNoticeStorage = {
  async take(): Promise<string | null> {
    const v = await AsyncStorage.getItem(AUTH_NOTICE);
    if (v) await AsyncStorage.removeItem(AUTH_NOTICE);
    return v;
  },
  async set(message: string) {
    await AsyncStorage.setItem(AUTH_NOTICE, message);
  },
};
