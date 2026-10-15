import AsyncStorage from "@react-native-async-storage/async-storage";

type CacheEntry = {
  value: unknown;
  freshUntil: number;
  expiresAt: number;
};

const memory = new Map<string, CacheEntry>();
const PREFIX = "zynon.qcache.v2:";
const HARD_MAX_MS = 7 * 24 * 60 * 60 * 1000;
let hydrated = false;
const hydratePromise = (async () => {
  try {
    const keys = await AsyncStorage.getAllKeys();
    const ours = keys.filter((k) => k.startsWith(PREFIX));
    if (ours.length === 0) return;
    const pairs = await AsyncStorage.multiGet(ours);
    const now = Date.now();
    for (const [k, raw] of pairs) {
      if (!raw) continue;
      try {
        const entry = JSON.parse(raw) as CacheEntry;
        if (entry.expiresAt > now) {
          memory.set(k.slice(PREFIX.length), entry);
        } else {
          void AsyncStorage.removeItem(k);
        }
      } catch {
        /* ignore */
      }
    }
  } catch {
    /* ignore */
  } finally {
    hydrated = true;
  }
})();

export async function ensureCacheHydrated() {
  if (!hydrated) await hydratePromise;
}

export function cachePeek<T>(key: string): T | undefined {
  const entry = memory.get(key);
  if (!entry) return undefined;
  if (entry.expiresAt <= Date.now()) {
    memory.delete(key);
    void AsyncStorage.removeItem(PREFIX + key);
    return undefined;
  }
  return entry.value as T;
}

export function cacheSet<T>(key: string, value: T, ttlMs: number) {
  const now = Date.now();
  const entry: CacheEntry = {
    value,
    freshUntil: now + ttlMs,
    expiresAt: now + Math.max(ttlMs * 8, HARD_MAX_MS),
  };
  memory.set(key, entry);
  void AsyncStorage.setItem(PREFIX + key, JSON.stringify(entry));
}

export function cacheInvalidate(prefix: string) {
  for (const key of [...memory.keys()]) {
    if (key === prefix || key.startsWith(prefix)) {
      memory.delete(key);
      void AsyncStorage.removeItem(PREFIX + key);
    }
  }
}

const inFlight = new Map<string, Promise<unknown>>();

export async function cachedQuery<T>(
  key: string,
  fetcher: () => Promise<T>,
  ttlMs = 45_000,
): Promise<T> {
  await ensureCacheHydrated();
  const hit = cachePeek<T>(key);
  const entry = memory.get(key);
  const fresh = Boolean(entry && entry.freshUntil > Date.now());

  if (hit !== undefined) {
    if (!fresh && !inFlight.has(key)) {
      const p = fetcher()
        .then((v) => {
          cacheSet(key, v, ttlMs);
          return v;
        })
        .catch(() => hit)
        .finally(() => inFlight.delete(key));
      inFlight.set(key, p);
    }
    return hit;
  }

  const pending = inFlight.get(key) as Promise<T> | undefined;
  if (pending) return pending;
  const p = fetcher()
    .then((v) => {
      cacheSet(key, v, ttlMs);
      return v;
    })
    .finally(() => inFlight.delete(key));
  inFlight.set(key, p);
  return p;
}

export const CacheTTL = {
  feed: 90_000,
  comments: 60_000,
  inbox: 45_000,
  conversation: 90_000,
} as const;

export const MsgKeys = {
  inbox: "messages:inbox",
  thread: (id: string) => `messages:thread:${id}`,
} as const;
