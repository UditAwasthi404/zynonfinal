# Zynon — Implementation Status

Live inventory of the monorepo (refreshed for plan **Z0**).  
Stack: **pnpm + Turborepo**, NestJS backend, Next.js web, Expo mobile, PostgreSQL (Prisma).

Companion plans: [zynon-above-instagram-plan.md](./zynon-above-instagram-plan.md) · [instagram-reference/GAP-MATRIX.md](./instagram-reference/GAP-MATRIX.md)

---

## 1. Monorepo

| Path | Package | Status |
|------|---------|--------|
| `apps/backend` | `@zynon/backend` | Live API (`/api`) |
| `apps/web` | `@zynon/web` | Live web app |
| `apps/mobile` | `@zynon/mobile` | Expo app (core surfaces; not full web parity) |
| `packages/*` | Shared TS configs | Tooling |

```bash
pnpm dev              # turbo: web + backend + mobile
pnpm dev:web          # http://localhost:3000
pnpm dev:backend      # http://localhost:3001/api
pnpm dev:mobile       # Expo
```

---

## 2. Auth & Accounts Center

**Live:** register/login, refresh rotation, sessions revoke, password change/reset, TOTP 2FA + backup codes, account disable, 30-day delete + cron scrub, auth event audit, lockout.

**Web:** `/login`, `/signup`, `/forgot-password`, `/reset-password`, `/setup`, `/accounts/*`.

---

## 3. Profile & graph

**Live:** public profile, follow/unfollow, private + requests, followers/following lists, block/restrict/mute/close-friends lists, profile search, follow suggestions.

**API:** `/profiles/*`, `/settings` list endpoints for block/restrict/mute/CF/requests.

---

## 4. Posts & feed

**Live:** create (upload URL / multipart / Cloudinary), feed (following + self, chrono), explore (recent public), like, threaded comments, save, archive, share-to-DM, single post `/p/[postId]`, video `MediaKind` supported.

**Not yet:** carousel, hashtags/places/user-tags, edit caption, ranked feed, Reels surface, Favorites ranking.

---

## 5. Stories

**Live:** tray, create, view, like, viewers (owner), reply→DM, reshare, close-friends-only, 24h expiry.

**Not yet:** highlights, stickers/polls, custom TTL, multi CF lists.

---

## 6. Messaging

**Live (web-strong):** 1:1 + requests, groups (roles), realtime (Socket.IO + Ably fallback), media/GIF/voice types, reactions, edit/unsend/forward, typing/presence, vanish/disappear, themes, linked devices, encrypted backup, E2E key wraps + security code, WebRTC call signaling + web call UI.

**Mobile:** inbox + thread basics; advanced DM/E2E/calls/groups management incomplete.

---

## 7. Notifications & sync

**Live:** in-app activity (like/comment/follow/request/accept), unread badge, mark read, prefs JSON. Realtime via message channel.

**Not yet:** mobile push (APNs/FCM), email digests wired end-to-end, sync delta for notifications.

**Sync:** `GET /sync/changes` — posts + lean inbox (web home uses it).

---

## 8. Settings

**Live controls:** privacy, comments, tags/mentions, messages/story replies, sharing, story, limit interactions, like counts, follow & invite, notifications prefs, follow requests, blocked/restricted/muted/CF, saved, archive, linked devices, encrypted backup, theme.

**Shell (coming soon):** favorites, your activity, time management, content prefs, hidden words, device permissions, archiving/download, a11y, language, data usage, website permissions, help, privacy center, account status, about.

---

## 9. Media

Cloudinary direct upload when env set → else server multipart → S3/R2 if configured → else local `uploads/`.

---

## 10. Mobile (Expo)

Auth, home feed, search/explore, notifications, profile, create post/story, user profiles, messages list/thread, story viewer. Gaps vs web: settings/privacy depth, E2E, calls, delta sync, group management.

---

## 11. Intentionally not built (plan backlog)

Reels tab, ranked/suggested feed modes, carousel, highlights, push, Hidden Words enforcement, reports queue, GDPR export, Live, Shopping/Ads.

---

## 12. Health

`GET /api/health`
