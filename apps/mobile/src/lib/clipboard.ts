import { Share } from "react-native";
import { toast } from "./toast";

/**
 * Copy text with a toast. Falls back to the system share sheet when the
 * clipboard native module isn't in this build.
 */
export async function copyText(text: string, done = "Link copied") {
  try {
    const Clipboard = await import("expo-clipboard");
    await Clipboard.setStringAsync(text);
    toast.success(done);
  } catch {
    try {
      await Share.share({ message: text });
    } catch {
      /* dismissed */
    }
  }
}
