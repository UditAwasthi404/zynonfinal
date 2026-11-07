import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Device from "expo-device";
import type { DevicePayload, DevicePlatform } from "@zynon/shared";

const DEVICE_KEY = "zynon.deviceId";

function createId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `mobile_${Math.random().toString(36).slice(2)}_${Date.now()}`;
}

export async function getOrCreateDeviceId(): Promise<string> {
  const existing = await AsyncStorage.getItem(DEVICE_KEY);
  if (existing) return existing;
  const id = createId();
  await AsyncStorage.setItem(DEVICE_KEY, id);
  return id;
}

export async function getDevicePayload(): Promise<DevicePayload> {
  const deviceId = await getOrCreateDeviceId();
  const platform: DevicePlatform =
    Platform.OS === "ios" ? "IOS" : Platform.OS === "android" ? "ANDROID" : "UNKNOWN";
  const osVersion = `${Device.osName ?? Platform.OS} ${Device.osVersion ?? ""}`.trim();
  const name = `Zynon Mobile · ${Device.modelName ?? osVersion}`.slice(0, 120);

  return {
    deviceId,
    name,
    platform,
    osVersion: osVersion.slice(0, 64),
    appVersion: "mobile-1.0.0",
  };
}
