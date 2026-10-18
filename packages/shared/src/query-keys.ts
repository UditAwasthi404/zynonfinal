/** Canonical TanStack Query keys — keep web + mobile identical. */

export const queryKeys = {
  me: () => ["me"] as const,
  feed: {
    all: () => ["feed"] as const,
    home: (mode?: string) =>
      mode ? (["feed", "home", mode] as const) : (["feed", "home"] as const),
    explore: () => ["feed", "explore"] as const,
  },
  post: (id: string) => ["post", id] as const,
  comments: (postId: string) => ["comments", postId] as const,
  profile: {
    byUsername: (username: string) => ["profile", username.toLowerCase()] as const,
    posts: (username: string) =>
      ["profile", username.toLowerCase(), "posts"] as const,
  },
  suggestions: () => ["suggestions"] as const,
  search: (q: string) => ["search", q.trim().toLowerCase()] as const,
  stories: {
    tray: () => ["stories", "tray"] as const,
  },
  messages: {
    inbox: () => ["messages", "inbox"] as const,
    requests: () => ["messages", "requests"] as const,
    unread: () => ["messages", "unread"] as const,
    thread: (id: string) => ["messages", "thread", id] as const,
    gifs: (kind: "gif" | "sticker", q: string) =>
      ["messages", kind, q.trim().toLowerCase() || "_"] as const,
  },
  notifications: {
    list: () => ["notifications"] as const,
    unread: () => ["notifications", "unread"] as const,
  },
  changes: (since: string) => ["changes", since] as const,
} as const;
