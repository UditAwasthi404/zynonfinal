import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";
import type { DevicePayload } from "./types";

const DEVICE_KEY = "zynon.deviceId";

function createId() {
  return `m_${Math.random().toString(36).slice(2)}_${Date.now()}`;
}

export async function getOrCreateDeviceId() {
  const existing = await AsyncStorage.getItem(DEVICE_KEY);
  if (existing) return existing;
  const id = createId();
  await AsyncStorage.setItem(DEVICE_KEY, id);
  return id;
}

export async function getDevicePayload(): Promise<DevicePayload> {
  const deviceId = await getOrCreateDeviceId();
  const platform =
    Platform.OS === "ios"
      ? "IOS"
      : Platform.OS === "android"
        ? "ANDROID"
        : Platform.OS === "web"
          ? "WEB"
          : "UNKNOWN";

  return {
    deviceId,
    name: `Zynon Mobile · ${Platform.OS}`.slice(0, 120),
    platform,
    osVersion: String(Platform.Version),
    appVersion: "mobile-1.0.0",
  };
}
