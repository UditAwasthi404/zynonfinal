/**
 * Fire-and-forget haptic feedback. Lazily loads expo-haptics so a build or
 * Expo Go without the native module just stays silent instead of crashing.
 */
type HapticsMod = typeof import("expo-haptics");

let mod: HapticsMod | null | undefined;

async function load(): Promise<HapticsMod | null> {
  if (mod !== undefined) return mod;
  try {
    mod = await import("expo-haptics");
  } catch {
    mod = null;
  }
  return mod;
}

function run(fn: (h: HapticsMod) => Promise<unknown>) {
  void load()
    .then((h) => (h ? fn(h) : undefined))
    .catch(() => undefined);
}

export const haptics = {
  /** Like, double-tap, save. */
  tap() {
    run((h) => h.impactAsync(h.ImpactFeedbackStyle.Light));
  },
  /** Chips, tabs, segmented controls. */
  select() {
    run((h) => h.selectionAsync());
  },
  /** Message sent, post published. */
  success() {
    run((h) => h.notificationAsync(h.NotificationFeedbackType.Success));
  },
  error() {
    run((h) => h.notificationAsync(h.NotificationFeedbackType.Error));
  },
};
