import Constants from "expo-constants";

/**
 * Nest API base URL (includes `/api`).
 * Override with EXPO_PUBLIC_API_URL, else app.json extra.apiUrl, else production.
 */
export function getApiBaseUrl(): string {
  const fromEnv = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (fromEnv) return fromEnv.replace(/\/$/, "");

  const fromExtra = Constants.expoConfig?.extra?.apiUrl;
  if (typeof fromExtra === "string" && fromExtra.trim()) {
    return fromExtra.trim().replace(/\/$/, "");
  }

  return "https://zynonforeveryone.vercel.app/api";
}
