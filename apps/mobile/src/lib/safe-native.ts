import Constants from "expo-constants";
import { Platform } from "react-native";

/** True when running inside Expo Go (limited native modules). */
export function isExpoGo() {
  return Constants.appOwnership === "expo";
}

/**
 * Remote push (and some notification native modules) are unavailable in
 * Expo Go on Android since SDK 53.
 */
export function canUseRemotePush() {
  if (isExpoGo() && Platform.OS === "android") return false;
  return true;
}

type NotificationsMod = typeof import("expo-notifications");

let notificationsMod: NotificationsMod | null | undefined;

/** Lazily load expo-notifications; returns null if the native module is missing. */
export async function getNotifications(): Promise<NotificationsMod | null> {
  if (notificationsMod !== undefined) return notificationsMod;
  if (!canUseRemotePush()) {
    notificationsMod = null;
    return null;
  }
  try {
    notificationsMod = await import("expo-notifications");
    return notificationsMod;
  } catch {
    notificationsMod = null;
    return null;
  }
}

