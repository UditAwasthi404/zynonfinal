# Performance roadmap (local-first)

## Tradeoffs (chosen)

| Choice | Why | Cost |
|--------|-----|------|
| Zod shared types now, OpenAPI later | Nest has no Swagger yet | Manual sync until codegen |
| IndexedDB (idb-keyval) on web | Larger than localStorage, async | One-frame empty until persist restore |
| AsyncStorage on mobile (not MMKV yet) | Works in Expo Go | Slower I/O; swap to MMKV in a native build |
| In-memory idempotency | Zero infra | Not multi-instance; move to Redis later |
| Custom query-cache still present | Gradual migrate | Dual caches until messages/profile move |

## Done (this pass)

1. `@zynon/shared` — query keys, stale/gc times, types, idempotency helpers
2. TanStack Query + PersistQueryClientProvider (web IDB, mobile AsyncStorage)
3. Home feed infinite query (web + mobile FlashList), optimistic likes + offline queue
4. Prefetch next page ~3 items from end; seed post detail on hover
5. `GET /sync/changes?since=` delta stub + client `useDeltaSync`
6. Timing + idempotency interceptors; Post composite index `(userId, createdAt, id)`
7. TTFC console instrumentation (`[perf] TTFC home-feed`)

## Next commits

1. Migrate explore, profile, messages, comments fully onto TanStack (drop localStorage cache)
2. ETag middleware on feed/profile GETs
3. Redis for idempotency + hot-read cache + Socket.IO pub/sub across nodes
4. Media: WebP variants + blurhash on upload; `expo-image` / `next/image` sizes
5. RSC first-page hydrate via `HydrationBoundary`
6. OpenAPI export from Nest → generate shared client types
