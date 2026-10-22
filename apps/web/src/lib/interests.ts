/** Onboarding interests. Kept on-device; used to personalise Explore chips. */
export const INTERESTS = [
  { id: "photography", label: "Photography", emoji: "📷" },
  { id: "music", label: "Music", emoji: "🎧" },
  { id: "cricket", label: "Cricket", emoji: "🏏" },
  { id: "football", label: "Football", emoji: "⚽" },
  { id: "gaming", label: "Gaming", emoji: "🎮" },
  { id: "coding", label: "Coding", emoji: "💻" },
  { id: "design", label: "Design", emoji: "🎨" },
  { id: "art", label: "Art", emoji: "🖌️" },
  { id: "fashion", label: "Fashion", emoji: "👟" },
  { id: "food", label: "Food", emoji: "🍜" },
  { id: "travel", label: "Travel", emoji: "✈️" },
  { id: "fitness", label: "Fitness", emoji: "💪" },
  { id: "movies", label: "Movies", emoji: "🎬" },
  { id: "anime", label: "Anime", emoji: "🍥" },
  { id: "books", label: "Books", emoji: "📚" },
  { id: "memes", label: "Memes", emoji: "😂" },
  { id: "startups", label: "Startups", emoji: "🚀" },
  { id: "nature", label: "Nature", emoji: "🌿" },
  { id: "dance", label: "Dance", emoji: "💃" },
  { id: "pets", label: "Pets", emoji: "🐶" },
] as const;

const KEY = "zynon.interests";

export function readInterests(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, 20) : [];
  } catch {
    return [];
  }
}

export function saveInterests(ids: string[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(ids.slice(0, 20)));
  } catch {
    /* private mode */
  }
}

export function interestLabel(id: string) {
  return INTERESTS.find((i) => i.id === id)?.label ?? id;
}
