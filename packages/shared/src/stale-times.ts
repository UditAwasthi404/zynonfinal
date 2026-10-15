/** Sensible staleTime / gcTime per surface (ms). */

export const staleTimes = {
  feed: 30_000,
  explore: 60_000,
  post: 60_000,
  comments: 45_000,
  profile: 120_000,
  profilePosts: 90_000,
  suggestions: 180_000,
  search: 120_000,
  stories: 45_000,
  inbox: 20_000,
  thread: 15_000,
  gifs: 10 * 60_000,
  me: 180_000,
  notifications: 30_000,
  static: 30 * 60_000,
} as const;

/** Keep unused data around for warm navigations. */
export const gcTimes = {
  default: 30 * 60_000,
  feed: 60 * 60_000,
  thread: 24 * 60 * 60_000,
  gifs: 24 * 60 * 60_000,
  static: 7 * 24 * 60 * 60_000,
} as const;
