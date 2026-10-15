import * as SecureStore from "expo-secure-store";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";

const ACCESS = "zynon.accessToken";
const REFRESH = "zynon.refreshToken";
const SESSION = "zynon.sessionId";

async function getItem(key: string) {
  if (Platform.OS === "web") return AsyncStorage.getItem(key);
  try {
    return await SecureStore.getItemAsync(key);
  } catch {
    return AsyncStorage.getItem(key);
  }
}

async function setItem(key: string, value: string) {
  if (Platform.OS === "web") return AsyncStorage.setItem(key, value);
  try {
    await SecureStore.setItemAsync(key, value);
  } catch {
    await AsyncStorage.setItem(key, value);
  }
}

async function deleteItem(key: string) {
  if (Platform.OS === "web") return AsyncStorage.removeItem(key);
  try {
    await SecureStore.deleteItemAsync(key);
  } catch {
    await AsyncStorage.removeItem(key);
  }
}

export const tokenStorage = {
  async getAccess() {
    return getItem(ACCESS);
  },
  async getRefresh() {
    return getItem(REFRESH);
  },
  async getSessionId() {
    return getItem(SESSION);
  },
  async set(tokens: {
    accessToken: string;
    refreshToken: string;
    sessionId: string;
  }) {
    await Promise.all([
      setItem(ACCESS, tokens.accessToken),
      setItem(REFRESH, tokens.refreshToken),
      setItem(SESSION, tokens.sessionId),
    ]);
  },
  async clear() {
    await Promise.all([
      deleteItem(ACCESS),
      deleteItem(REFRESH),
      deleteItem(SESSION),
    ]);
  },
};
