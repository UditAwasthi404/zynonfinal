import { Platform, Vibration } from "react-native";
import * as Haptics from "expo-haptics";

async function safe(run: () => Promise<void>) {
  try {
    await run();
  } catch {
    if (Platform.OS === "android") Vibration.vibrate(12);
  }
}

export const haptics = {
  tap: () =>
    safe(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  select: () =>
    safe(() => Haptics.selectionAsync()),
  success: () =>
    safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
  warn: () =>
    safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)),
  heavy: () =>
    safe(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)),
};
