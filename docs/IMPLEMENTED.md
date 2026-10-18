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

**Mobile:** inbox + requests, group create, GIF picker, voice notes (+ playback), call start/end entry; E2E/WebRTC media still web-first.

---

## 7. Notifications & sync

**Live:** in-app activity (like/comment/follow/request/accept), unread badge, mark read, prefs JSON. Realtime via message channel.

**Not yet:** mobile push (APNs/FCM), email digests wired end-to-end, sync delta for notifications.

**Sync:** `GET /sync/changes` — posts + lean inbox (web home uses it).

---

## 8. Settings

**Live controls:** privacy, comments, tags/mentions, messages/story replies, sharing, story, limit interactions, like counts, follow & invite, notifications prefs, follow requests, blocked/restricted/muted/CF, saved, archive, linked devices, encrypted backup, theme.

**Live (Waves 7–11):** hidden words UI, quiet mode, Take a Break, captions, AI assist opt-in, Your Algorithm, Limits.

**Shell:** multi-account, teen/parental, GDPR export, device permissions matrix.

---

## 9. Media

Cloudinary direct upload when env set → else server multipart → S3/R2 if configured → else local `uploads/`.

---

## 10. Mobile (Expo)

Auth, home feed modes, search/explore/`#tags`, notifications, profile (highlights + Saved + Insights + pin), create (alt text, schedule, collabs, trial Reel, templates, filters/effects/music, story stickers link/countdown/Add Yours), places + Map, Live (practice/schedule), Channels, Shop shell, QR, Verified request, Editor entry, algorithm controls, edit/share/report/see-fewer, block/mute/restrict/hidden words, comment likes, CF/favorites, messages, push (dev build; soft-skip Expo Go Android).

Gaps: E2E mobile crypto, Live SFU A/V, Friend Map GPS, full NLE, shop checkout.

---

## 11. Waves 7–16 / Z11–Z16 (2026-10-18)

**Shipped:** pin/collab/schedule, hashtag follow, feed feedback, captions/quiet/AI settings, trial Reels, templates, map places, channels replies, Live practice+schedule, AI caption suggest, verification request, shop products, QR payload, editor/verified/algorithm screens.

**Still deepen:** multi-account, Live SFU, Friend Map GPS, NLE export, commerce payments.

---

## 11b. Music (reels / posts / stories / notes / profile)

- `GET /api/music/search?q=` — Deezer public API (no key), iTunes Search fallback; normalized `{ id, source, title, artist, album, artworkUrl, previewUrl, durationSec }`, 10-min in-memory cache.
- `POST /api/music/import { source, id }` — downloads the 30s preview and stores it in Cloudinary (`<CLOUDINARY_FOLDER>/music`, deterministic public id) or the bucket / local `uploads/`; returns a durable `audioUrl` + `audioTitle`.
- Web: `MusicSearchPicker` (debounced search, artwork, one-at-a-time previews, import on select) + reel playback of `audioUrl` on `/reels`. Mobile: search + preview + import in the Create music sheet (expo-av); reels play `audioUrl`.
- No Spotify (Web API previews need Premium apps).

---

## 12. Health

`GET /api/health`
