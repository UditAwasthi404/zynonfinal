import AsyncStorage from "@react-native-async-storage/async-storage";

/** Invite links: zynon.in/signup?ref=<username> (same contract as web). */
const KEY = "zynon.inviteRef";

export async function captureInviteRef(search: string) {
  try {
    const q = search.startsWith("?") ? search : `?${search}`;
    const ref = new URLSearchParams(q).get("ref")?.replace(/^@/, "").trim();
    if (ref && /^[a-zA-Z0-9._]{1,30}$/.test(ref)) {
      await AsyncStorage.setItem(KEY, ref);
    }
  } catch {
    /* ignore */
  }
}

export async function takeInviteRef(): Promise<string | null> {
  try {
    const v = await AsyncStorage.getItem(KEY);
    await AsyncStorage.removeItem(KEY);
    return v;
  } catch {
    return null;
  }
}
