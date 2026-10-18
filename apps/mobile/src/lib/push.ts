import { Platform } from "react-native";
import Constants from "expo-constants";
import * as Device from "expo-device";
import { api } from "./api";
import { getOrCreateDeviceId } from "./device";
import { canUseRemotePush, getNotifications } from "./safe-native";

export async function registerForPushNotifications() {
  if (!Device.isDevice) return null;
  if (!canUseRemotePush()) return null;

  const Notifications = await getNotifications();
  if (!Notifications) return null;

  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: true,
        shouldSetBadge: true,
        shouldShowBanner: true,
        shouldShowList: true,
      }),
    });

    const { status: existing } = await Notifications.getPermissionsAsync();
    let finalStatus = existing;
    if (existing !== "granted") {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }
    if (finalStatus !== "granted") return null;

    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("default", {
        name: "default",
        importance: Notifications.AndroidImportance.DEFAULT,
      });
    }

    const projectId =
      Constants.easConfig?.projectId ??
      (
        Constants.expoConfig?.extra as
          | { eas?: { projectId?: string } }
          | undefined
      )?.eas?.projectId;

    const token = await Notifications.getExpoPushTokenAsync(
      projectId ? { projectId } : undefined,
    );

    const deviceId = await getOrCreateDeviceId();
    await api.registerPushToken(deviceId, token.data);
    return token.data;
  } catch {
    // Expo Go / missing native module — skip quietly
    return null;
  }
}
