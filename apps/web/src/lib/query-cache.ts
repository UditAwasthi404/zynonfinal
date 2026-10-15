type CacheEntry = {
  value: unknown;
  /** Soft TTL — past this we still serve, but refresh in background */
  freshUntil: number;
  /** Hard TTL — discard after this */
  expiresAt: number;
};

const memory = new Map<string, CacheEntry>();
const listeners = new Set<(key: string) => void>();
const STORAGE_PREFIX = "zynon.qcache.v2:";
const HARD_MAX_MS = 7 * 24 * 60 * 60 * 1000;

function storageKey(key: string) {
  return `${STORAGE_PREFIX}${key}`;
}

export function cacheSubscribe(fn: (key: string) => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

function notify(key: string) {
  for (const fn of listeners) fn(key);
}

function readLocal(key: string): CacheEntry | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(storageKey(key));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheEntry;
    if (!parsed || typeof parsed.expiresAt !== "number") return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeLocal(key: string, entry: CacheEntry) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(storageKey(key), JSON.stringify(entry));
  } catch {
    // quota / private mode — ignore
  }
}

function removeLocal(key: string) {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(storageKey(key));
  } catch {
    /* ignore */
  }
}

function nowMs() {
  // Never call during SSR/prerender render paths — callers must use
  // this only from effects/handlers, or after the window guard below.
  return Date.now();
}

/** Return cached value even if soft-stale (for instant paint). */
export function cachePeek<T>(key: string): T | undefined {
  if (typeof window === "undefined") return undefined;
  const now = nowMs();
  const mem = memory.get(key);
  if (mem && mem.expiresAt > now) return mem.value as T;
  if (mem) memory.delete(key);

  const stored = readLocal(key);
  if (stored && stored.expiresAt > now) {
    memory.set(key, stored);
    return stored.value as T;
  }
  if (stored) removeLocal(key);
  return undefined;
}

export function cacheIsFresh(key: string): boolean {
  if (typeof window === "undefined") return false;
  const now = nowMs();
  const mem = memory.get(key) ?? readLocal(key);
  return Boolean(mem && mem.freshUntil > now);
}

export function cacheSet<T>(
  key: string,
  value: T,
  ttlMs: number,
  opts?: { persist?: boolean },
) {
  if (typeof window === "undefined") {
    memory.set(key, {
      value,
      freshUntil: 0,
      expiresAt: 0,
    });
    return;
  }
  const now = nowMs();
  const entry: CacheEntry = {
    value,
    freshUntil: now + ttlMs,
    expiresAt: now + Math.max(ttlMs * 8, HARD_MAX_MS),
  };
  memory.set(key, entry);
  if (opts?.persist !== false) writeLocal(key, entry);
  notify(key);
}

export function cacheInvalidate(match: string | RegExp) {
  const keys = new Set([...memory.keys()]);
  if (typeof window !== "undefined") {
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k?.startsWith(STORAGE_PREFIX)) {
          keys.add(k.slice(STORAGE_PREFIX.length));
        }
      }
    } catch {
      /* ignore */
    }
  }
  for (const key of keys) {
    const hit =
      typeof match === "string"
        ? key === match || key.startsWith(match)
        : match.test(key);
    if (!hit) continue;
    memory.delete(key);
    removeLocal(key);
    notify(key);
  }
}

export function cacheInvalidateAll() {
  memory.clear();
  if (typeof window === "undefined") return;
  try {
    const toRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k?.startsWith(STORAGE_PREFIX) || k?.startsWith("zynon.qcache.v1:")) {
        toRemove.push(k);
      }
    }
    for (const k of toRemove) localStorage.removeItem(k);
  } catch {
    /* ignore */
  }
}

const inFlight = new Map<string, Promise<unknown>>();

/**
 * localStorage-first: return cached immediately (even if soft-stale),
 * refresh in background, then update subscribers.
 */
export async function cachedQuery<T>(
  key: string,
  fetcher: () => Promise<T>,
  opts?: {
    ttlMs?: number;
    staleWhileRevalidate?: boolean;
    persist?: boolean;
  },
): Promise<T> {
  const ttlMs = opts?.ttlMs ?? 60_000;
  const swr = opts?.staleWhileRevalidate ?? true;
  const cached = cachePeek<T>(key);

  if (cached !== undefined) {
    // Always refresh in background so UI never feels stuck on old data
    if (swr) {
      const existing = inFlight.get(key);
      if (!existing) {
        const p = fetcher()
          .then((next) => {
            cacheSet(key, next, ttlMs, { persist: opts?.persist });
            return next;
          })
          .catch(() => cached)
          .finally(() => inFlight.delete(key));
        inFlight.set(key, p);
      }
    }
    return cached;
  }

  const pending = inFlight.get(key) as Promise<T> | undefined;
  if (pending) return pending;

  const p = fetcher()
    .then((next) => {
      cacheSet(key, next, ttlMs, { persist: opts?.persist });
      return next;
    })
    .finally(() => inFlight.delete(key));
  inFlight.set(key, p);
  return p;
}

/** Force a background refresh and update cache when done. */
export function revalidateQuery<T>(
  key: string,
  fetcher: () => Promise<T>,
  ttlMs = 60_000,
): void {
  if (inFlight.has(key)) return;
  const p = fetcher()
    .then((next) => {
      cacheSet(key, next, ttlMs);
      return next;
    })
    .catch(() => undefined)
    .finally(() => inFlight.delete(key));
  inFlight.set(key, p);
}

export const CacheTTL = {
  feed: 90_000,
  explore: 120_000,
  suggestions: 180_000,
  search: 120_000,
  profile: 120_000,
  profilePosts: 90_000,
  stories: 60_000,
  comments: 60_000,
  me: 180_000,
  inbox: 45_000,
  messageRequests: 45_000,
  conversation: 90_000,
  gifs: 10 * 60_000,
  stickers: 10 * 60_000,
  msgUnread: 30_000,
} as const;
